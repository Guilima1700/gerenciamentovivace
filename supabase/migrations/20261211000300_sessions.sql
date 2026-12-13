create function public.my_sessions()
returns table(session_id uuid, started_at timestamptz, device text, is_current boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, left(coalesce(s.user_agent,''),160), s.id = (auth.jwt()->>'session_id')::uuid
  from auth.sessions s where s.user_id=auth.uid() and private.permitted('seguranca.ler')
  and (s.not_after is null or s.not_after>now()) order by s.created_at desc
$$;
revoke all on function public.my_sessions() from public, anon;
grant execute on function public.my_sessions() to authenticated;
grant select,insert on public.profiles to service_role;

