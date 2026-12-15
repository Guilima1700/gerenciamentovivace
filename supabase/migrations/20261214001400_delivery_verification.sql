-- O contato usado no aceite é conferido pelo aprovador a partir do documento comercial.
alter table private.couriers add check(length(regexp_replace(phone,'[^0-9]','','g')) between 8 and 15);
alter table private.deliveries add check(length(regexp_replace(phone,'[^0-9]','','g')) between 8 and 15);
create function private.verify_delivery_contact() returns trigger language plpgsql set search_path='' as $$
declare driver_phone text;
begin
 if new.approved_by is null or new.status<>'Autorizada' then return new;end if;
 select regexp_replace(phone,'[^0-9]','','g') into driver_phone from private.couriers where id=new.courier;
 if right(driver_phone,10)=right(regexp_replace(new.phone,'[^0-9]','','g'),10) then raise exception 'Telefone do destinatário coincide com o do entregador';end if;
 if new.email is not null and exists(select from auth.users u join public.profiles p on p.id=u.id where lower(to_jsonb(u)->>'email')=lower(new.email)) then raise exception 'O contato de confirmação deve pertencer ao cliente';end if;
 return new;
end $$;
create trigger delivery_verify_contact before update of approved_by,email on private.deliveries for each row execute function private.verify_delivery_contact();
revoke all on function private.verify_delivery_contact() from public,anon,authenticated;

-- Fila priorizada e totais por situação sem transferir o histórico completo para o navegador.
create function public.delivery_queue(tab text,seller uuid,driver uuid,page_no int) returns jsonb language sql stable security definer set search_path='' as $$
 with visible as materialized (
 select o.id,o.number,o.customer,o.status,o.due,op.completed_at,
 o.status='Aguardando autorização' as waiting,o.status='Concluída' as delivered,op.completed_at is null and o.due<now() as late
 from private.deliveries o join private.operations op using(id) where private.delivery_visible(o)
 and (seller is null or o.requester=seller) and (driver is null or o.courier=driver)),
 filtered as (select * from visible where case tab when 'pendentes' then waiting when 'andamento' then completed_at is null and not waiting
 when 'concluidas' then delivered when 'atrasadas' then late else tab='todas' end)
 select jsonb_build_object('total',(select count(*) from filtered),'concluidas',(select count(*) from visible where delivered),
 'lista',(select coalesce(jsonb_agg(to_jsonb(t) order by number desc),'[]') from (
 select id,number,customer,status,due,late from filtered order by number desc limit 25 offset 25*(least(100000,greatest(1,page_no))-1))t))
$$;
revoke all on function public.delivery_queue(text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.delivery_queue(text,uuid,uuid,integer) to authenticated;
