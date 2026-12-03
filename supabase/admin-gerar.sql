-- Administrative continuation of an existing paid, immutable questionnaire.
create or replace function public.guardiao_admin_gerar(p_user_id uuid,p_acao text,p_fase text default null,p_parte jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q public.guardiao_questionarios%rowtype; g public.guardiao_partes%rowtype; s text; n integer; v_map uuid; v_leitura jsonb;
begin
 if auth.uid() is null or not public.is_guardiao_admin() then raise exception 'Área exclusiva do administrador' using errcode='42501'; end if;
 if p_user_id is null then raise exception 'Cliente inválido'; end if;
 perform pg_catalog.pg_advisory_xact_lock(58261,pg_catalog.hashtext(p_user_id::text));
 if not exists(select 1 from auth.users u join public.kiwify_compras k on lower(k.buyer_email)=lower(u.email) where u.id=p_user_id and k.status='paid' and k.checkout_code='vT6ZxZd' and k.access_until>now()) then return jsonb_build_object('estado','sem_acesso'); end if;
 select id into v_map from public.mapas where user_id=p_user_id;
 if v_map is not null then return jsonb_build_object('estado','concluido','mapa_id',v_map); end if;
 select * into q from public.guardiao_questionarios where user_id=p_user_id;
 select assinatura into s from public.guardiao_geracoes where user_id=p_user_id;
 if q.user_id is null or q.teste->>'versao_consulta' is distinct from '2' or q.dossier='{}'::jsonb or q.dados_ciclos->>'referencia' is null or s is null then return jsonb_build_object('estado','questionario_incompleto'); end if;
 if p_acao='referencia' then
   select coalesce(jsonb_object_agg(z.key,z.value),'{}'::jsonb) into v_leitura from public.guardiao_partes p cross join lateral jsonb_each(p.parte) z where p.user_id=p_user_id and p.estado='pronta' and p.fase<>'d';
   return jsonb_build_object('estado','ok','contexto',jsonb_build_object('teste',q.teste,'dossier',q.dossier,'dadosCiclos',q.dados_ciclos),'leitura',v_leitura,'assinatura',s);
 end if;
 if p_fase is null or p_fase not in ('a','b','c','d','e','f') then return jsonb_build_object('estado','invalido'); end if;
 select * into g from public.guardiao_partes where user_id=p_user_id and fase=p_fase;
 if p_acao='iniciar' then
   if g.estado='pronta' then return jsonb_build_object('estado','pronta','parte',g.parte); end if;
   if g.estado='processando' and g.reservado_em>now()-interval '120 seconds' then return jsonb_build_object('estado','processando'); end if;
   if p_fase='d' and (select count(*) from public.guardiao_partes where user_id=p_user_id and fase in ('a','b','c','e','f') and estado='pronta')<>5 then return jsonb_build_object('estado','invalido'); end if;
   select count(*) into n from public.ai_requests where user_id=p_user_id and created_at>now()-interval '24 hours';
   if n>=15+coalesce((select l.tentativas_extras from guardiao_private.limites_suporte l where l.user_id=p_user_id and l.expira_em>now()),0) then return jsonb_build_object('estado','limite'); end if;
   insert into public.guardiao_partes(user_id,fase,estado,parte,reservado_em,atualizado_em) values(p_user_id,p_fase,'processando',null,now(),now()) on conflict(user_id,fase) do update set estado='processando',parte=null,reservado_em=now(),atualizado_em=now();
   insert into public.ai_requests(user_id,fase) values(p_user_id,p_fase);
   return jsonb_build_object('estado','reservada');
 elsif p_acao='concluir' and jsonb_typeof(p_parte)='object' then
   update public.guardiao_partes set estado='pronta',parte=p_parte,atualizado_em=now() where user_id=p_user_id and fase=p_fase and estado='processando';
   return jsonb_build_object('ok',found);
 elsif p_acao='liberar' then
   update public.guardiao_partes set estado='falhou',atualizado_em=now() where user_id=p_user_id and fase=p_fase and estado='processando';
   return jsonb_build_object('ok',found);
 end if;
 return jsonb_build_object('estado','invalido');
end $$;
revoke all on function public.guardiao_admin_gerar(uuid,text,text,jsonb) from public,anon;
grant execute on function public.guardiao_admin_gerar(uuid,text,text,jsonb) to authenticated;

-- Preserve the old recovery path; modern readings require all six phases.
CREATE OR REPLACE FUNCTION public.guardiao_admin_finalizar(p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_admin uuid:=auth.uid();
 v_email text;
 q public.guardiao_questionarios%rowtype;
 v_map uuid;
 v_resultado jsonb;
 v_cores int;
 v_nome text;
 v_nascimento text;
 v_objetivo text;
 v_guardiao text;
 v_ferida text;
 v_potencial text;
begin
 if not public.is_guardiao_admin() then
  raise exception 'Somente administrador pode finalizar manualmente' using errcode='42501';
 end if;
 if p_user_id is null then raise exception 'Conta ausente' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(58261,pg_catalog.hashtext(p_user_id::text));
 select u.email into v_email from auth.users u
 where u.id=p_user_id and u.email_confirmed_at is not null;
 if v_email is null then raise exception 'Cliente sem conta confirmada' using errcode='22023';end if;
 select id into v_map from public.mapas where user_id=p_user_id limit 1;
 if v_map is not null then return v_map; end if;
 if not exists(select 1 from public.kiwify_compras k
   where lower(k.buyer_email)=lower(v_email)
   and k.status='paid' and k.checkout_code='vT6ZxZd') then
   raise exception 'Não existe compra aprovada para esta conta' using errcode='42501';
 end if;
 select * into q from public.guardiao_questionarios where user_id=p_user_id;
 if q.user_id is null then
   raise exception 'Questionário não está salvo. Solicite à cliente que entre na conta e use Enviar dados ao suporte.' using errcode='22023';
 end if;
 if jsonb_typeof(q.respostas)<>'object' or jsonb_typeof(q.scores->'rg')<>'array'
 or jsonb_typeof(q.scores->'rp')<>'array' then
   raise exception 'As pontuações do questionário estão incompletas' using errcode='22023';
 end if;
 select count(*) into v_cores from public.guardiao_partes p
 where p.user_id=p_user_id and p.fase in ('a','b','c','d','e')
 and p.estado='pronta' and jsonb_typeof(p.parte)='object';
 if v_cores<>5 then
   raise exception 'Faltam etapas da leitura; nenhuma nova chamada ao Claude será feita automaticamente' using errcode='22023';
 end if;
 select jsonb_object_agg(z.key,z.value) into v_resultado
 from public.guardiao_partes p
 cross join lateral jsonb_each(p.parte) z(key,value)
 where p.user_id=p_user_id and p.estado='pronta'
 and p.fase in ('a','b','c','d','e','f');
 if q.teste->>'versao_consulta'='2' then
   if not exists(select 1 from public.guardiao_partes where user_id=p_user_id and fase='f' and estado='pronta' and jsonb_typeof(parte->'meses')='array' and jsonb_array_length(parte->'meses')=12) then
     raise exception 'A leitura dos 12 meses ainda não foi concluída' using errcode='22023';
   end if;
   if not (v_resultado ?& array['areas_vida','tabela_consulta','sintese_respostas','arcano_pessoal']) or jsonb_array_length(v_resultado->'tabela_consulta')<>6 then
     raise exception 'Campos obrigatórios da consulta não foram salvos' using errcode='22023';
   end if;
   v_resultado:=v_resultado || jsonb_build_object('versao_consulta',2,'entrada_consulta',q.teste->'contexto_atual','contextos_complementares',coalesce(q.teste->'contextos_complementares','{}'::jsonb),'dados_pessoa',jsonb_build_object('nome',q.perfil->'nome','nascimento',q.perfil->'nascimento','hora',q.perfil->'hora','cidade',q.perfil->'cidade','lat',q.perfil->'lat','lon',q.perfil->'lon','tz',q.perfil->'tz','dst',q.perfil->'dst','data_referencia',q.dados_ciclos->'referencia'));
 end if;
 if v_resultado is null or not (v_resultado ?&
   array['abertura','guardiao','ferida','potencial','areas','dinheiro','ano','integrada','objetivo','trabalhar','plano'])
 or jsonb_typeof(v_resultado->'ano'->'aprende') is distinct from 'object'
 or jsonb_typeof(v_resultado->'plano'->'dias') is distinct from 'array'
 or jsonb_array_length(v_resultado->'plano'->'dias')<>7 then
  raise exception 'A leitura salva contém campos obrigatórios ausentes' using errcode='22023';
 end if;
 v_nome:=pg_catalog.btrim(coalesce(q.perfil->>'nome',''));
 v_nascimento:=coalesce(q.perfil->>'nascimento','');
 v_objetivo:=pg_catalog.btrim(coalesce(q.perfil->>'objetivo',''));
 v_guardiao:=pg_catalog.btrim(coalesce(q.perfil->>'guardiao',''));
 v_ferida:=nullif(pg_catalog.btrim(coalesce(q.perfil->>'ferida','')),'');
 v_potencial:=pg_catalog.btrim(coalesce(q.perfil->>'potencial',''));
 if length(v_nome) not between 2 and 160
 or v_nascimento !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 or length(v_objetivo) not between 5 and 1500
 or length(v_guardiao)<2 or length(v_potencial)<2 then
   raise exception 'Identificação, objetivo ou resultados principais não foram salvos no questionário' using errcode='22023';
 end if;

 insert into public.perfis(id,email,nome,nascimento,hora,uf,cidade,lat,lon,tz,dst,objetivo,aceite_lgpd_em)
 values(p_user_id,v_email,v_nome,v_nascimento::date,
   nullif(q.perfil->>'hora',''),nullif(left(q.perfil->>'uf',2),''),
   nullif(left(q.perfil->>'cidade',180),''),
   case when (q.perfil->>'lat') ~ '^-?[0-9]{1,3}([.][0-9]+)?$' then (q.perfil->>'lat')::double precision else null end,
   case when (q.perfil->>'lon') ~ '^-?[0-9]{1,3}([.][0-9]+)?$' then (q.perfil->>'lon')::double precision else null end,
   case when (q.perfil->>'tz') ~ '^-?[0-9]{1,2}([.][0-9]+)?$' then (q.perfil->>'tz')::double precision else null end,
   case when q.perfil->>'dst'='true' then true else false end,
   v_objetivo,now())
 on conflict(id) do update set
   email=excluded.email,nome=excluded.nome,nascimento=excluded.nascimento,
   hora=excluded.hora,uf=excluded.uf,cidade=excluded.cidade,
   lat=excluded.lat,lon=excluded.lon,tz=excluded.tz,
   dst=excluded.dst,objetivo=excluded.objetivo;

 insert into public.mapas(user_id,respostas,scores,resultado,guardiao,ferida,potencial)
 values(p_user_id,q.respostas,q.scores,v_resultado,v_guardiao,v_ferida,v_potencial)
 on conflict(user_id) do nothing
 returning id into v_map;
 if v_map is null then
  select id into v_map from public.mapas where user_id=p_user_id limit 1;
 end if;
 if v_map is null then raise exception 'Não foi possível registrar o mapa' using errcode='22023';end if;
 insert into public.guardiao_admin_auditoria(user_id,admin_id,acao,mapa_id)
 values(p_user_id,v_admin,'recuperado',v_map);
 return v_map;
end $function$
;

