-- Restore only the original paid questionnaire belonging to the current account.
create or replace function public.referencia_geracao_guardiao()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_created timestamptz;
  v_sign text;
  v_ready integer;
  v_total integer;
  v_context jsonb;
begin
  if v_uid is null then return null; end if;
  if exists(select 1 from public.mapas m where m.user_id=v_uid) then return null; end if;
  if not public.tem_acesso_guardiao() then return null; end if;
  select criada_em,assinatura into v_created,v_sign
    from public.guardiao_geracoes where user_id=v_uid;
  if v_created is null then return null; end if;
  select count(*),count(*) filter(where estado='pronta' and parte is not null)
    into v_total,v_ready from public.guardiao_partes where user_id=v_uid;
  select jsonb_build_object('respostas',q.respostas,'scores',q.scores,'perfil',q.perfil,
    'teste',q.teste,'dossier',q.dossier,'dadosCiclos',q.dados_ciclos)
    into v_context from public.guardiao_questionarios q
    where q.user_id=v_uid and q.teste->>'versao_consulta'='2'
      and q.dossier <> '{}'::jsonb and q.dados_ciclos->>'referencia' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';
  return jsonb_build_object('referencia',coalesce(v_context->'dadosCiclos'->>'referencia',to_char(v_created at time zone 'America/Sao_Paulo','YYYY-MM-DD')),
    'etapas_prontas',v_ready,'etapas_registradas',v_total,'contexto',v_context,'assinatura',case when v_context is not null then v_sign else null end);
end;
$$;
revoke all on function public.referencia_geracao_guardiao() from public, anon;
grant execute on function public.referencia_geracao_guardiao() to authenticated;
