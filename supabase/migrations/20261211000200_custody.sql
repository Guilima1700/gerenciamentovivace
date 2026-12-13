-- Reserved for future transactional workflows. No browser or staff write API.
create table private.locations (id uuid primary key default gen_random_uuid(), label text not null);
create table private.pieces (id uuid primary key default gen_random_uuid(), reference text unique not null);
-- The latest immutable event is the only source of location, state and custody.
create table private.custody_events (
  id uuid primary key default gen_random_uuid(), piece_id uuid not null references private.pieces,
  sequence_no integer not null check(sequence_no>0), location_id uuid not null references private.locations,
  custodian_id uuid not null references public.profiles, state text not null, reason text not null,
  actor_id uuid not null references public.profiles, occurred_at timestamptz not null default now(),
  request_id uuid not null, unique(piece_id, sequence_no), unique(actor_id,request_id)
);
create function private.sequence_custody() returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from private.pieces where id=new.piece_id for update;
  if new.sequence_no <> (select coalesce(max(sequence_no),0)+1 from private.custody_events where piece_id=new.piece_id)
    then raise exception 'Sequência inválida' using errcode='40001'; end if;
  return new;
end $$;
create trigger custody_sequence before insert on private.custody_events for each row execute function private.sequence_custody();
create function private.reject_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'Histórico imutável'; end $$;
create trigger custody_immutable before update or delete on private.custody_events for each row execute function private.reject_change();
create trigger audit_immutable before update or delete on public.audit_events for each row execute function private.reject_change();

create table private.operations (
  id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('manutencao','entrega','movimentacao')),
  opened_at timestamptz not null default now(), completed_at timestamptz check(completed_at >= opened_at)
);
create table private.evidence (
  id uuid primary key default gen_random_uuid(), operation_id uuid not null references private.operations,
  phase text not null check(phase in ('recebimento','devolucao','entrega')),
  object_key text unique not null, sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
  captured_by uuid not null references public.profiles, captured_at timestamptz not null default now(),
  purged_at timestamptz
);
create table private.retention_holds (
  id uuid primary key default gen_random_uuid(), operation_id uuid not null references private.operations,
  reason text not null check(reason in ('reclamacao','investigacao')), opened_by uuid not null references public.profiles,
  opened_at timestamptz not null default now(), released_at timestamptz check(released_at>=opened_at)
);
create view private.purge_candidates as
select e.id, e.object_key from private.evidence e join private.operations o on o.id=e.operation_id
where e.purged_at is null and (o.completed_at at time zone 'UTC') + interval '5 months' <= (now() at time zone 'UTC')
and not exists(select 1 from private.retention_holds h where h.operation_id=o.id and h.released_at is null);
alter table private.locations enable row level security;
alter table private.pieces enable row level security;
alter table private.custody_events enable row level security;
alter table private.operations enable row level security;
alter table private.evidence enable row level security;
alter table private.retention_holds enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on function private.reject_change(), private.sequence_custody() from public, anon, authenticated;

