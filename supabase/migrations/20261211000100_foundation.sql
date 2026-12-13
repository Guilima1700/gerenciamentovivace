-- Application roles have no direct mutation grants.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
create type public.staff_role as enum ('proprietaria','administrador','gerente','vendedor','estoquista','financeiro','ourives','motoboy');
create table public.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 2 and 100),
  role public.staff_role not null,
  active boolean not null default true
);
create table private.permissions (code text primary key);
create table private.role_permissions (
  role public.staff_role not null, code text not null references private.permissions,
  primary key(role, code)
);
create table private.user_permissions (
  user_id uuid references public.profiles not null, code text references private.permissions not null,
  allowed boolean not null, primary key(user_id, code)
);
insert into private.permissions values ('painel.ler'),('empresa.ler'),('empresa.editar'),('equipe.ler'),('auditoria.ler'),('seguranca.ler');
insert into private.role_permissions select role, code from unnest(enum_range(null::public.staff_role)) role cross join private.permissions
where role in ('proprietaria','administrador') or code in ('painel.ler','seguranca.ler')
or (role = 'gerente' and code in ('empresa.ler','equipe.ler','auditoria.ler'));
create table public.company (
  singleton boolean primary key default true check(singleton),
  name text not null check(length(trim(name)) between 2 and 100),
  timezone text not null check(timezone in ('America/Sao_Paulo','America/Manaus','America/Recife','America/Rio_Branco','America/Noronha')),
  version integer not null default 1
);
insert into public.company(name, timezone) values ('Vivace Joalheria','America/Sao_Paulo');
create table public.audit_events (
  id uuid primary key default gen_random_uuid(), occurred_at timestamptz not null default now(),
  actor_id uuid references public.profiles, event text not null,
  entity text not null, before_state jsonb, after_state jsonb,
  request_id uuid, unique(actor_id,request_id)
);
create index audit_events_time on public.audit_events(occurred_at desc);

create function private.live_session() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.sessions s where s.user_id = auth.uid() and s.id = (auth.jwt()->>'session_id')::uuid
    and (s.not_after is null or s.not_after > now()))
$$;
create function private.permitted(p_code text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.active
    and private.live_session()
    and (p.role not in ('proprietaria','administrador') or auth.jwt()->>'aal' = 'aal2')
    and coalesce((select allowed from private.user_permissions where user_id=p.id and code=p_code),
      exists(select 1 from private.role_permissions where role=p.role and code=p_code)))
$$;
create function public.my_permissions() returns setof text language sql stable security definer set search_path = '' as $$
  select code from private.permissions where private.permitted(code)
$$;
alter table public.profiles enable row level security;
alter table public.audit_events enable row level security;
alter table public.company enable row level security;
alter table private.permissions enable row level security;
alter table private.role_permissions enable row level security;
alter table private.user_permissions enable row level security;
create policy profile_read on public.profiles for select to authenticated using
  ((id=auth.uid() and private.live_session()) or private.permitted('equipe.ler'));
create policy company_read on public.company for select to authenticated using (private.permitted('empresa.ler'));
create policy audit_read on public.audit_events for select to authenticated using(private.permitted('auditoria.ler'));

create function public.save_company(p_name text, p_timezone text, p_version integer, p_request uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare previous public.company; updated public.company; seen public.audit_events;
begin
  if not private.permitted('empresa.editar') then raise exception 'Acesso negado' using errcode='42501'; end if;
  if p_request is null or p_version is null then raise exception 'Dados inválidos'; end if;
  select * into strict previous from public.company where singleton for update;
  select * into seen from public.audit_events where actor_id=auth.uid() and request_id=p_request;
  if found then
    if seen.event='empresa.atualizada' and seen.after_state->>'name'=trim(p_name)
      and seen.after_state->>'timezone'=p_timezone and (seen.before_state->>'version')::int=p_version then
      return (seen.after_state->>'version')::int;
    end if;
    raise exception 'Chave reutilizada' using errcode='22023';
  end if;
  if previous.version <> p_version then raise exception 'Versão desatualizada' using errcode='40001'; end if;
  update public.company set name=trim(p_name),timezone=p_timezone,version=version+1 where singleton returning * into updated;
  insert into public.audit_events(actor_id,event,entity,before_state,after_state,request_id)
  values(auth.uid(),'empresa.atualizada','empresa',to_jsonb(previous),to_jsonb(updated),p_request);
  return updated.version;
end $$;
revoke all on public.profiles, public.company, public.audit_events from public, anon, authenticated;
grant select on public.profiles, public.company, public.audit_events to authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on function private.live_session(), private.permitted(text), public.my_permissions(), public.save_company(text,text,integer,uuid) from public, anon;
grant execute on function private.live_session(), private.permitted(text), public.my_permissions(), public.save_company(text,text,integer,uuid) to authenticated;

