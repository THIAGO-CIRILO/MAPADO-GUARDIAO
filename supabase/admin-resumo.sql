-- Read-only overview of paid access and saved questionnaires, restricted to the administrator.
create or replace function public.guardiao_admin_resumo()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_guardiao_admin() then
    raise exception 'Área exclusiva do administrador' using errcode='42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'user_id',u.id,
      'pagamento',exists(select 1 from public.kiwify_compras k
        where lower(k.buyer_email)=lower(u.email) and k.status='paid'
        and k.checkout_code='vT6ZxZd' and k.access_until>now()),
      'questionario',q.user_id is not null,
      'perfil',coalesce(q.perfil,'{}'::jsonb),
      'prontas',(select count(*) from public.guardiao_partes p where p.user_id=u.id and p.estado='pronta' and p.parte is not null),
      'falhou',exists(select 1 from public.guardiao_partes p where p.user_id=u.id and p.estado='falhou'),
      'salvo_em',q.salvo_em
    ))
    from auth.users u left join public.guardiao_questionarios q on q.user_id=u.id
    where q.user_id is not null or exists(select 1 from public.kiwify_compras k
      where lower(k.buyer_email)=lower(u.email) and k.status='paid' and k.checkout_code='vT6ZxZd' and k.access_until>now())
  ),'[]'::jsonb);
end;
$$;
revoke all on function public.guardiao_admin_resumo() from public,anon;
grant execute on function public.guardiao_admin_resumo() to authenticated;
