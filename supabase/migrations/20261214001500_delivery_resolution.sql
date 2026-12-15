alter table private.delivery_policy add check (threshold <> 'NaN'::numeric);
alter table private.delivery_items add check (price <> 'NaN'::numeric);

-- Uma revisão encerrada em uma entrega já concluída inicia um novo prazo de retenção.
create function private.delivery_retention_after_resolution() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='resolver' then
   update private.operations set completed_at=now() where id=new.delivery and completed_at is not null;
 end if;
 return new;
end $$;
create trigger delivery_retention_after_resolution after insert on private.delivery_events
for each row when (new.kind='resolver') execute function private.delivery_retention_after_resolution();
revoke all on function private.delivery_retention_after_resolution() from public,anon,authenticated;

create function public.delivery_receipt(oid uuid,rid bigint) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',e.id,'kind',e.kind,'at',e.at,'nome',coalesce(p.display_name,'Destinatário'),
 'dados',case when (select role from public.profiles where id=auth.uid())='motoboy' then e.details-'nota'-'comprovacao' else e.details end)
 from private.delivery_events e join private.deliveries o on o.id=e.delivery left join public.profiles p on p.id=e.actor
 where e.id=rid and o.id=oid and e.kind in ('aceitar','recebimento_cliente') and private.delivery_visible(o)
$$;
revoke all on function public.delivery_receipt(uuid,bigint) from public,anon,authenticated;
grant execute on function public.delivery_receipt(uuid,bigint) to authenticated;
