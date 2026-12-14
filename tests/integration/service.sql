-- Dados exclusivamente sintéticos. Os papéis e as duas primeiras identidades vêm de concurrency.sql.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000091');
insert into public.profiles(id,display_name,role) values ('00000000-0000-4000-8000-000000000091','Ourives da suíte','ourives');
insert into auth.sessions(id,user_id) values ('00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000091'),
 ('00000000-0000-4000-8000-000000000093','00000000-0000-4000-8000-000000000002');
create function pg_temp.login_os(who text) returns void language plpgsql as $$
declare u uuid; s uuid;
begin
 u:=case who when 'vendedor' then '00000000-0000-4000-8000-000000000002' when 'ourives' then '00000000-0000-4000-8000-000000000091' else '00000000-0000-4000-8000-000000000001' end;
 s:=case who when 'vendedor' then '00000000-0000-4000-8000-000000000093' when 'ourives' then '00000000-0000-4000-8000-000000000092' else '00000000-0000-4000-8000-000000000003' end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'session_id',s,'aal','aal2')::text,true);
end $$;
create function pg_temp.cmd(a text,o uuid,d jsonb default '{}') returns uuid language sql as $$
 select public.service_command(a,o,(select version from private.service_orders where id=o),gen_random_uuid(),d)
$$;
do $$
declare o uuid; i uuid; j uuid; loc uuid; img text:='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AD//Z'; ticket jsonb; eid uuid; v int; req uuid:=gen_random_uuid();
 w jsonb; final jsonb; rec record; operator_id uuid:='00000000-0000-4000-8000-000000000002'; smith uuid:='00000000-0000-4000-8000-000000000091'; hold_id uuid;
