-- A cópia transitória verificada permite recuperação entre DELETE no R2 e COMMIT no banco.
create function private.stage_service_purge(eid uuid, recovery bytea) returns void language plpgsql security definer set search_path='' as $$
declare o uuid; content bytea; digest text;
begin
 select s.id into strict o from private.service_orders s join private.evidence e on e.operation_id=s.id where e.id=eid for update of s;
 if not exists(select from private.purge_candidates where id=eid) then raise exception 'Evidência protegida'; end if;
 select coalesce(f.payload,recovery),e.sha256 into strict content,digest from private.service_files f join private.evidence e using(id) where id=eid for update of f;
 if content is null or encode(sha256(content),'hex')<>digest then raise exception 'Cópia de recuperação inválida'; end if;
 update private.service_files set payload=content,archived_at=null,purge_started=coalesce(purge_started,now()) where id=eid;
end $$;
create function private.lock_service_delete(eid uuid) returns text language plpgsql security definer set search_path='' as $$
declare o uuid; k text;
begin
 select s.id into strict o from private.service_orders s join private.evidence e on e.operation_id=s.id where e.id=eid for update of s;
 select c.object_key into k from private.purge_candidates c join private.service_files f using(id) where f.id=eid and f.purge_started is not null and f.payload is not null for update of f;
 return k;
end $$;
create or replace function private.next_service_archive() returns table(eid uuid,key text,mime text,digest text,body bytea)
language sql volatile security definer set search_path='' as $$
 select f.id,e.object_key,f.mime,e.sha256,f.payload from private.service_files f join private.evidence e on e.id=f.id
 where f.payload is not null and f.archived_at is null and f.purge_started is null and e.purged_at is null order by f.id limit 1 for update of f skip locked
$$;

create function private.guard_service_evidence() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from private.service_files where id=old.id) then
   if tg_op='DELETE' then raise exception 'Metadados de evidência imutáveis'; end if;
   if (to_jsonb(old)-'purged_at') is distinct from (to_jsonb(new)-'purged_at') or old.purged_at is not null or
     new.purged_at is null or private.lock_service_delete(old.id) is null then raise exception 'Alteração de evidência recusada'; end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger protect_service_evidence before update or delete on private.evidence for each row execute function private.guard_service_evidence();

create or replace view private.stock as
select p.id,p.reference,p.product,p.owner_name,p.entered,coalesce(g.name,i.description) as name,coalesce(g.sku,p.reference) as sku,
coalesce(g.details,'{}')||coalesce(u.details,'{}')||case when i.id is null then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object('material',i.material,'peso',i.initial_weight)) end as details,
e.sequence_no,e.location_id,e.state,e.custodian_id,i.order_id as service_order
from private.pieces p left join private.products g on g.id=p.product left join private.unit_specs u on u.piece=p.id left join private.service_items i on i.id=p.id
cross join lateral(select * from private.custody_events where piece_id=p.id order by sequence_no desc limit 1)e;

revoke all on function private.stage_service_purge(uuid,bytea),private.lock_service_delete(uuid),private.guard_service_evidence() from public,anon,authenticated;
