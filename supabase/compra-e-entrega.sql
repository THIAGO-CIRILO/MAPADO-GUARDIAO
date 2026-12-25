-- Contrato do webhook. A primeira aprovação define a validade.
-- Repetições não renovam a compra e um estorno ganha de uma aprovação atrasada.
create or replace function public.processar_compra_kiwify(
  p_order_id text, p_checkout_code text, p_product_id text, p_email text, p_status text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  pedido text := btrim(coalesce(p_order_id,''));
  email text := lower(btrim(coalesce(p_email,'')));
  estado text;
  fim timestamptz;
begin
  if length(pedido) not between 1 and 150
     or coalesce(p_checkout_code,'') not in ('vT6ZxZd','A1j4VR7','3haMo9z','7bCMsMJ')
     or coalesce(p_status,'') not in ('paid','revoked')
     or length(coalesce(p_product_id,'')) > 150
     or (p_status='paid' and (length(email)>254 or email !~ '^[^ @]+@[^ @]+[.][^ @]+$'))
  then return 'ignored'; end if;

  insert into public.kiwify_compras as c
    (order_id, checkout_code, product_id, buyer_email, status, purchased_at, access_until)
  values
    (pedido, p_checkout_code, p_product_id, coalesce(nullif(email,''),'__unknown__'), p_status,
     case when p_status='paid' then now() end,
     case when p_status='paid' then now()+interval '1 year' end)
  on conflict (order_id) do update set
    status = case when c.status='revoked' then 'revoked' else excluded.status end,
    purchased_at = case when c.status='revoked' then c.purchased_at
                         else coalesce(c.purchased_at, excluded.purchased_at) end,
    access_until = case when c.status='revoked' or excluded.status='revoked' then null
                        else coalesce(c.access_until,c.purchased_at+interval '1 year',excluded.access_until) end,
    product_id = coalesce(c.product_id,excluded.product_id),
    buyer_email = case when c.buyer_email='__unknown__' then excluded.buyer_email else c.buyer_email end,
    updated_at = now()
  where c.checkout_code=excluded.checkout_code
    and (excluded.status='revoked' or c.buyer_email='__unknown__' or lower(btrim(c.buyer_email))=excluded.buyer_email)
  returning c.status, c.access_until into estado, fim;
  if not found then return 'conflict'; end if;
  if estado='revoked' then return 'revoked'; end if;
  if fim is null or fim <= now() then return 'expired'; end if;
  return 'ok';
end;
$$;
revoke all on function public.processar_compra_kiwify(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.processar_compra_kiwify(text,text,text,text,text) to service_role;

-- As consultas com OR não devem ler toda a biblioteca a cada etapa.
-- Ajuste local, sem afetar o plano de consultas das demais funções.
alter function guardiao_private.buscar_biblioteca_contexto(text,integer,text,text)
  set enable_seqscan = off;

-- Uma entrega por versão. O reenvio após queda de conexão devolve o mesmo PDF.
create or replace function public.salvar_matriz(
  p_versao text, p_entrada jsonb, p_calculos jsonb, p_paginas jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or coalesce(p_versao,'') not in ('matriz','completa')
     or not coalesce((public.tem_acesso_matriz() ->> p_versao)::boolean,false) then
    raise exception 'Sem acesso a esta versão da Matriz' using errcode='42501';
  end if;
  if jsonb_typeof(p_entrada) is distinct from 'object'
     or jsonb_typeof(p_calculos) is distinct from 'object'
     or jsonb_typeof(p_paginas) is distinct from 'array'
     or jsonb_array_length(p_paginas) <> (case when p_versao='completa' then 20 else 15 end)
  then raise exception 'Dados da Matriz incompletos' using errcode='22023'; end if;

  insert into public.matriz_leituras (user_id,versao,entrada,calculos,paginas)
    values (v_uid,p_versao,p_entrada,p_calculos,p_paginas)
    on conflict (user_id,versao) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.matriz_leituras where user_id=v_uid and versao=p_versao;
  end if;
  return v_id;
end;
$$;
revoke all on function public.tem_acesso_matriz(), public.salvar_matriz(text,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.tem_acesso_matriz(), public.salvar_matriz(text,jsonb,jsonb,jsonb) to authenticated,service_role;
