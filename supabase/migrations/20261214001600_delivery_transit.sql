create index delivery_active_orders on private.delivery_items(delivery,piece) where active;
create function public.delivery_transit(seller uuid default null,driver uuid default null,page_no integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.permitted('entrega.ler') or exists(select from public.profiles where id=auth.uid() and role='motoboy') then
   raise exception 'Acesso negado' using errcode='42501';
 end if;
 return (
   with transit as (
     select o.id as delivery,o.number,o.customer,o.due,p.reference,g.name as description,
            c.display_name as courier,i.price,i.status
     from private.delivery_items i join private.deliveries o on o.id=i.delivery
     join private.pieces p on p.id=i.piece join private.products g on g.id=p.product
     join public.profiles c on c.id=o.courier
     where i.active and o.dispatched_by is not null
       and (seller is null or o.requester=seller) and (driver is null or o.courier=driver)
   )
   select jsonb_build_object('total',(select count(*) from transit),'lista',(
     select coalesce(jsonb_agg(to_jsonb(t) order by due,number,reference),'[]') from (
       select * from transit order by due,number,reference limit 25
       offset 25*(least(100000,greatest(1,page_no))-1)
     ) t
   ))
 );
end $$;
revoke all on function public.delivery_transit(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.delivery_transit(uuid,uuid,integer) to authenticated;
