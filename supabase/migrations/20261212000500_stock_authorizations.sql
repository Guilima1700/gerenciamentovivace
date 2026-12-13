-- Freeze both sides of an exchange and the delivery instructions before approval.
create function private.check_move_request() returns trigger language plpgsql set search_path='' as $$
declare replacement private.stock; source private.stock;
begin
 select * into strict source from private.stock where id=(new.payload->>'peca')::uuid;
 if new.payload->>'tipo'='Troca' then
 select * into strict replacement from private.stock where reference=new.payload->>'substituta';
 if source.state<>'Vendida' or replacement.state<>'Disponível' or replacement.owner_name is not null or replacement.id=source.id then raise exception 'Troca exige uma peça vendida e uma substituta disponível da loja';end if;
 new.payload:=new.payload||jsonb_build_object('substituta_id',replacement.id,'substituta_versao',replacement.sequence_no,'destino_substituta',source.location_id);
 elsif new.payload->>'tipo' in ('Envio por motoboy','Consignação','Demonstração externa') then
 if nullif(trim(new.payload->>'destinatario'),'') is null or not exists(select 1 from private.locations where id=(new.payload->>'destino')::uuid and kind='Externo') then raise exception 'Informe destinatário e destino externo cadastrado';end if;
 if new.payload->>'tipo'='Envio por motoboy' and not exists(select 1 from public.profiles where id=(new.payload->>'responsavel')::uuid and role='motoboy' and active) then raise exception 'Selecione um motoboy ativo';end if;
 end if;
 return new;
end $$;
create trigger authorize_move before insert on private.move_requests for each row execute function private.check_move_request();
create function private.finish_exchange() returns trigger language plpgsql set search_path='' as $$
declare proposal private.move_requests;
begin
 select * into strict proposal from private.move_requests where id=new.request_id;
 perform private.apply_move(jsonb_build_object('tipo','Venda','peca',proposal.payload->>'substituta_id','versao',proposal.payload->>'substituta_versao','destino',proposal.payload->>'destino_substituta','responsavel',new.custodian_id,'motivo','Substituição na troca '||proposal.id,'ordem',new.order_ref),new.actor_id,new.approved_by,gen_random_uuid());
 return null;
end $$;
create trigger exchange_pair after insert on private.custody_events for each row when (new.movement='Troca') execute function private.finish_exchange();
revoke all on function private.check_move_request(),private.finish_exchange() from public,anon,authenticated;

