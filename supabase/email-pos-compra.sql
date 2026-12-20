-- Controle de idempotência do e-mail pós-compra (Kiwify -> Resend).
--
-- COMO APLICAR (passo manual): Supabase -> SQL Editor -> colar este arquivo
-- inteiro e executar. Idempotente: pode rodar de novo sem duplicar tabela,
-- índice ou funções.
--
-- Uma linha por order_id + checkout_code: webhook repetido da mesma compra
-- não envia o e-mail de novo. A função reivindica a linha ANTES de enviar
-- (status 'sending'); só quem reivindicou envia. Falha vira 'failed' e pode
-- ser reivindicada de novo num próximo webhook; envio preso em 'sending' há
-- mais de 10 minutos também pode ser reivindicado de novo. 'sent' nunca reenvia.
-- A liberação da compra (kiwify_compras) não depende desta tabela.

create table if not exists public.pos_compra_emails (
  id uuid primary key default gen_random_uuid(),
  order_id text not null,
  checkout_code text not null
    check (checkout_code in ('vT6ZxZd', 'A1j4VR7', '3haMo9z', '7bCMsMJ')),
  buyer_email text not null,
  product_name text,
  status text not null default 'sending'
    check (status in ('sending', 'sent', 'failed')),
  attempts integer not null default 1,
  provider_message_id text,
  last_error text,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists pos_compra_emails_order_checkout_uidx
  on public.pos_compra_emails(order_id, checkout_code);

alter table public.pos_compra_emails enable row level security;
revoke all on public.pos_compra_emails from public, anon, authenticated;
grant select, insert, update on public.pos_compra_emails to service_role;

-- Reivindica o envio. Retorna {claimed: true, ...} só para quem deve enviar.
create or replace function public.reivindicar_email_pos_compra(
  p_order_id text, p_checkout_code text, p_email text, p_product_name text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.pos_compra_emails;
begin
  if p_order_id is null or btrim(p_order_id) = ''
     or p_checkout_code not in ('vT6ZxZd', 'A1j4VR7', '3haMo9z', '7bCMsMJ')
     or p_email is null or btrim(p_email) = '' then
    raise exception 'Dados do e-mail pós-compra incompletos' using errcode = '22023';
  end if;

  insert into public.pos_compra_emails
    (order_id, checkout_code, buyer_email, product_name, status, attempts, claimed_at, updated_at)
  values
    (p_order_id, p_checkout_code, lower(btrim(p_email)), p_product_name, 'sending', 1, now(), now())
  on conflict (order_id, checkout_code) do update
    set status = 'sending',
        attempts = public.pos_compra_emails.attempts + 1,
        buyer_email = excluded.buyer_email,
        product_name = excluded.product_name,
        last_error = null,
        claimed_at = now(),
        updated_at = now()
    where public.pos_compra_emails.status = 'failed'
       or (public.pos_compra_emails.status = 'sending'
           and public.pos_compra_emails.claimed_at < now() - interval '10 minutes')
  returning * into v_row;

  if v_row.id is not null then
    return jsonb_build_object(
      'claimed', true, 'status', v_row.status, 'attempts', v_row.attempts);
  end if;

  select * into v_row from public.pos_compra_emails
  where order_id = p_order_id and checkout_code = p_checkout_code;
  return jsonb_build_object(
    'claimed', false,
    'status', coalesce(v_row.status, 'unknown'),
    'attempts', coalesce(v_row.attempts, 0));
end;
$$;
revoke all on function public.reivindicar_email_pos_compra(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.reivindicar_email_pos_compra(text, text, text, text)
  to service_role;

-- Registra o desfecho do envio reivindicado ('sent' ou 'failed').
create or replace function public.registrar_email_pos_compra(
  p_order_id text, p_checkout_code text, p_status text,
  p_provider_message_id text, p_error text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.pos_compra_emails;
begin
  if p_status not in ('sent', 'failed') then
    raise exception 'Status de e-mail inválido' using errcode = '22023';
  end if;
  update public.pos_compra_emails
     set status = p_status,
         provider_message_id = coalesce(p_provider_message_id, provider_message_id),
         last_error = case when p_status = 'failed'
                           then left(coalesce(p_error, 'unknown'), 500)
                           else null end,
         sent_at = case when p_status = 'sent' then now() else sent_at end,
         updated_at = now()
   where order_id = p_order_id
     and checkout_code = p_checkout_code
     and status = 'sending'
  returning * into v_row;
  return jsonb_build_object(
    'recorded', v_row.id is not null,
    'status', coalesce(v_row.status, 'unknown'));
end;
$$;
revoke all on function public.registrar_email_pos_compra(text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.registrar_email_pos_compra(text, text, text, text, text)
  to service_role;
