-- The free questionnaire stores only its version and five answer indices.
-- The existing owner/admin policies on perfis also protect this column.
alter table public.perfis
  add column if not exists teste_gratis jsonb;

alter table public.perfis
  add constraint perfis_teste_gratis_valido check (
    teste_gratis is null or (
      jsonb_typeof(teste_gratis) = 'object'
      and teste_gratis @> '{"versao":1}'::jsonb
      and teste_gratis - array['versao', 'respostas'] = '{}'::jsonb
      and jsonb_typeof(teste_gratis->'respostas') = 'object'
      and (teste_gratis->'respostas') ?& array['0', '1', '3', '4', '7']
      and (teste_gratis->'respostas') - array['0', '1', '3', '4', '7'] = '{}'::jsonb
      and (teste_gratis->'respostas'->'0') in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
      and (teste_gratis->'respostas'->'1') in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
      and (teste_gratis->'respostas'->'3') in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
      and (teste_gratis->'respostas'->'4') in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
      and (teste_gratis->'respostas'->'7') in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
    ) is true
  );
