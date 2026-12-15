insert into private.permissions(code) values
 ('entrega.ler'),('entrega.solicitar'),('entrega.aprovar'),('entrega.expedir'),('entrega.transportar'),('entrega.administrar');
-- Uma concessão individual não transforma a conta de transporte em um perfil interno.
create or replace function private.permitted(p_code text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles p where p.id=auth.uid() and p.active and private.live_session()
 and (p.role<>'motoboy' or p_code in ('painel.ler','seguranca.ler','entrega.ler','entrega.transportar'))
 and (p.role not in ('proprietaria','administrador') or auth.jwt()->>'aal'='aal2')
 and coalesce((select allowed from private.user_permissions where user_id=p.id and code=p_code),
 exists(select from private.role_permissions where role=p.role and code=p_code)))
$$;
insert into private.role_permissions(role,code)
select r,p.code from unnest(enum_range(null::public.staff_role)) r cross join private.permissions p
where p.code like 'entrega.%' and (
 (r in ('administrador','proprietaria','gerente') and p.code <> 'entrega.transportar')
 or (r='vendedor' and p.code in ('entrega.ler','entrega.solicitar','entrega.expedir'))
 or (r='estoquista' and p.code in ('entrega.ler','entrega.expedir'))
 or (r='motoboy' and p.code in ('entrega.ler','entrega.transportar')));

create table private.delivery_policy(
 singleton boolean primary key check(singleton), threshold numeric(12,2) not null check(threshold>0),
 email_enabled boolean not null default false, version int not null default 1);
insert into private.delivery_policy(singleton,threshold) values(true,1000);
create table private.couriers(
 id uuid primary key references public.profiles, phone text not null, document text not null,
 company text not null, active boolean not null, authorized boolean not null, version int not null default 1);
create table private.deliveries(
 id uuid primary key references private.operations, number bigint generated always as identity unique,
 requester uuid not null references public.profiles, courier uuid not null references private.couriers,
 sale text not null, customer text not null, phone text not null, address jsonb not null,
 email text, confirmation_email boolean not null default false, payment text not null check(payment in ('Pago','Parcial','Pendente')),
 total numeric(12,2) not null default 0, high_risk boolean not null default false,
 due timestamptz not null, seal text, notes text, status text not null default 'Aguardando autorização',
 revision_by uuid not null references public.profiles, approved_by uuid references public.profiles,
 dispatched_by uuid references public.profiles, version integer not null default 1,
 created_at timestamptz not null default now(), previous_status text);
create table private.delivery_items(
 delivery uuid not null references private.deliveries, piece uuid not null references private.pieces,
 sale_event uuid not null references private.custody_events, price numeric(12,2) not null check(price>0),
 status text not null default 'Separada', active boolean not null default true, primary key(delivery,piece));
create unique index delivery_item_reserved on private.delivery_items(piece) where active;
create index delivery_assignments on private.deliveries(courier,number desc);
create index delivery_by_seller on private.deliveries(requester,number desc);
create index delivery_by_due on private.deliveries(status,due);
create table private.delivery_events(
 id bigint generated always as identity primary key, delivery uuid not null references private.deliveries,
 kind text not null, actor uuid references public.profiles, at timestamptz not null default now(),
 details jsonb not null);
create index delivery_event_history on private.delivery_events(delivery,id desc);
create trigger delivery_event_immutable before update or delete on private.delivery_events for each row execute function private.reject_change();
create table private.delivery_requests(actor uuid not null,req uuid not null,digest bytea not null,result uuid not null,primary key(actor,req));
create table private.delivery_challenges(
 id uuid primary key default gen_random_uuid(), delivery uuid not null references private.deliveries,
 pieces uuid[] not null, issued_at timestamptz, expires timestamptz, digest bytea unique, closed boolean not null default false);
create unique index delivery_one_pending on private.delivery_challenges(delivery) where not closed;
alter table private.custody_events add column delivery_id uuid references private.deliveries,
 add column recipient text, alter column custodian_id drop not null, alter column actor_id drop not null,
 add check(custodian_id is not null or (delivery_id is not null and recipient is not null)),
 add check(actor_id is not null or (delivery_id is not null and recipient is not null));
