-- Todas as decisões de custódia/retenção serializam na mesma linha da OS.
create function private.next_service_archive() returns table(eid uuid,key text,mime text,digest text,body bytea)
language sql volatile security definer set search_path='' as $$
 select f.id,e.object_key,f.mime,e.sha256,f.payload from private.service_files f join private.evidence e on e.id=f.id
 where f.payload is not null and f.archived_at is null and e.purged_at is null order by f.id limit 1 for update of f skip locked
$$;
create function private.confirm_service_archive(eid uuid,digest text) returns void language plpgsql security definer set search_path='' as $$
begin
 update private.service_files f set payload=null,archived_at=now() from private.evidence e where f.id=eid and e.id=f.id and e.sha256=digest
 and e.purged_at is null and encode(sha256(f.payload),'hex')=digest;
 if not found then raise exception 'Falha de integridade da evidência'; end if;
end $$;

create function private.next_service_purge() returns table(eid uuid,key text,archived boolean)
language plpgsql security definer set search_path='' as $$
declare oid uuid;
begin
 select o.id into oid from private.service_orders o where exists(select 1 from private.purge_candidates c join private.evidence e using(id)
 where e.operation_id=o.id) and o.status in ('Entregue','Cancelada') order by o.number limit 1 for update of o skip locked;
 if oid is null then return; end if;
 -- Nova leitura após adquirir o bloqueio da ordem. O chamador conserva a transação até verificar a remoção.
 return query select f.id,e.object_key,f.archived_at is not null from private.purge_candidates c join private.evidence e using(id)
 join private.service_files f on f.id=e.id where e.operation_id=oid order by f.id limit 1 for update of f;
end $$;
create function private.confirm_service_purge(eid uuid) returns void language plpgsql security definer set search_path='' as $$
declare oid uuid;
begin
 select o.id into strict oid from private.service_orders o join private.evidence e on e.operation_id=o.id where e.id=eid and o.status in ('Entregue','Cancelada') for update of o;
 if not exists(select from private.purge_candidates where id=eid) then raise exception 'Evidência protegida'; end if;
 update private.evidence set purged_at=now() where id=eid;
 update private.service_files set payload=null where id=eid;
 insert into public.audit_events(event,entity,after_state) select 'os.evidencia_expurgada',oid::text,jsonb_build_object('id',eid,'sha256',sha256,'fase',phase,'rotina','retencao-diaria') from private.evidence where id=eid;
end $$;
revoke all on function private.next_service_archive(),private.confirm_service_archive(uuid,text),private.next_service_purge(),private.confirm_service_purge(uuid) from public,anon,authenticated;