begin
 perform pg_temp.login_os('vendedor'); select id into loc from private.locations where kind<>'Externo' limit 1;
 w:=jsonb_build_object('cliente','Pessoa Fictícia','identificacao','DOC-A','telefone','11999999999','servico','Solda','previsao',current_date+2,'local',loc,
 'terceiro','Pessoa Autorizada','id_terceiro','DOC-B','autorizacao','Aceite do titular no balcão','sinal',5,'orcamento',80,
 'itens','[{"descricao":"Anel","material":"Ouro","peso":"3.2","estado":"Usado","avarias":"Risco interno"},{"descricao":"Pulseira","material":"Prata","estado":"Usada","avarias":"Fecho solto"}]'::jsonb);
 o:=public.service_command('criar',null,null,req,w);
 if public.service_command('criar',null,null,req,w)<>o then raise exception 'Idempotência de criação'; end if;
 select id into i from private.service_items where order_id=o and ordinal=1;select id into j from private.service_items where order_id=o and ordinal=2;
 begin perform pg_temp.cmd('receber',o,'{"confirmado":true}'); raise exception 'Aceitou sem foto' using errcode='23514'; exception when raise_exception then null; end;
 begin perform pg_temp.cmd('foto',o,jsonb_build_object('item',i,'fase','recebimento','foto',img,'miniatura','AAAA')); raise exception 'Aceitou miniatura inválida' using errcode='23514'; exception when raise_exception then null; end;
 if exists(select from private.evidence where operation_id=o) then raise exception 'Upload parcial persistiu'; end if;
 perform pg_temp.cmd('foto',o,jsonb_build_object('item',i,'fase','recebimento','foto',img,'miniatura',img));
 perform pg_temp.cmd('foto',o,jsonb_build_object('item',j,'fase','recebimento','foto',img,'miniatura',img));
 select e.id into eid from private.evidence e where operation_id=o limit 1;
 ticket:=public.service_image_ticket(eid);
 if public.service_image(eid,(ticket->>'exp')::bigint,ticket->>'sig')->>'body' is null or public.service_image(eid,1,ticket->>'sig') is not null then raise exception 'URL assinada inválida'; end if;
 begin update private.evidence set object_key='teste' where id=eid; raise exception 'Aceitou substituição' using errcode='23514'; exception when raise_exception then null; end;
 perform pg_temp.login_os('ourives');
 begin perform public.service_read(o); raise exception 'Leitura indevida' using errcode='23514'; exception when insufficient_privilege then null; end;
 if public.service_image(eid,(ticket->>'exp')::bigint,ticket->>'sig') is not null then raise exception 'Reuso de assinatura em outra sessão';end if;
 perform pg_temp.login_os('vendedor');perform pg_temp.cmd('receber',o,'{"confirmado":true}');
 begin perform public.service_command('anotar',o,1,gen_random_uuid(),'{"nota":"Antiga"}');raise exception 'Aceitou versão antiga' using errcode='23514';exception when serialization_failure then null;end;
 perform pg_temp.cmd('avancar',o,'{"situacao":"Aguardando avaliação","nota":"Triagem"}');perform pg_temp.cmd('avancar',o,'{"situacao":"Aguardando orçamento","nota":"Avaliação"}');
 perform pg_temp.cmd('avancar',o,'{"situacao":"Aguardando aprovação","nota":"Cotado","orcamento":80}');perform pg_temp.cmd('avancar',o,'{"situacao":"Orçamento aprovado","nota":"Aceite do titular"}');
 perform pg_temp.cmd('transferir',o,jsonb_build_object('responsavel',smith,'local',loc,'situacao','Enviada ao ourives','nota','Pedido de solda'));
 begin perform pg_temp.cmd('aceitar',o);raise exception 'Autoaceite indevido' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.login_os('ourives');perform pg_temp.cmd('aceitar',o);perform pg_temp.cmd('avancar',o,'{"situacao":"Em manutenção","nota":"Bancada"}');
 perform pg_temp.cmd('anotar',o,'{"nota":"Fecho substituído e solda executada"}');
 if (select custodian_id from private.stock where id=i)<>smith then raise exception 'Custódia divergente';end if;
 if (public.service_goldsmith_pieces('Pessoa Fictícia','Em manutenção',1)->>'total')::int <> 2 then raise exception 'Listagem da bancada perdeu peça';end if;
 perform pg_temp.cmd('transferir',o,jsonb_build_object('responsavel',operator_id,'local',loc,'situacao','Retornou à joalheria','nota','Solda conferida'));
 perform pg_temp.login_os('vendedor');perform pg_temp.cmd('aceitar',o);
 if (public.service_goldsmith_pieces('Pessoa Fictícia','',1)->>'total')::int <> 0 then raise exception 'Bancada reteve peça já devolvida';end if;
 perform pg_temp.cmd('avancar',o,'{"situacao":"Conferência de qualidade","nota":"Peso e acabamento"}');perform pg_temp.cmd('avancar',o,'{"situacao":"Disponível para retirada","nota":"Inspeção concluída"}');
 final:=jsonb_build_object('finais',jsonb_build_object(i::text,'{"estado":"Restaurada","peso":"3.2"}'::jsonb,j::text,'{"estado":"Conferida"}'::jsonb),
 'recebedor','Pessoa Autorizada','identificacao','DOC-B','aceite',true,'pago',true,'assinatura','[[10,5,1],[25,40,0],[42,8,0]]'::jsonb);
 begin perform pg_temp.cmd('retirar',o,final); raise exception 'Sem fotos finais' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.cmd('foto',o,jsonb_build_object('item',i,'fase','devolucao','foto',img,'miniatura',img));perform pg_temp.cmd('foto',o,jsonb_build_object('item',j,'fase','devolucao','foto',img,'miniatura',img));
 begin perform pg_temp.cmd('retirar',o,final||'{"identificacao":"OUTRA"}');raise exception 'Terceiro indevido' using errcode='23514';exception when raise_exception then null;end;
 begin perform pg_temp.cmd('retirar',o,final-'assinatura');raise exception 'Sem aceite' using errcode='23514';exception when raise_exception then null;end;
 begin perform pg_temp.cmd('retirar',o,final||'{"pago":false}');raise exception 'Pagamento ausente' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.cmd('retirar',o,final);
 if (select count(*) from private.service_receipts where order_id=o)<>2 or (select state from private.stock where id=i)<>'Entregue ao recebedor' then raise exception 'Comprovantes ou custódia incompletos';end if;
 if exists(select from private.next_service_purge()) then raise exception 'Expurgo prematuro';end if;
 perform pg_temp.login_os('admin');perform pg_temp.cmd('contestar',o,'{"nota":"Cliente questionou o fecho"}');
 if (select completed_at from private.operations where id=o) is not null then raise exception 'Conclusão não suspensa';end if;
 perform pg_temp.cmd('resolver',o,'{"nota":"Conferência com cliente finalizada"}');
 update private.operations set opened_at=now()-interval '7 months', completed_at=now()-interval '5 months 1 day' where id=o;
 perform pg_temp.cmd('bloquear',o,'{"tipo":"investigacao","nota":"Investigação aberta"}');
 if exists(select from private.next_service_purge()) then raise exception 'Ignorou investigação';end if;
 select id into hold_id from private.retention_holds where operation_id=o and released_at is null;
 perform pg_temp.cmd('liberar',o,jsonb_build_object('bloqueio',hold_id,'nota','Investigação encerrada'));
 select * into strict rec from private.next_service_purge();perform private.stage_service_purge(rec.eid,null);
 perform pg_temp.cmd('contestar',o,'{"nota":"Nova reclamação durante expurgo"}');
 if private.lock_service_delete(rec.eid) is not null then raise exception 'Ignorou contestação entre reserva e exclusão';end if;
 perform pg_temp.cmd('resolver',o,'{"nota":"Reclamação resolvida"}');
 update private.operations set completed_at=now()-interval '5 months 1 day' where id=o;
 for v in 1..8 loop
  select * into strict rec from private.next_service_purge();perform private.stage_service_purge(rec.eid,null);perform private.confirm_service_purge(rec.eid);
 end loop;
 if exists(select from private.service_files f join private.evidence e using(id) where e.operation_id=o and (f.payload is not null or e.purged_at is null)) or
 (select count(*) from public.audit_events where event='os.evidencia_expurgada' and entity=o::text)<>8 then raise exception 'Expurgo ou recibos incompletos'; end if;
 if (select count(*) from private.service_receipts where order_id=o)<>2 then raise exception 'Histórico eliminado';end if;
