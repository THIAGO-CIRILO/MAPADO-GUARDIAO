-- Matriz do Guardião: leituras salvas e checagem de acesso por compra na Kiwify.
--
-- COMO APLICAR (passo manual): abrir o projeto no Supabase, ir em SQL Editor,
-- colar este arquivo inteiro e executar. É idempotente: pode rodar de novo sem
-- duplicar tabela, policies ou funções (create table/index if not exists,
-- drop policy if exists + create policy, create or replace function).
--
-- SEM APLICAR: a API não encontra public.matriz_leituras nem as funções
-- tem_acesso_matriz/salvar_matriz e retorna erro claro (PostgREST: função ou
-- relação inexistente), sem gravar nada. Ou seja, a Matriz só funciona depois
-- deste SQL aplicado.
--
-- Depende do que já existe: auth.users e public.kiwify_compras
-- (buyer_email, status, checkout_code, access_until), alimentada pelo webhook
-- kiwify-webhook via rpc processar_compra_kiwify.
-- Checkouts aceitos: Matriz R$ 47 = 'A1j4VR7', Matriz Completa R$ 89 = '3haMo9z'
-- (o Mapa R$ 37 = 'vT6ZxZd' continua como está e não libera a Matriz).

create table if not exists public.matriz_leituras (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  buyer_email text,
  versao text not null check (versao in ('matriz','completa')),
  entrada jsonb not null,
  calculos jsonb not null,
  paginas jsonb not null,
  created_at timestamptz not null default now()
);

-- Uma leitura por versão por conta: a unicidade fica no banco, não só na função.
create unique index if not exists matriz_leituras_user_versao_uidx
  on public.matriz_leituras(user_id, versao);

alter table public.matriz_leituras enable row level security;
revoke all on public.matriz_leituras from public, anon, authenticated;
grant select, insert on public.matriz_leituras to authenticated;

drop policy if exists matriz_leituras_leitura_propria on public.matriz_leituras;
create policy matriz_leituras_leitura_propria on public.matriz_leituras
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists matriz_leituras_insercao_propria on public.matriz_leituras;
create policy matriz_leituras_insercao_propria on public.matriz_leituras
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Acesso da conta logada, pela compra na Kiwify com o mesmo e-mail da conta.
-- DECISÃO: cada versão é a comprada. Quem comprou a Completa (que já inclui
-- tudo) tem completa=true e matriz=false; a Completa NÃO libera gerar também
-- a Matriz simples. Quem comprou as duas tem as duas true.
create or replace function public.tem_acesso_matriz()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_email text;
begin
  select u.email into v_email from auth.users u where u.id = auth.uid();
  if v_email is null then
    return jsonb_build_object('matriz', false, 'completa', false);
  end if;
  return jsonb_build_object(
    'matriz', exists (
      select 1 from public.kiwify_compras k
      where lower(k.buyer_email) = lower(v_email)
        and k.status = 'paid'
        and k.checkout_code = 'A1j4VR7'
        and k.access_until > now()
    ),
    'completa', exists (
      select 1 from public.kiwify_compras k
      where lower(k.buyer_email) = lower(v_email)
        and k.status = 'paid'
        and k.checkout_code = '3haMo9z'
        and k.access_until > now()
    )
  );
end;
$$;
revoke all on function public.tem_acesso_matriz() from public, anon;
grant execute on function public.tem_acesso_matriz() to authenticated;

-- Salva a leitura da versão comprada e devolve o id. Se a conta já tem leitura
-- dessa versão, devolve o id existente sem duplicar nem sobrescrever.
create or replace function public.salvar_matriz(
  p_versao text, p_entrada jsonb, p_calculos jsonb, p_paginas jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Faça login para salvar a sua Matriz' using errcode = '42501';
  end if;
  if p_versao is null or p_versao not in ('matriz','completa')
     or p_entrada is null or p_entrada = 'null'::jsonb
     or p_calculos is null or p_calculos = 'null'::jsonb
     or p_paginas is null or p_paginas = 'null'::jsonb then
    raise exception 'Dados da Matriz incompletos' using errcode = '22023';
  end if;
  if not coalesce((public.tem_acesso_matriz() ->> p_versao)::boolean, false) then
    raise exception 'Sem acesso a esta versão da Matriz' using errcode = '42501';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_uid;

  insert into public.matriz_leituras (user_id, buyer_email, versao, entrada, calculos, paginas)
  values (v_uid, v_email, p_versao, p_entrada, p_calculos, p_paginas)
  on conflict (user_id, versao) do nothing
  returning id into v_id;

  if v_id is null then
    select m.id into v_id from public.matriz_leituras m
    where m.user_id = v_uid and m.versao = p_versao;
  end if;
  return v_id;
end;
$$;
revoke all on function public.salvar_matriz(text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_matriz(text, jsonb, jsonb, jsonb) to authenticated;
