create function private.delivery_create(d jsonb,person uuid) returns uuid language plpgsql set search_path='' as $$
declare oid uuid; s private.stock; sale_id uuid; refs text[]; code text; amount numeric; driver uuid:=(d->>'motoboy')::uuid;
 sale_ref text:=private.service_text(d,'venda',100); phone text:=private.service_text(d,'telefone',25);
begin
 perform 1 from private.couriers where id=driver for share;
 if not private.delivery_driver(driver) or driver=person then raise exception 'Entregador sem autorização'; end if;
 if phone !~ '^[+() 0-9-]{8,25}$' or (d->>'previsao')::timestamptz <= now() then raise exception 'Confira telefone e previsão'; end if;
 select array_agg(btrim(value) order by btrim(value)) into refs from jsonb_array_elements_text(d->'pecas');
 if coalesce(cardinality(refs),0) not between 1 and 40 then raise exception 'Informe de uma a quarenta peças'; end if;
 insert into private.operations(kind) values('entrega') returning id into oid;
 insert into private.deliveries(id,requester,courier,sale,customer,phone,address,payment,due,seal,notes,revision_by)
 values(oid,person,driver,sale_ref,private.service_text(d,'cliente',120),phone,private.delivery_address(d),d->>'pagamento',
 (d->>'previsao')::timestamptz,private.service_text(d,'lacre',80,false),private.service_text(d,'observacoes',1000,false),person);
 foreach code in array refs loop
 perform 1 from private.pieces where reference=code for update;
 select * into s from private.stock where reference=code;
 if not found or s.state<>'Vendida' or s.owner_name is not null or not exists(select from private.locations where id=s.location_id and kind<>'Externo') then raise exception 'Peça não está vendida e em poder da loja: %',code; end if;
 select id into sale_id from private.custody_events where piece_id=s.id and movement='Venda' order by sequence_no desc limit 1;
 if not exists(select from private.custody_events where id=sale_id and (order_ref=sale_ref or id::text=sale_ref)) then raise exception 'Peça não pertence à venda informada'; end if;
 amount:=nullif(s.details->>'preco','')::numeric;
 if amount is null or amount<=0 then raise exception 'Peça sem preço de venda válido';end if;
 insert into private.delivery_items(delivery,piece,sale_event,price) values(oid,s.id,sale_id,amount);
 end loop;
 update private.deliveries set total=(select sum(price) from private.delivery_items where delivery=oid) where id=oid;
 perform private.delivery_log(oid,'solicitada',person,jsonb_build_object('venda',sale_ref,'destino',private.delivery_address(d),'quantidade',cardinality(refs)));
 return oid;
end $$;

create function private.delivery_finish(o private.deliveries,chosen uuid[],person uuid,receiver text,method text,proof text) returns void language plpgsql set search_path='' as $$
declare unit uuid; remaining boolean;
begin
 foreach unit in array chosen loop
 update private.delivery_items set status='Entregue',active=false where delivery=o.id and piece=unit and status='A confirmar';
 if not found then raise exception 'Peça fora da tentativa'; end if;
 perform private.delivery_move(o,unit,'Entrega ao cliente','00000000-0000-4000-9000-000000000102',null,person,'Vendida',receiver);
 end loop;
 select exists(select from private.delivery_items where delivery=o.id and active) into remaining;
 update private.deliveries set status=case when remaining then 'Entrega parcial' else 'Concluída' end,version=version+1 where id=o.id;
 if not remaining then update private.operations set completed_at=now() where id=o.id; end if;
 update private.delivery_challenges set closed=true,digest=null where delivery=o.id and not closed;
 perform private.delivery_log(o.id,'recebimento_cliente',person,jsonb_build_object('recebedor',receiver,'metodo',method,'comprovacao',proof,'pecas',chosen,'destino',o.address));
end $$;

