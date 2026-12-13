insert into auth.users(id) values ('00000000-0000-4000-8000-000000000021'),('00000000-0000-4000-8000-000000000022');
insert into public.profiles(id,display_name,role) values ('00000000-0000-4000-8000-000000000021','Supervisora','gerente'),('00000000-0000-4000-8000-000000000022','Entregador','motoboy');
insert into auth.sessions(id,user_id) values('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000021');
do $$
declare supervisor text:='{"sub":"00000000-0000-4000-8000-000000000021","session_id":"00000000-0000-4000-8000-000000000023","aal":"aal1"}';
 original text:=current_setting('request.jwt.claims'); missing uuid; inv uuid; unit_id uuid; exchange_unit uuid; order_id uuid; location_id uuid; remote_id uuid; data jsonb; kind text; seq integer; clerk uuid:=auth.uid();
begin
 select id into strict missing from private.pieces where reference='TEST02';
 select id into strict inv from private.counts where label='Cega';
 perform set_config('request.jwt.claims',supervisor,true);
 begin
 perform public.stock_command('ajustar',jsonb_build_object('peca',(select id from private.pieces where reference='TEST01'),'inventario',inv),gen_random_uuid());
 raise exception 'Inventário antigo substituiu uma venda posterior';
 exception when raise_exception then if sqlerrm not like 'Peça alterada.%' then raise;end if;end;
 perform public.stock_command('ajustar',jsonb_build_object('peca',missing,'inventario',inv),gen_random_uuid());
 if not exists(select 1 from private.stock where id=missing and state='Ausente') then raise exception 'Ajuste de ausência não confirmado';end if;
 perform set_config('request.jwt.claims',original,true);
 select id into strict location_id from private.locations where label='Vitrine A';
 remote_id:=public.stock_command('local','{"nome":"Destino autorizado","tipo":"Externo"}',gen_random_uuid());
 unit_id:=public.stock_command('entrada',jsonb_build_object('produto',(select id from private.products where sku='TEST'),'codigo','TEST03','destino',location_id,'origem','Fornecedor','motivo','Recebimento','data',current_date),gen_random_uuid());
 select id into strict exchange_unit from private.pieces where reference='TEST01';
 order_id:=public.stock_command('mover',jsonb_build_object('tipo','Troca','peca',exchange_unit,'versao',3,'destino',location_id,'responsavel',clerk,'motivo','Trocar modelo','ordem','T1','substituta','TEST03'),gen_random_uuid());
 perform set_config('request.jwt.claims',supervisor,true);
 perform public.stock_command('aprovar',jsonb_build_object('pedido',order_id),gen_random_uuid());
 if not exists(select 1 from private.stock where id=unit_id and state='Vendida') or not exists(select 1 from private.stock where id=exchange_unit and state='Disponível') then raise exception 'Troca incompleta';end if;
 perform set_config('request.jwt.claims',original,true);
 foreach kind in array array['Devolução','Reserva','Devolução','Avaria','Envio para manutenção','Retorno de manutenção','Envio por motoboy','Retorno de entrega','Consignação','Devolução','Demonstração externa','Devolução','Perda'] loop
 select sequence_no into strict seq from private.stock where id=unit_id;
 data:=jsonb_build_object('tipo',kind,'peca',unit_id,'versao',seq,'destino',case when kind in ('Envio por motoboy','Consignação','Demonstração externa') then remote_id else location_id end,'responsavel',case when kind='Envio por motoboy' then '00000000-0000-4000-8000-000000000022'::uuid else clerk end,'motivo','Teste do fluxo','ordem','OR1','destinatario','Recebedor autorizado');
 order_id:=public.stock_command('mover',data,gen_random_uuid());
 if kind in ('Envio por motoboy','Consignação','Demonstração externa','Perda') then
 if (select sequence_no from private.stock where id=unit_id)<>seq then raise exception 'Mudança antes da aprovação';end if;
 perform set_config('request.jwt.claims',supervisor,true);
 perform public.stock_command('aprovar',jsonb_build_object('pedido',order_id),gen_random_uuid());
 perform set_config('request.jwt.claims',original,true);
 end if;
 if (select sequence_no from private.stock where id=unit_id)<>seq+1 then raise exception 'Transição incompleta';end if;
 end loop;
 if (select count(distinct movement) from private.custody_events)<>15 then raise exception 'Cobertura de movimentos incompleta';end if;
 unit_id:=public.stock_command('entrada',jsonb_build_object('produto',(select id from private.products where sku='TEST'),'codigo','CLIENTE01','cliente','Cliente de teste','destino',location_id,'origem','Cliente','motivo','Guarda','data',current_date),gen_random_uuid());
 begin
 perform public.stock_command('mover',jsonb_build_object('tipo','Venda','peca',unit_id,'versao',1,'destino',location_id,'responsavel',clerk,'motivo','Venda'),gen_random_uuid());
 raise exception 'Venda de propriedade de cliente aceita';
 exception when raise_exception then if sqlerrm not like 'Movimentação incompatível%' then raise;end if;end;
 order_id:=public.stock_command('mover',jsonb_build_object('tipo','Transferência','peca',unit_id,'versao',1,'destino',remote_id,'responsavel',clerk,'motivo','Transporte','ordem','OT1','destinatario','Cliente'),gen_random_uuid());
 if not exists(select 1 from private.move_requests where id=order_id and status='Pendente') or (select sequence_no from private.stock where id=unit_id)<>1 then raise exception 'Transferência externa sem aprovação';end if;
end $$;