end $$;
do $$
declare o uuid; i uuid; loc uuid; img text:='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AD//Z'; d jsonb;
begin
 perform pg_temp.login_os('vendedor');select id into loc from private.locations where kind<>'Externo' limit 1;
 o:=public.service_command('criar',null,null,gen_random_uuid(),jsonb_build_object('cliente','Titular','identificacao','T','telefone','11999999999','servico','Ajuste','previsao',current_date,'local',loc,'orcamento',20,'sinal',0,'itens','[{"descricao":"Anel","material":"Ouro","peso":"2","estado":"Usado","avarias":"Risco"}]'::jsonb));
 select id into i from private.service_items where order_id=o;
 perform pg_temp.cmd('foto',o,jsonb_build_object('item',i,'fase','recebimento','foto',img,'miniatura',img));perform pg_temp.cmd('receber',o,'{"confirmado":true}');
 perform pg_temp.login_os('admin');perform pg_temp.cmd('cancelar',o,'{"nota":"Serviço recusado pelo titular"}');
 if (select completed_at is not null from private.operations where id=o) then raise exception 'Cancelamento liberou custódia';end if;
 perform pg_temp.cmd('excecao',o,jsonb_build_object('dispensas',jsonb_build_array('peso-'||i),'nota','Pesagem indisponível, autorizada separadamente.'));
 perform pg_temp.login_os('vendedor');d:=jsonb_build_object('recebedor','Titular','identificacao','T','pago',false,'aceite',true,'assinatura','[[5,5,1],[30,20,0],[80,30,0]]'::jsonb,'finais',jsonb_build_object(i::text,'{"estado":"Sem intervenção"}'::jsonb));
 begin perform pg_temp.cmd('retirar',o,d);raise exception 'Dispensa ampla indevida' using errcode='23514';exception when raise_exception then null;end;
 begin perform pg_temp.cmd('excecao',o,'{"nota":"Autoaprovação"}');raise exception 'Dispensa sem autoridade' using errcode='23514';exception when insufficient_privilege then null;end;
 perform pg_temp.login_os('admin');perform pg_temp.cmd('excecao',o,jsonb_build_object('dispensas',jsonb_build_array('peso-'||i,'foto-'||i,'pagamento'),'nota','Cancelamento sem cobrança e ocorrência registrada para foto e peso.'));
 perform pg_temp.login_os('vendedor');perform pg_temp.cmd('retirar',o,d);
 if (select snapshot->'aceite'->>'excecao' from private.service_receipts where order_id=o and kind='retirada') is null then raise exception 'Comprovante de exceção ausente';end if;
 if has_function_privilege('authenticated','private.confirm_service_purge(uuid)','execute') or has_table_privilege('authenticated','private.service_files','update') or has_function_privilege('anon','public.service_command(text,uuid,integer,uuid,jsonb)','execute') then raise exception 'Privilégios excessivos';end if;
end $$;
rollback;

set "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000003","aal":"aal2"}';
select public.service_command('criar',null,null,gen_random_uuid(),jsonb_build_object('cliente','Teste concorrente','identificacao','A','telefone','55555555','servico','Revisão','previsao',current_date,'local',(select id from private.locations where kind<>'Externo' limit 1),'orcamento',0,'sinal',0,'itens','[{"descricao":"Anel","material":"Ouro","estado":"Usado","avarias":"Sem marcas"}]'::jsonb)) as concurrent_order \gset
select format('select public.service_command(%L,%L,1,%L,%L)','contestar',:'concurrent_order',gen_random_uuid(),'{"nota":"Contestação simultânea"}') as repeat_cmd \gset
select pg_temp.race(:'repeat_cmd',:'repeat_cmd',false);
select public.service_command('resolver',:'concurrent_order',2,gen_random_uuid(),'{"nota":"Encerrada"}');
select pg_temp.race(format('select public.service_command(%L,%L,3,%L,%L)','cancelar',:'concurrent_order',gen_random_uuid(),'{"nota":"Cancelada"}'),
 format('select public.service_command(%L,%L,3,%L,%L)','cancelar',:'concurrent_order',gen_random_uuid(),'{"nota":"Cancelada"}'),true);
