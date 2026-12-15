create function private.operation_image_visible(oid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from private.service_orders o where o.id=oid and private.service_visible(o))
 or exists(select from private.deliveries o where o.id=oid and private.delivery_visible(o))
$$;
create or replace function public.service_image_ticket(eid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare expires bigint:=floor(extract(epoch from now()))::bigint+180;
begin
 if not exists(select from private.evidence e where e.id=eid and e.purged_at is null and private.operation_image_visible(e.operation_id)) then raise exception 'Acesso negado' using errcode='42501';end if;
 return jsonb_build_object('exp',expires,'sig',private.service_mac(eid,expires));
end $$;
create or replace function public.service_image(eid uuid,expires bigint,signature text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('mime',f.mime,'key',e.object_key,'body',encode(f.payload,'base64'),'hash',e.sha256)
 from private.evidence e join private.service_files f using(id)
 where e.id=eid and e.purged_at is null and private.operation_image_visible(e.operation_id)
 and expires between floor(extract(epoch from now()))::bigint and floor(extract(epoch from now()))::bigint+180 and signature=private.service_mac(eid,expires)
$$;
create function private.lock_evidence_order(eid uuid) returns uuid language plpgsql set search_path='' as $$
declare oid uuid; k text;
begin
 select e.operation_id,op.kind into strict oid,k from private.evidence e join private.operations op on op.id=e.operation_id where e.id=eid;
 if k='entrega' then perform 1 from private.deliveries where id=oid for update;
 else perform 1 from private.service_orders where id=oid for update;end if;
 if not found then raise exception 'Operação indisponível';end if;return oid;
end $$;
create or replace function private.next_service_purge() returns table(eid uuid,key text,archived boolean)
language plpgsql security definer set search_path='' as $$
declare candidate uuid;
begin
 select c.id into candidate from private.purge_candidates c join private.service_files f using(id) order by c.id limit 1;
 if candidate is null then return;end if;
 perform private.lock_evidence_order(candidate);
 return query select f.id,c.object_key,f.archived_at is not null from private.purge_candidates c join private.service_files f using(id)
 where f.id=candidate for update of f;
end $$;
create or replace function private.stage_service_purge(eid uuid,recovery bytea) returns void language plpgsql security definer set search_path='' as $$
declare content bytea;digest text;
begin
 perform private.lock_evidence_order(eid);
 if not exists(select from private.purge_candidates where id=eid) then raise exception 'Evidência protegida';end if;
 select coalesce(f.payload,recovery),e.sha256 into strict content,digest from private.service_files f join private.evidence e using(id) where id=eid for update of f;
 if content is null or encode(sha256(content),'hex')<>digest then raise exception 'Cópia de recuperação inválida';end if;
 update private.service_files set payload=content,archived_at=null,purge_started=coalesce(purge_started,now()) where id=eid;
end $$;
create or replace function private.lock_service_delete(eid uuid) returns text language plpgsql security definer set search_path='' as $$
declare k text;
begin
 perform private.lock_evidence_order(eid);
 select c.object_key into k from private.purge_candidates c join private.service_files f using(id) where f.id=eid and f.purge_started is not null and f.payload is not null for update of f;
 return k;
end $$;
create or replace function private.confirm_service_purge(eid uuid) returns void language plpgsql security definer set search_path='' as $$
declare oid uuid:=private.lock_evidence_order(eid); prefix text;
begin
 if private.lock_service_delete(eid) is null then raise exception 'Evidência protegida';end if;
 update private.evidence set purged_at=now() where id=eid;
 update private.service_files set payload=null where id=eid;
 select case kind when 'entrega' then 'entrega' else 'os' end into prefix from private.operations where id=oid;
 insert into public.audit_events(event,entity,after_state) select prefix||'.evidencia_expurgada',oid::text,jsonb_build_object('id',eid,'sha256',sha256,'fase',phase,'rotina','retencao-diaria') from private.evidence where id=eid;
end $$;
revoke all on function private.operation_image_visible(uuid),private.lock_evidence_order(uuid) from public,anon,authenticated;
