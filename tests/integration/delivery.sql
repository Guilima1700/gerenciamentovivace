-- Fixtures exclusivas do banco descartável criado pelo executor.
begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000099');
insert into public.profiles(id,display_name,role) values ('00000000-0000-4000-8000-000000000099','Outro motoboy','motoboy');
insert into auth.sessions(id,user_id) values ('00000000-0000-4000-8000-000000000098','00000000-0000-4000-8000-000000000099');
insert into private.couriers values ('00000000-0000-4000-8000-000000000099','1199998888','SIM-99','Teste',true,true,1);
insert into auth.sessions(id,user_id) values
 ('00000000-0000-4000-8000-000000000095','00000000-0000-4000-8000-000000000022'),
 ('00000000-0000-4000-8000-000000000096','00000000-0000-4000-8000-000000000002');
create function pg_temp.delivery_login(who int) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-4000-8000-'||lpad(who::text,12,'0'),'session_id',
 '00000000-0000-4000-8000-'||lpad((case who when 1 then 3 when 2 then 96 when 21 then 23 when 99 then 98 else 95 end)::text,12,'0'),'aal','aal2')::text,true);
$$;
create function pg_temp.del_cmd(a text,o uuid,d jsonb default '{}') returns uuid language sql as $$
 select public.delivery_command(a,o,(select version from private.deliveries where id=o),gen_random_uuid(),d)
$$;
do $$
declare boss uuid:='00000000-0000-4000-8000-000000000001'; driver uuid:='00000000-0000-4000-8000-000000000022';
 loc uuid; product uuid; unit uuid; first_unit uuid; second_unit uuid; order_id uuid; email_link record; old_token text;
 q jsonb; x jsonb; key uuid:=gen_random_uuid(); v int; code text; photo text:='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AD//Z';
