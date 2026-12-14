create function public.service_read(oid uuid default null, q text default '', situation text default '', page_no integer default 1, goldsmith boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o private.service_orders; result jsonb; base jsonb; skip integer:=25*(least(100000,greatest(1,page_no))-1);
begin
 if not private.permitted('os.ler') then raise exception 'Acesso negado' using errcode='42501'; end if;
 select jsonb_build_object('locais',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',label,'tipo',kind) order by label),'[]') from private.locations where id<>'3d140001-0000-4000-8000-000000000001'),
 'equipe',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',display_name,'perfil',role) order by display_name),'[]') from public.profiles where active and role in ('vendedor','ourives','gerente','administrador','proprietaria'))) into base;
 if oid is null then
 with visible as materialized(select o1.*,p.display_name as responsavel,p.role='ourives' as no_ourives,
  op.completed_at, (select count(*) from private.service_items i where i.order_id=o1.id) as quantidade
  from private.service_orders o1 join public.profiles p on p.id=o1.custodian join private.operations op on op.id=o1.id where private.service_visible(o1)),
 filtered as (select * from visible where (situation='' or status=situation) and (not goldsmith or (no_ourives and completed_at is null)) and
 (q='' or customer ilike '%'||left(q,120)||'%' or phone ilike '%'||left(q,32)||'%' or
 (regexp_replace(left(q,32),'[^0-9]','','g')<>'' and regexp_replace(phone,'[^0-9]','','g') like '%'||regexp_replace(left(q,32),'[^0-9]','','g')||'%')
 or number::text=regexp_replace(upper(left(q,32)),'^OS-','','g')))
 select jsonb_build_object('total',(select count(*) from filtered),'ordens',(select coalesce(jsonb_agg(to_jsonb(t) order by number desc),'[]') from
 (select id,number,status,customer,phone,due,responsavel,quantidade,completed_at from filtered order by number desc limit 25 offset skip)t),
 'atrasadas',(select count(*) from visible where completed_at is null and due<current_date and status not in ('Cancelada','Disponível para retirada','Em cadastro')),
 'ourives',(select coalesce(sum(quantidade),0) from visible where no_ourives and completed_at is null),
 'arquivos',(select jsonb_build_object('ativos',count(*) filter(where e.purged_at is null and f.variant='foto'),'bytes',coalesce(sum(f.size_bytes) filter(where e.purged_at is null),0),
 'r2',coalesce(sum(f.size_bytes) filter(where archived_at is not null and e.purged_at is null),0),'expurgados',count(*) filter(where e.purged_at is not null))
 from private.evidence e join private.service_files f using(id) join visible v on v.id=e.operation_id)) into result;
 else
 select * into strict o from private.service_orders where id=oid;
 if not private.service_visible(o) then raise exception 'Acesso negado' using errcode='42501'; end if;
 select jsonb_build_object('ordem',to_jsonb(o),'conclusao',(select completed_at from private.operations where id=oid),
 'pecas',(select jsonb_agg(to_jsonb(i) order by ordinal) from private.service_items i where order_id=oid),
 'transicoes',(select coalesce(jsonb_agg(target),'[]') from private.service_flow where source=o.status),
 'eventos',(select coalesce(jsonb_agg(to_jsonb(t) order by id desc),'[]') from
 (select e.*,p.display_name as funcionario,l.label as destino,prev.label as origem,a.display_name as entregou,b.display_name as recebeu
 from private.service_events e join public.profiles p on p.id=e.actor join private.locations l on l.id=e.location left join private.locations prev on prev.id=e.previous_location
 left join public.profiles a on a.id=e.previous_custodian join public.profiles b on b.id=e.custodian where order_id=oid order by e.id desc limit 25 offset skip)t),
 'eventos_total',(select count(*) from private.service_events where order_id=oid),
 'fotos',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'grupo',f.photo,'variante',variant,'peca',item,'fase',phase,'autor',p.display_name,
 'instante',captured_at,'hash',sha256,'expurgo',purged_at) order by captured_at,e.id),'[]')
 from private.service_files f join private.evidence e using(id) join public.profiles p on p.id=e.captured_by where e.operation_id=oid),
 'bloqueios',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from private.retention_holds h where operation_id=oid and released_at is null),
 'recibos',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'tipo',kind)),'[]') from private.service_receipts where order_id=oid)) into result;
 end if;
 return base||result;
end $$;

create function public.service_receipt(rid uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(r) from private.service_receipts r join private.service_orders o on o.id=r.order_id where r.id=rid and private.service_visible(o)
 and not exists(select from public.profiles where id=auth.uid() and role='ourives')
$$;

create function private.service_mac(eid uuid,expires bigint) returns text language sql stable security definer set search_path='' as $$
 select encode(extensions.hmac(convert_to(eid::text||':'||expires::text||':'||auth.uid()::text||':'||(auth.jwt()->>'session_id'),'UTF8'),secret,'sha256'),'hex') from private.service_signing
$$;
create function public.service_image_ticket(eid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare expires bigint:=floor(extract(epoch from now()))::bigint+180;
begin
 if not exists(select from private.evidence e join private.service_orders o on o.id=e.operation_id where e.id=eid and e.purged_at is null and private.service_visible(o)) then raise exception 'Acesso negado' using errcode='42501'; end if;
 return jsonb_build_object('exp',expires,'sig',private.service_mac(eid,expires));
end $$;
create function public.service_image(eid uuid,expires bigint,signature text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('mime',f.mime,'key',e.object_key,'body',encode(f.payload,'base64'),'hash',e.sha256)
 from private.evidence e join private.service_orders o on o.id=e.operation_id join private.service_files f on f.id=e.id
 where e.id=eid and e.purged_at is null and private.service_visible(o)
 and expires between floor(extract(epoch from now()))::bigint and floor(extract(epoch from now()))::bigint+180
 and signature=private.service_mac(eid,expires)
$$;
revoke all on function private.service_mac(uuid,bigint),public.service_read(uuid,text,text,integer,boolean),public.service_receipt(uuid),public.service_image_ticket(uuid),public.service_image(uuid,bigint,text) from public,anon,authenticated;
grant execute on function public.service_read(uuid,text,text,integer,boolean),public.service_receipt(uuid),public.service_image_ticket(uuid),public.service_image(uuid,bigint,text) to authenticated;
