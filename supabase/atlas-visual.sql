create table if not exists guardiao_private.atlas_visual (
 id smallint primary key check (id between 1 and 40),
 titulo text not null,
 arquivo_original text not null,
 categoria text not null check (categoria in ('guardiao','situacao','referencia')),
 guardioes text[] not null default '{}',
 temas text[] not null default '{}',
 pergunta text not null,
 imagem_jpeg bytea not null
);
alter table guardiao_private.atlas_visual enable row level security;
revoke all on guardiao_private.atlas_visual from public, anon, authenticated;

create or replace function guardiao_private.ler_atlas_visual(p_chave text, p_ids smallint[])
returns table(id smallint,titulo text,categoria text,guardioes text[],temas text[],pergunta text,imagem text)
language plpgsql security definer set search_path=''
as $fn$
begin
 if p_chave is null or length(p_chave) not between 48 and 192 or not exists (
  select 1 from guardiao_private.configuracao c
  where c.chave='biblioteca_servidor'
   and c.valor_hash=pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_chave,'UTF8'),'sha256'),'hex')
 ) then
  raise exception 'Acesso não autorizado ao Atlas' using errcode='42501';
 end if;
 if cardinality(p_ids)>2 then return; end if;
 return query
 select a.id,a.titulo,a.categoria,a.guardioes,a.temas,a.pergunta,
        case when p_ids is not null then pg_catalog.encode(a.imagem_jpeg,'base64') end
 from guardiao_private.atlas_visual a
 where p_ids is null or a.id=any(p_ids)
 order by a.id;
end;
$fn$;
revoke all on function guardiao_private.ler_atlas_visual(text,smallint[]) from public;
grant execute on function guardiao_private.ler_atlas_visual(text,smallint[]) to anon,authenticated;

create or replace function public.biblioteca_ler_atlas_visual(p_chave text,p_ids smallint[])
returns table(id smallint,titulo text,categoria text,guardioes text[],temas text[],pergunta text,imagem text)
language sql security invoker set search_path=''
as $fn$ select * from guardiao_private.ler_atlas_visual(p_chave,p_ids); $fn$;
revoke all on function public.biblioteca_ler_atlas_visual(text,smallint[]) from public;
grant execute on function public.biblioteca_ler_atlas_visual(text,smallint[]) to anon,authenticated;