begin
 perform pg_temp.delivery_login(1);
 select id into strict loc from private.locations where label='Vitrine A';
 product:=public.stock_command('produto','{"sku":"ENT-TEST","nome":"Anel de teste","preco":"1750"}',gen_random_uuid());
 foreach code in array array['ENT1','ENT2','ENT3'] loop
 unit:=public.stock_command('entrada',jsonb_build_object('produto',product,'codigo',code,'destino',loc,'origem','Fornecedor','motivo','Teste','data',current_date),gen_random_uuid());
 perform public.stock_command('mover',jsonb_build_object('tipo','Venda','peca',unit,'versao',1,'destino',loc,'responsavel',boss,'motivo','Venda','ordem','V-1'),gen_random_uuid());
 if code='ENT1' then first_unit:=unit;elsif code='ENT2' then second_unit:=unit;end if;
 end loop;
 q:=jsonb_build_object('motoboy',driver,'cliente','Cliente Fictício','telefone','11998765000','venda','V-1','previsao',now()+interval '2 days','pagamento','Pago','lacre','L123',
 'logradouro','Rua da Loja','numero','45','bairro','Centro','cidade','São Paulo','uf','SP','cep','01001-000','pecas',jsonb_build_array('ENT1','ENT2'));
 begin perform pg_temp.del_cmd('solicitar',null,q);raise exception 'Aceitou motoboy não autorizado' using errcode='23514';exception when raise_exception then null;end;
 perform public.delivery_command('entregador',null,0,gen_random_uuid(),jsonb_build_object('motoboy',driver,'telefone','1188888888','documento','SIM-22','empresa','Teste','ativo',true,'autorizado',true));
 begin perform pg_temp.del_cmd('solicitar',null,q||'{"venda":"OUTRA"}');raise exception 'Venda indevida' using errcode='23514';exception when raise_exception then null;end;
 -- O solicitante é gerente, para testar separação mesmo com permissão de aprovar.
 perform pg_temp.delivery_login(21);
 order_id:=public.delivery_command('solicitar',null,null,key,q);
 if public.delivery_command('solicitar',null,null,key,q)<>order_id then raise exception 'Duplicidade';end if;
 begin perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Eu conferi"}');raise exception 'Autoaprovação' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.del_cmd('foto',order_id,jsonb_build_object('foto',photo));
 perform pg_temp.del_cmd('endereco',order_id,q||'{"nota":"Conferência da primeira via"}');
 perform pg_temp.delivery_login(1);update private.delivery_policy set email_enabled=true;
 update auth.users set email='funcionario@example.invalid' where id=boss;
 begin perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Envio para conta interna","email":"funcionario@example.invalid"}');raise exception 'Aceitou canal de funcionário' using errcode='23514';exception when raise_exception then null;end;
 update private.couriers set phone='11998765000' where id=driver;
 begin perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Telefone do próprio entregador","email":"cliente@example.invalid"}');raise exception 'Aceitou telefone do motoboy' using errcode='23514';exception when raise_exception then null;end;
 update private.couriers set phone='1188888888' where id=driver;
 perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Endereço e e-mail conferidos na venda original","email":"cliente@example.invalid"}');
 perform pg_temp.delivery_login(21);perform pg_temp.del_cmd('endereco',order_id,q||'{"numero":"46","nota":"Correção verificada"}');
 if (select approved_by is not null from private.deliveries where id=order_id) then raise exception 'Alteração conservou aprovação';end if;
 perform pg_temp.delivery_login(22);
 begin perform pg_temp.del_cmd('aceitar',order_id);raise exception 'Aceitou endereço sem aprovação' using errcode='23514';exception when insufficient_privilege then null;end;
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Conferência independente do novo número","email":"cliente@example.invalid"}');
 perform pg_temp.delivery_login(99);
 if (public.delivery_queue('todas',null,null,1)->>'total')::int<>0 then raise exception 'Outro entregador viu a fila';end if;
 begin perform public.delivery_read(order_id);raise exception 'Outro entregador leu a entrega' using errcode='23514';exception when insufficient_privilege then null;end;
 perform pg_temp.delivery_login(1);
 update private.couriers set authorized=false where id=driver;
 perform pg_temp.delivery_login(22);
 begin perform pg_temp.del_cmd('aceitar',order_id);raise exception 'Autorização revogada ignorada' using errcode='23514';exception when insufficient_privilege then null;end;
 perform pg_temp.delivery_login(1);
 update private.couriers set authorized=true where id=driver;
 perform pg_temp.delivery_login(22);x:=public.delivery_read(order_id);
 insert into private.user_permissions values(driver,'estoque.ler',true);
 if private.permitted('estoque.ler') then raise exception 'Exposição de estoque ao perfil motoboy';end if;
 if x ?| array['total','venda','pagamento','equipe','cadastros'] or x::text like '%cliente@example.invalid%' then raise exception 'Dados internos expostos ao motoboy';end if;
 perform pg_temp.del_cmd('aceitar',order_id);
 perform pg_temp.delivery_login(21);
 begin perform pg_temp.del_cmd('endereco',order_id,q||'{"nota":"Redirecionar"}');raise exception 'Redirecionamento após aceite' using errcode='23514';exception when raise_exception then null;end;
 begin perform pg_temp.del_cmd('saida',order_id);raise exception 'Solicitante liberou alto risco' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('saida',order_id);
 if (public.delivery_transit(null,null,1)->>'total')::int<>2 then raise exception 'Transporte sem as duas peças';end if;
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('tentativa',order_id,jsonb_build_object('pecas',jsonb_build_array(first_unit)));
 begin perform public.delivery_transit(null,null,1);raise exception 'Entregador consultou valores' using errcode='23514';exception when insufficient_privilege then null;end;
 select * into strict email_link from private.delivery_next_email();
 if email_link.destination<>'cliente@example.invalid' or public.delivery_customer(repeat('0',64),'Falso') is not null then raise exception 'Confirmação indevida';end if;
 old_token:=email_link.token;
 update private.delivery_challenges set expires=now()-interval '1 minute' where delivery=order_id;
 if public.delivery_customer(old_token,'Cliente') is not null then raise exception 'Aceitou link expirado';end if;
 perform pg_temp.del_cmd('tentativa',order_id,jsonb_build_object('pecas',jsonb_build_array(first_unit)));
 select * into strict email_link from private.delivery_next_email();
 if public.delivery_customer(old_token,'Cliente') is not null then raise exception 'Aceitou link substituído';end if;
 perform pg_temp.delivery_login(1);
 begin perform pg_temp.del_cmd('alternativa',order_id,'{"recebedor":"Outro","nota":"Ignorar e-mail"}');raise exception 'Ignorou canal independente' using errcode='23514';exception when raise_exception then null;end;
 if public.delivery_customer(email_link.token,null)->'pecas' <> '["ENT1"]' then raise exception 'Resumo incorreto';end if;
 if public.delivery_customer(email_link.token,'Cliente de teste')->>'confirmada' is distinct from 'true' then raise exception 'Não confirmou';end if;
 if public.delivery_customer(email_link.token,'Cliente') is not null then raise exception 'Reutilizou link';end if;
 if (select status from private.deliveries where id=order_id)<>'Entrega parcial' then raise exception 'Parcial incorreta';end if;
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('ocorrencia',order_id,'{"tipo":"Atraso","nota":"Trânsito","latitude":-23.5,"longitude":-46.6}');
 perform pg_temp.delivery_login(21);perform pg_temp.del_cmd('cancelar',order_id,'{"nota":"Cliente desistiu da peça restante"}');
 if not exists(select from private.stock where id=second_unit and state='Em entrega') then raise exception 'Cancelamento devolveu mercadoria automaticamente';end if;
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('conferir',order_id,jsonb_build_object('local',loc,'codigos',jsonb_build_array('ENT2'),'nota','Conferida no balcão'));
 if not exists(select from private.stock where id=second_unit and state='Vendida' and location_id=loc) then raise exception 'Retorno sem conferência vinculada';end if;
 update private.operations set opened_at=now()-interval '7 months',completed_at=now()-interval '6 months' where id=order_id;
 if not exists(select from private.purge_candidates c join private.evidence e using(id) where e.operation_id=order_id) then raise exception 'Foto vencida fora da fila';end if;
 perform pg_temp.del_cmd('contestar',order_id,'{"nota":"Investigação de entrega"}');
 if not exists(select from private.retention_holds where operation_id=order_id and released_at is null) then raise exception 'Contestação sem retenção';end if;
 if exists(select from private.purge_candidates c join private.evidence e using(id) where e.operation_id=order_id) then raise exception 'Contestação permitiu expurgo';end if;
 perform pg_temp.del_cmd('resolver',order_id,'{"nota":"Concluída"}');
 if exists(select from private.purge_candidates c join private.evidence e using(id) where e.operation_id=order_id) then raise exception 'Conclusão definitiva não reiniciou prazo';end if;

 update private.delivery_policy set email_enabled=false;
 perform pg_temp.delivery_login(21);order_id:=pg_temp.del_cmd('solicitar',null,q||'{"pecas":["ENT3"]}');
 perform pg_temp.del_cmd('foto',order_id,jsonb_build_object('foto',photo));
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Contato verificado"}');
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('aceitar',order_id);
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('saida',order_id);
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('tentativa',order_id,jsonb_build_object('pecas',jsonb_build_array(unit)));
 perform pg_temp.delivery_login(21);
 begin perform pg_temp.del_cmd('alternativa',order_id,'{"recebedor":"X","nota":"Eu confirmo"}');raise exception 'Solicitante confirmou' using errcode='23514';exception when raise_exception then null;end;
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('alternativa',order_id,'{"recebedor":"Cliente de teste","nota":"Retorno telefônico para número verificado"}');
 if not exists(select from private.delivery_events where delivery=order_id and details->>'metodo'='Administrativa · menor segurança') then raise exception 'Faltou comprovante administrativo';end if;
 if (public.delivery_queue('concluidas',null,null,1)->>'total')::int<>1 then raise exception 'Fila de concluídas incluiu retorno parcial';end if;
 -- Uma peça fisicamente devolvida pode sair de novo pela mesma venda; simula investigação e perda confirmada.
 perform pg_temp.delivery_login(21);order_id:=pg_temp.del_cmd('solicitar',null,q||'{"pecas":["ENT2"]}');
 perform pg_temp.del_cmd('foto',order_id,jsonb_build_object('foto',photo));
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('aprovar',order_id,'{"nota":"Venda e endereço conferidos"}');
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('aceitar',order_id);
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('saida',order_id);
 perform pg_temp.delivery_login(22);perform pg_temp.del_cmd('ocorrencia',order_id,'{"tipo":"Extravio","nota":"Peça ausente na conferência"}');
 if not exists(select from private.retention_holds where operation_id=order_id and released_at is null) then raise exception 'Extravio sem investigação';end if;
 perform pg_temp.delivery_login(1);perform pg_temp.del_cmd('resolver',order_id,'{"nota":"Perda confirmada após apuração"}');
 if not exists(select from private.stock where id=second_unit and state='Perdida') then raise exception 'Perda sem evento patrimonial';end if;
 if has_function_privilege('authenticated','private.delivery_next_email()','execute') or has_table_privilege('authenticated','private.delivery_challenges','SELECT')
 or has_function_privilege('anon','public.delivery_read(uuid,uuid,uuid,integer)','execute') then raise exception 'Privilégios excessivos';end if;
end $$;
commit;
select id,version from private.deliveries where status='Concluída' limit 1 \gset run_
select format('select public.delivery_command(%L,%L,%s,%L,%L)','contestar',:'run_id',:run_version,gen_random_uuid(),'{"nota":"Revisão solicitada"}') as command \gset
select pg_temp.race(:'command',:'command',false);
select version from private.deliveries where id=:'run_id' \gset run_
select pg_temp.race(format('select public.delivery_command(%L,%L,%s,%L,%L)','resolver',:'run_id',:run_version,gen_random_uuid(),'{"nota":"Revisão concluída"}'),
 format('select public.delivery_command(%L,%L,%s,%L,%L)','resolver',:'run_id',:run_version,gen_random_uuid(),'{"nota":"Outra decisão"}'),true);
