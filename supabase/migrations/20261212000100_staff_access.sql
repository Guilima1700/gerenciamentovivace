insert into private.permissions(code) values ('equipe.permissoes');
insert into private.role_permissions values ('proprietaria','equipe.permissoes'),('administrador','equipe.permissoes');

create function public.staff_access(p_user uuid)
returns table(code text, inherited boolean, override_value boolean)
language sql stable security definer set search_path='' as $$
  select perm.code, exists(select 1 from private.role_permissions rp where rp.role=p.role and rp.code=perm.code), u.allowed
  from public.profiles p cross join private.permissions perm
  left join private.user_permissions u on u.user_id=p_user and u.code=perm.code
  where p.id=p_user and p.id<>auth.uid() and p.role not in ('proprietaria','administrador')
  and perm.code<>'equipe.permissoes' and private.permitted('equipe.permissoes')
  and auth.jwt()->>'aal'='aal2' order by perm.code
$$;
create function public.set_staff_access(p_user uuid,p_code text,p_allowed boolean,p_expected boolean,p_request uuid)
returns void language plpgsql security definer set search_path='' as $$
declare target public.profiles; previous boolean; seen public.audit_events;
begin
  if not private.permitted('equipe.permissoes') or auth.jwt()->>'aal' is distinct from 'aal2'
    then raise exception 'Acesso negado' using errcode='42501'; end if;
  select * into strict target from public.profiles where id=p_user for update;
  if target.id=auth.uid() or target.role in ('proprietaria','administrador') or p_code='equipe.permissoes'
    then raise exception 'Perfil protegido' using errcode='42501'; end if;
  if p_request is null or not exists(select 1 from private.permissions where code=p_code) then raise exception 'Dados inválidos'; end if;
  select * into seen from public.audit_events where actor_id=auth.uid() and request_id=p_request;
  if found then
    if seen.event='permissao.confirmada' and seen.entity=p_user::text
      and seen.after_state=jsonb_build_object('code',p_code,'allowed',p_allowed)
      and seen.before_state=jsonb_build_object('allowed',p_expected) then return; end if;
    raise exception 'Chave reutilizada' using errcode='22023';
  end if;
  select allowed into previous from private.user_permissions where user_id=p_user and code=p_code;
  if previous is distinct from p_expected then raise exception 'Versão desatualizada' using errcode='40001'; end if;
  if p_allowed is null then
    delete from private.user_permissions where user_id=p_user and code=p_code;
  else
    insert into private.user_permissions(user_id,code,allowed) values (p_user,p_code,p_allowed)
    on conflict(user_id,code) do update set allowed=excluded.allowed;
  end if;
  insert into public.audit_events(actor_id,event,entity,before_state,after_state,request_id)
  values(auth.uid(),'permissao.confirmada',p_user::text,jsonb_build_object('allowed',p_expected),jsonb_build_object('code',p_code,'allowed',p_allowed),p_request);
end $$;
revoke all on function public.staff_access(uuid), public.set_staff_access(uuid,text,boolean,boolean,uuid) from public,anon;
grant execute on function public.staff_access(uuid), public.set_staff_access(uuid,text,boolean,boolean,uuid) to authenticated;

