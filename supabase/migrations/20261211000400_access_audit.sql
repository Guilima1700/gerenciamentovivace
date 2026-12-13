create function private.audit_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.audit_events(actor_id,event,entity,before_state,after_state)
  values(auth.uid(), case when tg_op='INSERT' then 'perfil.criado' else 'perfil.atualizado' end, new.id::text,
    case when tg_op='UPDATE' then to_jsonb(old) end,to_jsonb(new));
  return new;
end $$;
create trigger profile_audit after insert or update on public.profiles for each row execute function private.audit_profile();
create function private.audit_permission() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.audit_events(actor_id,event,entity,before_state,after_state)
  values(auth.uid(),'permissao.alterada',coalesce(new.user_id,old.user_id)::text,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create trigger permission_audit after insert or update or delete on private.user_permissions for each row execute function private.audit_permission();
revoke all on function private.audit_profile(), private.audit_permission() from public, anon, authenticated;