insert into private.locations(id,label,kind) values
 ('00000000-0000-4000-9000-000000000101','Transporte de entrega','Externo'),
 ('00000000-0000-4000-9000-000000000102','Destinatário da entrega','Externo');
alter table private.service_files alter column item drop not null, add column delivery uuid references private.deliveries,
 add check ((item is null) <> (delivery is null));
do $$ declare n text; begin
 foreach n in array array['delivery_policy','couriers','deliveries','delivery_items','delivery_events','delivery_requests','delivery_challenges'] loop
 execute format('alter table private.%I enable row level security',n);
 execute format('revoke all on private.%I from public,anon,authenticated',n);
 end loop;
end $$;

create function private.delivery_driver(person uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from private.couriers c join public.profiles p using(id)
 where c.id=person and c.active and c.authorized and p.active and p.role='motoboy')
$$;
create function private.delivery_visible(o private.deliveries) returns boolean language sql stable set search_path='' as $$
 select private.permitted('entrega.ler') and exists(select from public.profiles p where p.id=auth.uid()
 and (p.role<>'motoboy' or (o.courier=p.id and private.delivery_driver(p.id) and o.approved_by is not null)))
$$;
create function private.delivery_guard() returns trigger language plpgsql set search_path='' as $$
begin
 perform 1 from private.pieces where id=new.piece_id for update;
 if new.delivery_id is null and (
 new.movement in ('Envio por motoboy','Retorno de entrega')
 or exists(select from private.delivery_items i where i.piece=new.piece_id and i.active)
 or exists(select from public.profiles where id=new.custodian_id and role='motoboy'))
 then raise exception 'Movimente a peça pelo módulo Entregas'; end if;
 return new;
end $$;
create trigger delivery_guard before insert on private.custody_events for each row execute function private.delivery_guard();
create function private.delivery_guard_request() returns trigger language plpgsql set search_path='' as $$
begin
 if new.payload->>'tipo' in ('Envio por motoboy','Retorno de entrega') or exists(select from public.profiles where id=(new.payload->>'responsavel')::uuid and role='motoboy')
 then raise exception 'Solicite a saída pelo módulo Entregas'; end if;
 return new;
end $$;
create trigger delivery_guard_request before insert on private.move_requests for each row execute function private.delivery_guard_request();

create function private.delivery_address(d jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare a jsonb:='{}'; k text;
begin
 foreach k in array array['logradouro','numero','bairro','cidade','uf','cep','complemento'] loop
 a:=a||jsonb_build_object(k,private.service_text(d,k,140,k<>'complemento'));
 end loop;
 if a->>'cep' !~ '^[0-9]{5}-?[0-9]{3}$' or a->>'uf' !~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$' then raise exception 'Confira CEP e UF'; end if;
 return a;
end $$;
create function private.delivery_log(oid uuid,action text,person uuid,data jsonb) returns void language sql set search_path='' as $$
 insert into private.delivery_events(delivery,kind,actor,details) values(oid,action,person,data);
 insert into public.audit_events(actor_id,event,entity,after_state) values(person,'entrega.'||action,oid::text,
 jsonb_build_object('evento',(select max(id) from private.delivery_events where delivery=oid)));
$$;
create function private.delivery_move(o private.deliveries,unit uuid,k text,dest uuid,responsible uuid,operator_id uuid,situation text,receiver text default null) returns void language plpgsql set search_path='' as $$
declare s private.stock;
begin
 perform 1 from private.pieces where id=unit for update;
 select * into strict s from private.stock where id=unit;
 insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id,movement,origin,approved_by,order_ref,delivery_id,recipient)
 values(unit,s.sequence_no+1,dest,responsible,situation,'Entrega '||o.number,operator_id,gen_random_uuid(),k,s.location_id,o.approved_by,o.sale,o.id,receiver);
end $$;
revoke all on function private.delivery_driver(uuid),private.delivery_visible(private.deliveries),private.delivery_guard(),private.delivery_guard_request(),private.delivery_address(jsonb),private.delivery_log(uuid,text,uuid,jsonb),private.delivery_move(private.deliveries,uuid,text,uuid,uuid,uuid,text,text) from public,anon,authenticated;