create function public.delivery_command(action text,oid uuid,expected integer,req uuid,d jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare person uuid:=auth.uid(); perm text; r private.delivery_requests; h bytea:=sha256(convert_to(jsonb_build_array(action,oid,expected,d)::text,'UTF8'));
 o private.deliveries; policy private.delivery_policy; result uuid:=oid; driver uuid; before_row jsonb; changes jsonb; note text;
 unit uuid; chosen uuid[]; loc uuid; next_status text; chall private.delivery_challenges; raw bytea; file_id uuid; mime text;
 mobile boolean; k text; verified_email text; lat numeric; lon numeric; coord jsonb:='{}'; old_c private.couriers;
begin
 perm:=case when action in ('solicitar','endereco') then 'solicitar' when action in ('aprovar','resolver') then 'aprovar'
 when action in ('aceitar','tentativa','ocorrencia') then 'transportar' when action in ('saida','conferir') then 'expedir'
 when action in ('entregador','limite','alternativa') then 'administrar' when action in ('foto','cancelar','contestar') then 'ler' end;
 if req is null or d is null or perm is null or not private.permitted('entrega.'||perm) or not private.permitted('entrega.ler') then raise exception 'Acesso negado' using errcode='42501'; end if;
 select role='motoboy' into mobile from public.profiles where id=person;
 if mobile and action not in ('aceitar','tentativa','ocorrencia','foto','contestar') then raise exception 'Acesso negado' using errcode='42501';end if;
 if action in ('aprovar','resolver','entregador','limite','alternativa') and not exists(select from public.profiles where id=person and role in ('gerente','administrador','proprietaria')) then raise exception 'Decisão gerencial obrigatória' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(person::text||req::text,0));
 select * into r from private.delivery_requests a where a.actor=person and a.req=delivery_command.req;
 if found then if r.digest<>h then raise exception 'Chave já utilizada';end if;return r.result;end if;
 if action='limite' then select * into strict policy from private.delivery_policy for update;
 else select * into strict policy from private.delivery_policy for share;end if;
 if action='solicitar' then
 result:=private.delivery_create(d,person);
 elsif action='limite' then
 update private.delivery_policy set threshold=(d->>'limite')::numeric,version=version+1 where version=expected;
 if not found then raise exception 'Configuração alterada' using errcode='40001';end if;
 result:=req;
 insert into public.audit_events(actor_id,event,entity,before_state,after_state) values(person,'entrega.limite','empresa',to_jsonb(policy.threshold),to_jsonb((d->>'limite')::numeric));
 elsif action='entregador' then
 driver:=(d->>'motoboy')::uuid;
 if not exists(select from public.profiles where id=driver and role='motoboy') then raise exception 'Selecione uma conta de motoboy';end if;
 perform pg_advisory_xact_lock(hashtextextended(driver::text,1));
 select * into old_c from private.couriers where id=driver for update;
 if coalesce(old_c.version,0) is distinct from expected then raise exception 'Cadastro alterado' using errcode='40001';end if;
 if private.service_text(d,'telefone',25) !~ '^[+() 0-9-]{8,25}$' then raise exception 'Telefone inválido';end if;
 insert into private.couriers(id,phone,document,company,active,authorized) values(driver,d->>'telefone',private.service_text(d,'documento',80),private.service_text(d,'empresa',120),(d->>'ativo')::boolean,(d->>'autorizado')::boolean)
 on conflict(id) do update set phone=excluded.phone,document=excluded.document,company=excluded.company,active=excluded.active,authorized=excluded.authorized,version=private.couriers.version+1;
 result:=driver;
 insert into public.audit_events(actor_id,event,entity,before_state,after_state) select person,'entrega.entregador',driver::text,to_jsonb(old_c)-'document',to_jsonb(c)-'document' from private.couriers c where c.id=driver;
 else
 select * into strict o from private.deliveries where id=oid for update;
 if not private.delivery_visible(o) then raise exception 'Acesso negado' using errcode='42501';end if;
 if o.version is distinct from expected then raise exception 'Entrega alterada. Atualize a consulta.' using errcode='40001';end if;
 if action in ('aceitar','tentativa','ocorrencia') and (not mobile or o.courier<>person) then raise exception 'Somente o entregador atribuído';end if;
 perform 1 from private.couriers where id=o.courier for share;
 if action in ('aceitar','saida','aprovar','tentativa') and not private.delivery_driver(o.courier) then raise exception 'Transporte não autorizado';end if;
 note:=private.service_text(d,'nota',1000,false);
 if action in ('endereco','aprovar','cancelar','ocorrencia','alternativa','contestar','resolver','conferir') and note='' then raise exception 'Registre a justificativa ou referência de conferência';end if;
 if d ? 'latitude' or d ? 'longitude' then
 lat:=(d->>'latitude')::numeric;lon:=(d->>'longitude')::numeric;
 if not mobile or lat is null or lon is null or lat not between -90 and 90 or lon not between -180 and 180 then raise exception 'Coordenadas inválidas';end if;
 coord:=jsonb_build_object('latitude',round(lat,5),'longitude',round(lon,5));end if;
 changes:=jsonb_build_object('nota',note)||coord;
 case action
 when 'endereco' then
 if person<>o.requester or o.status not in ('Aguardando autorização','Autorizada') then raise exception 'Destino bloqueado';end if;
 changes:=changes||jsonb_build_object('anterior',o.address,'novo',private.delivery_address(d));
 update private.deliveries set address=private.delivery_address(d),revision_by=person,status='Aguardando autorização',approved_by=null,email=null where id=oid;
 when 'aprovar' then
 if o.status<>'Aguardando autorização' or person in (o.requester,o.revision_by,o.courier) then raise exception 'Aprovação independente obrigatória';end if;
 if not exists(select from private.service_files where delivery=oid) then raise exception 'Fotografe a embalagem';end if;
 verified_email:=nullif(lower(private.service_text(d,'email',254,false)),'');
 if (policy.email_enabled or verified_email is not null) and (verified_email is null or verified_email !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][[:alpha:]]{2,}$') then raise exception 'Informe o e-mail verificado na venda';end if;
 changes:=changes||jsonb_build_object('destino',o.address,'venda',o.sale,'telefone',o.phone,'limite',policy.threshold,'contato_verificado',verified_email);
 update private.deliveries set email=verified_email,confirmation_email=policy.email_enabled,approved_by=person,high_risk=(o.total>=policy.threshold or o.payment<>'Pago'),status='Autorizada' where id=oid;
 when 'aceitar' then
 if o.status<>'Autorizada' then raise exception 'Entrega não liberada';end if;
 update private.deliveries set status='Recebida pelo motoboy' where id=oid;
 changes:=changes||jsonb_build_object('lacre',o.seal,'destino',o.address,'pecas',(select jsonb_agg(piece) from private.delivery_items where delivery=oid));
 for unit in select piece from private.delivery_items where delivery=oid order by piece loop
 select location_id into loc from private.stock where id=unit;
 perform private.delivery_move(o,unit,'Aceite do motoboy',loc,person,person,'Em entrega');
 end loop;
 when 'saida' then
 if o.status<>'Recebida pelo motoboy' or person=o.courier or ((o.high_risk or o.total>=policy.threshold or o.payment<>'Pago') and person=o.requester) then raise exception 'Saída exige conferência física independente';end if;
 for unit in select piece from private.delivery_items where delivery=oid order by piece loop
 perform private.delivery_move(o,unit,'Envio por motoboy','00000000-0000-4000-9000-000000000101',o.courier,person,'Em entrega');
 end loop;
 update private.delivery_items set status='Em transporte' where delivery=oid;
 update private.deliveries set status='Em transporte',dispatched_by=person where id=oid;
 when 'foto' then
 if (mobile and (not private.permitted('entrega.transportar') or o.status not in ('Em transporte','Entrega parcial','A confirmar','Retorno solicitado'))) or
 (not mobile and (not (private.permitted('entrega.expedir') or person=o.requester) or o.status not in ('Aguardando autorização','Em transporte','Retorno solicitado','Entrega parcial'))) then raise exception 'Fotografia fora da etapa';end if;
 if (select count(*) from private.service_files where delivery=oid)>=30 then raise exception 'Limite de fotografias atingido';end if;
 raw:=decode(d->>'foto','base64');file_id:=gen_random_uuid(); mime:=case when substring(raw from 1 for 3)=decode('ffd8ff','hex') and substring(raw from length(raw)-1)=decode('ffd9','hex') then 'image/jpeg' when substring(raw from 1 for 4)=convert_to('RIFF','UTF8') and substring(raw from 9 for 4)=convert_to('WEBP','UTF8') then 'image/webp' end;
 if mime is null or length(raw)>1048576 then raise exception 'Envie JPEG ou WebP de até 1 MiB';end if;
 insert into private.evidence(id,operation_id,phase,object_key,sha256,captured_by) values(file_id,oid,'entrega','entregas/'||oid||'/'||file_id,encode(sha256(raw),'hex'),person);
 insert into private.service_files(id,delivery,photo,variant,mime,size_bytes,payload) values(file_id,oid,file_id,'foto',mime,length(raw),raw);
 changes:=changes||jsonb_build_object('foto',file_id,'fase',o.status);
 when 'tentativa' then
 if o.status not in ('Em transporte','Entrega parcial','A confirmar') then raise exception 'Entrega fora de transporte';end if;
 select array_agg(value::uuid order by value) into chosen from jsonb_array_elements_text(d->'pecas');
 if coalesce(cardinality(chosen),0)=0 or (select count(*) from private.delivery_items where delivery=oid and status in ('Em transporte','A confirmar') and piece=any(chosen))<>cardinality(chosen) then raise exception 'Selecione peças ainda em transporte';end if;
 update private.delivery_challenges set closed=true,digest=null where delivery=oid and not closed;
 update private.delivery_items set status='Em transporte' where delivery=oid and status='A confirmar';
 insert into private.delivery_challenges(delivery,pieces) values(oid,chosen);
 update private.delivery_items set status='A confirmar' where delivery=oid and piece=any(chosen);
 update private.deliveries set status='A confirmar' where id=oid;
 changes:=changes||jsonb_build_object('pecas',chosen);
 when 'alternativa' then
 if o.confirmation_email or o.status<>'A confirmar' or person in (o.requester,o.courier) then raise exception 'Confirmação administrativa indisponível';end if;
 select * into strict chall from private.delivery_challenges where delivery=oid and not closed;
 perform private.delivery_finish(o,chall.pieces,person,private.service_text(d,'recebedor',120),'Administrativa · menor segurança',note);
 when 'ocorrencia' then
 if o.status not in ('Em transporte','Entrega parcial','A confirmar','Retorno solicitado') then raise exception 'Ocorrência fora de transporte';end if;
 k:=private.service_text(d,'tipo',50);
 if k not in ('Destinatário ausente','Endereço incorreto','Recusa','Atraso','Retorno','Extravio') then raise exception 'Ocorrência inválida';end if;
 changes:=changes||jsonb_build_object('ocorrencia',k);
 if k in ('Recusa','Retorno','Endereço incorreto','Extravio','Destinatário ausente') then
 update private.delivery_challenges set closed=true,digest=null where delivery=oid and not closed;
 update private.delivery_items set status='Em transporte' where delivery=oid and status='A confirmar';
 update private.deliveries set status=case when k='Extravio' then 'Extravio em investigação' else 'Retorno solicitado' end where id=oid;
 if k='Extravio' then insert into private.retention_holds(operation_id,reason,opened_by,justification) values(oid,'investigacao',person,note);end if;
 end if;
 when 'cancelar' then
 if mobile or (person<>o.requester and not private.permitted('entrega.aprovar')) or o.status not in ('Aguardando autorização','Autorizada','Recebida pelo motoboy','Em transporte','Entrega parcial','A confirmar') then raise exception 'Cancelamento indisponível';end if;
 update private.delivery_challenges set closed=true,digest=null where delivery=oid and not closed;
 update private.deliveries set status='Retorno solicitado' where id=oid;
 when 'conferir' then
 if o.status not in ('Retorno solicitado','Extravio em investigação') or person=o.courier then raise exception 'Conferência indisponível'; end if;
 loc:=(d->>'local')::uuid;
 if not exists(select from private.locations where id=loc and kind<>'Externo') then raise exception 'Local de retorno inválido';end if;
 select array_agg(p.id order by p.id) into chosen from jsonb_array_elements_text(d->'codigos') c join private.pieces p on p.reference=btrim(c.value);
 if coalesce(cardinality(chosen),0)=0 or cardinality(chosen)<>jsonb_array_length(d->'codigos') then raise exception 'Confira os códigos físicos';end if;
 foreach unit in array chosen loop
 update private.delivery_items set status='Retornada',active=false where delivery=oid and piece=unit and active;
 if not found then raise exception 'Peça fora da conferência';end if;
 perform private.delivery_move(o,unit,'Retorno de entrega',loc,person,person,'Vendida');
 end loop;
 changes:=changes||jsonb_build_object('pecas',chosen,'local',loc);
 if not exists(select from private.delivery_items where delivery=oid and active) then
 update private.deliveries set status='Encerrada com retorno' where id=oid;
 update private.operations set completed_at=now() where id=oid;end if;
 when 'contestar' then
 if o.status='Em contestação' then raise exception 'Já existe contestação';end if;
 update private.delivery_challenges set closed=true,digest=null where delivery=oid and not closed;
 update private.deliveries set previous_status=case when status='A confirmar' then 'Em transporte' else status end,status='Em contestação' where id=oid;
 update private.delivery_items set status='Em transporte' where delivery=oid and status='A confirmar';
 insert into private.retention_holds(operation_id,reason,opened_by,justification) values(oid,'contestacao',person,note);
 when 'resolver' then
 if o.status='Em contestação' then
 update private.retention_holds set released_at=now() where operation_id=oid and reason='contestacao' and released_at is null;
 update private.deliveries set status=previous_status,previous_status=null where id=oid;
 elsif o.status in ('Encerrada com retorno','Extravio em investigação') and exists(select from private.retention_holds where operation_id=oid and reason='investigacao' and released_at is null) then
 update private.retention_holds set released_at=now() where operation_id=oid and reason='investigacao' and released_at is null;
 if o.status='Extravio em investigação' then
 for unit in select piece from private.delivery_items where delivery=oid and active order by piece loop
 perform private.delivery_move(o,unit,'Perda','00000000-0000-4000-9000-000000000101',o.courier,person,'Perdida');
 end loop;
 update private.delivery_items set active=false,status='Extraviada' where delivery=oid and active;
 update private.deliveries set status='Encerrada com extravio' where id=oid;
 update private.operations set completed_at=now() where id=oid;end if;
 else raise exception 'Nenhuma investigação para resolver';end if;
 end case;
 if action<>'alternativa' then
 update private.deliveries set version=version+1 where id=oid returning status into next_status;
 perform private.delivery_log(oid,action,person,changes||jsonb_build_object('anterior_situacao',o.status,'situacao',next_status));
 end if;
 end if;
 insert into private.delivery_requests values(person,req,h,result);return result;
end $$;
revoke all on function private.delivery_create(jsonb,uuid),private.delivery_finish(private.deliveries,uuid[],uuid,text,text,text),public.delivery_command(text,uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.delivery_command(text,uuid,integer,uuid,jsonb) to authenticated;
