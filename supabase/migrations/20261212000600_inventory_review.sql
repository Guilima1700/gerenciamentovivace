alter table private.counts add column closed_by uuid references public.profiles;
alter table private.custody_events add column inventory_id uuid references private.counts;
create function private.record_count_closure() returns trigger language plpgsql set search_path='' as $$
begin
 new.closed_by:=auth.uid();
 return new;
end $$;
create trigger count_closure before update of status on private.counts for each row when(new.status='Encerrado') execute function private.record_count_closure();
create function private.review_adjustment() returns trigger language plpgsql set search_path='' as $$
declare original private.stock; session_count private.counts;
begin
 select * into strict session_count from private.counts where id=replace(new.reason,'Inventário ','')::uuid;
 new.inventory_id:=session_count.id;
 if session_count.closed_by=new.approved_by then raise exception 'A aprovação deve ser feita por outra pessoa que a do encerramento';end if;
 select * into strict original from private.stock where id=new.piece_id;
 new.custodian_id:=original.custodian_id;
 if new.state not in ('Ausente','Avariada','Reservada') then new.state:='Disponível';end if;
 return new;
end $$;
create trigger inventory_adjustment before insert on private.custody_events for each row when(new.movement='Ajuste de inventário') execute function private.review_adjustment();
revoke all on function private.record_count_closure(),private.review_adjustment() from public,anon,authenticated;

