select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000003","aal":"aal2"}',false);
select public.stock_command('local','{"nome":"Vitrine A","tipo":"Vitrine"}',gen_random_uuid()) as a \gset
select public.stock_command('local','{"nome":"Cofre B","tipo":"Cofre"}',gen_random_uuid()) as b \gset
select public.stock_command('produto','{"sku":"TEST","nome":"Anel","categoria":"Anéis","custo":""}',gen_random_uuid()) as product \gset
select public.stock_command('entrada',jsonb_build_object('produto',:'product','codigo','TEST01','destino',:'a','origem','Fornecedor','motivo','Recebimento','data',current_date),gen_random_uuid()) as piece \gset
select public.stock_command('entrada',jsonb_build_object('produto',:'product','codigo','TEST02','destino',:'a','origem','Fornecedor','motivo','Recebimento','data',current_date),gen_random_uuid());
select public.stock_command('abrir',jsonb_build_object('nome','Cega','cego',true,'local',:'a'),gen_random_uuid()) as inventory \gset
select public.stock_command('ler',jsonb_build_object('inventario',:'inventory','codigo','TEST01','local',:'b'),gen_random_uuid());
do $$declare inv uuid:=(select id from private.counts limit 1); payload jsonb;begin
 payload:=public.stock_read('inventario',jsonb_build_object('inventario',inv));
 if jsonb_array_length(payload->'lines')<>1 or (payload->'lines'->0->>'expected') is not null then raise exception 'Contagem cega exposta';end if;
 perform public.stock_command('encerrar',jsonb_build_object('inventario',inv),gen_random_uuid());
 if (select count(*) from private.count_lines where expected is distinct from observed)<>2 or exists(select 1 from private.custody_events where sequence_no>1) then raise exception 'Divergências ou ajuste automático indevido';end if;
 begin
 perform public.stock_command('ajustar',jsonb_build_object('inventario',inv,'peca',(select id from private.pieces where reference='TEST01')),gen_random_uuid());
 raise exception 'Autoaprovação permitida';
 exception when raise_exception then if sqlerrm<>'Ajuste exige divergência e aprovação independente' then raise;end if;end;
end $$;
select jsonb_build_object('tipo','Transferência','peca',:'piece','versao',1,'destino',:'b','responsavel','00000000-0000-4000-8000-000000000001','motivo','Mudança') as transfer \gset
select format('select public.stock_command(%L,%L,%L)','mover',:'transfer',gen_random_uuid()) as cmd \gset
select pg_temp.race(:'cmd',:'cmd',false);
select jsonb_build_object('tipo','Venda','peca',:'piece','versao',2,'destino',:'a','responsavel','00000000-0000-4000-8000-000000000001','motivo','Venda de teste') as sale \gset
select pg_temp.race(format('select public.stock_command(%L,%L,%L)','mover',:'sale',gen_random_uuid()),format('select public.stock_command(%L,%L,%L)','mover',:'sale',gen_random_uuid()),true);
do $$begin
 if (select count(*) from private.custody_events where movement='Venda')<>1 or (select count(*) from private.custody_events where movement='Transferência')<>1 then raise exception 'Evento duplicado';end if;
 begin
 perform public.stock_command('mover',jsonb_build_object('tipo','Venda','peca',(select id from private.pieces where reference='TEST01'),'versao',3,'destino',(select id from private.locations where kind<>'Externo' limit 1),'responsavel',auth.uid(),'motivo','Nova venda'),gen_random_uuid());
 raise exception 'Venda sem saldo aceita';
 exception when raise_exception then if sqlerrm not like 'Movimentação incompatível%' then raise;end if;end;
 perform set_config('request.jwt.claims','{}',true);
 begin perform public.stock_command('local','{"nome":"Indevido","tipo":"Outra"}',gen_random_uuid());raise exception 'Sem permissão';
 exception when insufficient_privilege then null;end;
end $$;

