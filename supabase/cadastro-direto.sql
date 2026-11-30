create table guardiao_private.cadastros_limites (
  chave text primary key check (chave ~ '^[a-f0-9]{64}$'),
  inicio timestamptz not null,
  tentativas integer not null check (tentativas between 1 and 31)
);
create index cadastros_limites_inicio on guardiao_private.cadastros_limites (inicio);
alter table guardiao_private.cadastros_limites enable row level security;
revoke all on guardiao_private.cadastros_limites from public, anon, authenticated;
grant select, insert, update, delete on guardiao_private.cadastros_limites to service_role;
grant usage on schema guardiao_private to service_role;

create function public.guardiao_limitar_cadastro(p_chave text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare total integer; agora timestamptz := clock_timestamp();
begin
  if p_chave is null or p_chave !~ '^[a-f0-9]{64}$' then
    raise exception 'Chave de conexão inválida' using errcode = '22023';
  end if;
  delete from guardiao_private.cadastros_limites where inicio < agora - interval '2 hours';
  insert into guardiao_private.cadastros_limites as limite (chave,inicio,tentativas)
  values (p_chave,agora,1)
  on conflict (chave) do update set
    inicio = case when limite.inicio < agora - interval '15 minutes' then agora else limite.inicio end,
    tentativas = case when limite.inicio < agora - interval '15 minutes' then 1 else least(limite.tentativas+1,31) end
  returning tentativas into total;
  return total <= 30;
end;
$$;
revoke all on function public.guardiao_limitar_cadastro(text) from public, anon, authenticated;
grant execute on function public.guardiao_limitar_cadastro(text) to service_role;
