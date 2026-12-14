alter table private.service_orders add column presenter text, add column presenter_id text;
create table private.service_waivers(id bigint generated always as identity primary key,order_id uuid not null references private.service_orders,
 actor uuid not null references public.profiles,request uuid not null,scope jsonb not null, approved_at timestamptz not null default now());
alter table private.service_waivers enable row level security;
revoke all on private.service_waivers from public,anon,authenticated;
create trigger immutable_service_waiver before update or delete on private.service_waivers for each row execute function private.reject_change();

alter function public.service_command(text,uuid,integer,uuid,jsonb) rename to service_command_core;
alter function public.service_command_core(text,uuid,integer,uuid,jsonb) set schema private;
revoke all on function private.service_command_core(text,uuid,integer,uuid,jsonb) from public,anon,authenticated;

create function public.service_command(action text,oid uuid,expected integer,req uuid,d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare o private.service_orders; i private.service_items; scope jsonb; k text; result uuid; who text; doc text;
begin
 if not private.permitted('os.ler') or req is null then raise exception 'Acesso negado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||req::text,0));
 if exists(select from private.service_requests where actor=auth.uid() and request=req) then
   return private.service_command_core(action,oid,expected,req,d); end if;
 if action='criar' then
   who:=private.service_text(d,'depositante',120,false);doc:=private.service_text(d,'id_depositante',80,false);
   if (who='')<>(doc='') then raise exception 'Identifique quem entregou a peça'; end if;
 elsif action in ('excecao','retirar') then
   select * into strict o from private.service_orders where id=oid for update;
   if not private.service_visible(o) or (action='excecao' and not private.service_admin()) or
     (action='retirar' and (not private.permitted('os.retirar') or o.custodian<>auth.uid())) then raise exception 'Acesso negado' using errcode='42501'; end if;
   if expected is distinct from o.version then raise exception 'A ordem mudou. Atualize a consulta.' using errcode='40001'; end if;
   if action='excecao' then
     scope:=d->'dispensas';
     if jsonb_typeof(scope) is distinct from 'array' or jsonb_array_length(scope) not between 1 and 61 then raise exception 'Selecione as pendências autorizadas'; end if;
     for k in select jsonb_array_elements_text(scope) loop
       if k is null or (k<>'pagamento' and not exists(select from private.service_items where order_id=oid and k in ('foto-'||id,'peso-'||id))) then raise exception 'Dispensa inválida para a ordem'; end if;
     end loop;
   elsif o.exception_by is not null then
     select w.scope into strict scope from private.service_waivers w where w.order_id=oid and w.actor=o.exception_by order by w.id desc limit 1;
     if o.estimate>o.deposit and (d->>'pago') is distinct from 'true' and not scope?'pagamento' then raise exception 'Confirmação financeira não dispensada'; end if;
     for i in select * from private.service_items where order_id=oid loop
       if i.initial_weight is not null and nullif(d->'finais'->i.id::text->>'peso','') is null and not scope?('peso-'||i.id) then raise exception 'Peso final não dispensado';end if;
       if not scope?('foto-'||i.id) and not exists(select from private.evidence e join private.service_files f using(id) where f.item=i.id and e.phase='devolucao' and f.variant='foto') then raise exception 'Foto final não dispensada';end if;
     end loop;
   end if;
 end if;
 result:=private.service_command_core(action,oid,expected,req,d);
 if action='criar' then update private.service_orders set presenter=coalesce(nullif(who,''),customer),presenter_id=coalesce(nullif(doc,''),customer_id) where id=result;
 elsif action='excecao' then insert into private.service_waivers(order_id,actor,request,scope) values(oid,auth.uid(),req,scope); end if;
 return result;
end $$;
-- O comprovante conserva a pessoa que entregou as peças e o escopo excepcional aprovado.
alter function private.issue_service_receipt(private.service_orders,text,jsonb) rename to issue_service_receipt_snapshot;
create function private.issue_service_receipt(o private.service_orders,k text,acceptance jsonb) returns void language sql set search_path='' as $$
 select private.issue_service_receipt_snapshot(o,k,acceptance||jsonb_strip_nulls(jsonb_build_object(
 'depositante',coalesce(o.presenter,o.customer),'identificacao_depositante',coalesce(o.presenter_id,o.customer_id),
 'dispensas',case when acceptance->>'excecao' is not null then (select scope from private.service_waivers where order_id=o.id order by id desc limit 1) end)))
$$;
revoke all on function private.issue_service_receipt(private.service_orders,text,jsonb),public.service_command(text,uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.service_command(text,uuid,integer,uuid,jsonb) to authenticated;
