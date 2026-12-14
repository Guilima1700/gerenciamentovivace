create function public.service_goldsmith_pieces(q text default '',situation text default '',page_no integer default 1) returns jsonb
language sql stable security definer set search_path='' as $$
 with items as (
 select o.id as order_id,o.number,i.ordinal,i.description,i.material,o.status,p.display_name as custodian,l.label as location,o.due
 from private.service_orders o join private.service_items i on i.order_id=o.id join public.profiles p on p.id=o.custodian
 join private.locations l on l.id=o.location join private.operations op on o.id=op.id
 where private.service_visible(o) and p.role='ourives' and op.completed_at is null and (situation='' or o.status=situation)
 and (q='' or o.customer ilike '%'||left(q,120)||'%' or o.phone ilike '%'||left(q,32)||'%' or
 (regexp_replace(left(q,32),'[^0-9]','','g')<>'' and regexp_replace(o.phone,'[^0-9]','','g') like '%'||regexp_replace(left(q,32),'[^0-9]','','g')||'%')
 or o.number::text=regexp_replace(upper(left(q,32)),'^OS-','','g')))
 select jsonb_build_object('total',(select count(*) from items),'rows',(select coalesce(jsonb_agg(to_jsonb(t) order by number desc,ordinal),'[]') from
 (select * from items order by number desc,ordinal limit 25 offset (25*(least(100000,greatest(1,page_no))-1))) t))
$$;
revoke all on function public.service_goldsmith_pieces(text,text,integer) from public,anon,authenticated;
grant execute on function public.service_goldsmith_pieces(text,text,integer) to authenticated;
