create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

insert into private.permissions(code) values ('os.ler'),('os.receber'),('os.executar'),('os.retirar'),('os.reter'),('os.excecao');
insert into private.role_permissions(role,code)
select r,p.code from unnest(enum_range(null::public.staff_role)) r cross join private.permissions p
where p.code like 'os.%' and (r in ('administrador','proprietaria') or
 (r='gerente' and p.code<>'os.excecao') or
 (r='vendedor' and p.code in ('os.ler','os.receber','os.executar','os.retirar')) or
 (r='ourives' and p.code in ('os.ler','os.executar')));

create table private.service_orders(
 id uuid primary key references private.operations, number bigint generated always as identity unique,
 customer text not null, phone text not null, customer_id text not null,
 delegate_name text, delegate_id text, delegate_authority text,
 requested text not null, notes text not null, estimate numeric(12,2) not null check(estimate>=0),
 deposit numeric(12,2) not null check(deposit>=0 and deposit<=estimate), due date not null,
 status text not null default 'Em cadastro', before_dispute text, version integer not null default 1,
 opened_by uuid not null references public.profiles, custodian uuid not null references public.profiles,
 location uuid not null references private.locations, created_at timestamptz not null default now(),
 transfer_to uuid references public.profiles, transfer_location uuid references private.locations, transfer_state text,
 received_at timestamptz, delivered_at timestamptz, exception_by uuid references public.profiles, exception_note text
);
create table private.service_items(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references private.service_orders,
 ordinal integer not null, description text not null, material text not null, initial_weight numeric(12,3) check(initial_weight>0),
 condition text not null, damage text not null, final_weight numeric(12,3) check(final_weight>0), final_condition text,
 unique(order_id,ordinal)
);
create table private.service_events(
 id bigint generated always as identity primary key, order_id uuid not null references private.service_orders,
 action text not null, status text not null, actor uuid not null references public.profiles, occurred_at timestamptz not null default now(),
 previous_custodian uuid references public.profiles, custodian uuid not null references public.profiles,
 previous_location uuid references private.locations, location uuid not null references private.locations, note text not null
);
create table private.service_receipts(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references private.service_orders,
 kind text not null, issued_at timestamptz not null default now(), snapshot jsonb not null, unique(order_id,kind)
);
create table private.service_requests(actor uuid, request uuid, digest bytea not null, result uuid not null, primary key(actor,request));
create table private.service_files(
 id uuid primary key references private.evidence, item uuid not null references private.service_items, photo uuid not null,
 variant text not null check(variant in ('foto','miniatura')), mime text not null check(mime in ('image/webp','image/jpeg')),
 size_bytes integer not null check(size_bytes>0), payload bytea, archived_at timestamptz, purge_started timestamptz,
 unique(photo,variant)
);
create table private.service_signing(singleton boolean primary key check(singleton),secret bytea not null);
insert into private.service_signing values(true,extensions.gen_random_bytes(32));
alter table private.retention_holds drop constraint retention_holds_reason_check;
alter table private.retention_holds add check(reason in ('reclamacao','investigacao','contestacao','excepcional'));
alter table private.retention_holds add column justification text;
alter table private.custody_events add column service_order uuid references private.service_orders;
create trigger immutable_service_events before update or delete on private.service_events for each row execute function private.reject_change();
create trigger immutable_service_receipts before update or delete on private.service_receipts for each row execute function private.reject_change();

create function private.service_guard_custody() returns trigger language plpgsql set search_path='' as $$
declare os uuid;
begin
 select order_id into os from private.service_items where id=new.piece_id;
 if os is distinct from new.service_order then raise exception 'Movimente a peça pela ordem de serviço'; end if;
 return new;
end $$;
create trigger service_custody before insert on private.custody_events for each row execute function private.service_guard_custody();
create index service_status_due on private.service_orders(status,due);
create index service_transfer on private.service_orders(transfer_to) where transfer_to is not null;
create index service_event_order on private.service_events(order_id,id);
create index service_file_item on private.service_files(item);
create index service_upload_queue on private.service_files(id) where payload is not null and archived_at is null;
create table private.service_flow(source text, target text, primary key(source,target));
insert into private.service_flow values
 ('Recebida','Aguardando avaliação'),('Aguardando avaliação','Aguardando orçamento'),
 ('Aguardando orçamento','Aguardando aprovação'),('Aguardando aprovação','Orçamento aprovado'),
 ('Enviada ao ourives','Em manutenção'),('Retornou à joalheria','Conferência de qualidade'),
 ('Conferência de qualidade','Disponível para retirada');

do $$ declare n text; begin
 foreach n in array array['service_orders','service_items','service_events','service_receipts','service_requests','service_files','service_signing','service_flow'] loop
 execute format('alter table private.%I enable row level security',n);
 execute format('revoke all on private.%I from public,anon,authenticated',n);
 end loop;
end $$;

create function private.service_visible(o private.service_orders) returns boolean language sql stable security definer set search_path='' as $$
 select private.permitted('os.ler') and exists(select 1 from public.profiles p where p.id=auth.uid() and
 (p.role<>'ourives' or p.id in (o.custodian,o.transfer_to)))
$$;
create function private.service_admin() returns boolean language sql stable security definer set search_path='' as $$
 select private.permitted('os.excecao') and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.profiles where id=auth.uid() and role in ('administrador','proprietaria'))
$$;
create function private.service_text(data jsonb,k text,maximum integer,required boolean default true) returns text language plpgsql immutable set search_path='' as $$
declare v text:=btrim(coalesce(data->>k,''));
begin
 if length(v)>maximum or (required and v='') or (data ? k and jsonb_typeof(data->k) not in ('string','number','null')) then
 raise exception 'Campo inválido: %',k; end if;
 return v;
end $$;
create function private.service_custody(o private.service_orders,action text,note text,actor uuid) returns void language plpgsql set search_path='' as $$
declare i private.service_items; prev private.custody_events;
begin
 for i in select * from private.service_items where order_id=o.id order by ordinal loop
   if action='Recebida' then
    insert into private.pieces(id,reference,owner_name,entered) values(i.id,'OS-'||o.number||'-'||i.ordinal,o.customer,current_date);
   end if;
   select * into prev from private.custody_events where piece_id=i.id order by sequence_no desc limit 1;
   insert into private.custody_events(piece_id,sequence_no,origin,location_id,custodian_id,state,reason,actor_id,request_id,movement,service_order,order_ref)
   values(i.id,coalesce(prev.sequence_no,0)+1,prev.location_id,o.location,o.custodian,action,note,actor,gen_random_uuid(),action,o.id,'OS-'||o.number);
 end loop;
end $$;
revoke all on function private.service_admin(),private.service_visible(private.service_orders),private.service_text(jsonb,text,integer,boolean),private.service_custody(private.service_orders,text,text,uuid),private.service_guard_custody() from public,anon,authenticated;
