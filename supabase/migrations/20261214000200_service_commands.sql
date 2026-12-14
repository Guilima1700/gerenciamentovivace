insert into private.locations(id,label,kind) values('3d140001-0000-4000-8000-000000000001','Retirada pelo cliente','Externo');

create function private.issue_service_receipt(o private.service_orders,k text,acceptance jsonb) returns void language sql set search_path='' as $$
 insert into private.service_receipts(order_id,kind,snapshot)
 select o.id,k,jsonb_build_object('empresa',(select name from public.company where singleton),'numero',o.number,'cliente',o.customer,
 'telefone',o.phone,'servico',o.requested,'observacoes',o.notes,'previsao',o.due,'orcamento',o.estimate,'sinal',o.deposit,
 'funcionario',(select display_name from public.profiles where id=auth.uid()),'responsavel_id',auth.uid(),'aceite',acceptance,
 'pecas',(select jsonb_agg(to_jsonb(i) order by ordinal) from private.service_items i where order_id=o.id),
 'evidencias',(select coalesce(jsonb_agg(jsonb_build_object('peca',f.item,'fase',e.phase,'sha256',e.sha256) order by e.id),'[]')
 from private.evidence e join private.service_files f on f.id=e.id where e.operation_id=o.id and f.variant='foto'))
$$;
create function private.service_photo(o private.service_orders,d jsonb) returns void language plpgsql set search_path='' as $$
declare item_id uuid:=(d->>'item')::uuid; photo_id uuid:=gen_random_uuid(); eid uuid; v text; raw bytea; mime text; phase text:=d->>'fase';
begin
 if not exists(select 1 from private.service_items where id=item_id and order_id=o.id) or
 not ((phase='recebimento' and o.status='Em cadastro' and private.permitted('os.receber')) or
 (phase='devolucao' and o.status in ('Retornou à joalheria','Conferência de qualidade','Disponível para retirada','Cancelada') and o.received_at is not null and private.permitted('os.retirar')))
 or phase is null or o.delivered_at is not null then raise exception 'Fase incompatível com o envio'; end if;
 if (select count(*) from private.service_files f join private.evidence e using(id) where f.item=item_id and e.phase=phase and f.variant='foto')>=12 then raise exception 'Limite de 12 fotos por peça e fase'; end if;
 foreach v in array array['foto','miniatura'] loop
   raw:=decode(d->>v,'base64');
   if raw is null or length(raw)<12 or length(raw)>(case when v='foto' then 4194304 else 131072 end) then raise exception 'Imagem fora dos limites'; end if;
   mime:=case when substring(raw from 1 for 3)=decode('ffd8ff','hex') and substring(raw from length(raw)-1)=decode('ffd9','hex') then 'image/jpeg'
    when substring(raw from 1 for 4)=convert_to('RIFF','UTF8') and substring(raw from 9 for 4)=convert_to('WEBP','UTF8') and substring(raw from 13 for 4) in (convert_to('VP8 ','UTF8'),convert_to('VP8L','UTF8'),convert_to('VP8X','UTF8')) then 'image/webp' end;
   if mime is null then raise exception 'Imagem JPEG ou WebP inválida'; end if;
   eid:=gen_random_uuid();
   insert into private.evidence(id,operation_id,phase,object_key,sha256,captured_by)
     values(eid,o.id,phase,'os/'||o.id||'/'||eid,encode(sha256(raw),'hex'),auth.uid());
   insert into private.service_files(id,item,photo,variant,mime,size_bytes,payload) values(eid,item_id,photo_id,v,mime,length(raw),raw);
 end loop;
end $$;

create function public.service_command(action text, oid uuid, expected integer, req uuid, d jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); o private.service_orders; old private.service_orders; receipt private.service_requests;
 fingerprint bytea; item jsonb; i private.service_items; pos integer:=0; dest uuid; assignee uuid; next_state text; k text;
 note text:=private.service_text(d,'nota',1500,false); ok boolean; acceptance jsonb; receiver text; rid text; missing boolean; h uuid;
begin
 if req is null or jsonb_typeof(d) is distinct from 'object' or not private.permitted('os.ler') then raise exception 'Acesso negado' using errcode='42501'; end if;
 k:=case when action in ('criar','receber') then 'os.receber' when action in ('retirar') then 'os.retirar'
 when action in ('bloquear','liberar','contestar','resolver','cancelar') then 'os.reter'
 when action='excecao' then 'os.excecao' when action='foto' then case when d->>'fase'='recebimento' then 'os.receber' else 'os.retirar' end
 when action in ('avancar','transferir','aceitar','recusar','anotar') then 'os.executar' end;
 if k is null or not private.permitted(k) then raise exception 'Acesso negado' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||req::text,0));
 fingerprint:=sha256(convert_to(jsonb_build_array(action,oid,expected,d)::text,'UTF8'));
 select * into receipt from private.service_requests where service_requests.actor=auth.uid() and request=req;
 if found then
   if receipt.digest<>fingerprint then raise exception 'Chave reutilizada'; end if;
   return receipt.result;
 end if;
 if action='criar' then
   if oid is not null or jsonb_typeof(d->'itens') is distinct from 'array' or jsonb_array_length(d->'itens') not between 1 and 30 then raise exception 'Informe de 1 a 30 peças'; end if;
   dest:=(d->>'local')::uuid;
   if not exists(select 1 from private.locations where id=dest and kind<>'Externo') then raise exception 'Selecione um local interno'; end if;
   insert into private.operations(kind) values('manutencao') returning id into oid;
   insert into private.service_orders(id,customer,customer_id,phone,delegate_name,delegate_id,delegate_authority,requested,notes,estimate,deposit,due,opened_by,custodian,location)
   values(oid,private.service_text(d,'cliente',120),private.service_text(d,'identificacao',80),private.service_text(d,'telefone',32),
   nullif(private.service_text(d,'terceiro',120,false),''),nullif(private.service_text(d,'id_terceiro',80,false),''),
   nullif(private.service_text(d,'autorizacao',500,false),''),private.service_text(d,'servico',1500),private.service_text(d,'observacoes',1500,false),
   (d->>'orcamento')::numeric,(d->>'sinal')::numeric,(d->>'previsao')::date,actor,actor,dest) returning * into o;
   if num_nonnulls(o.delegate_name,o.delegate_id,o.delegate_authority) not in (0,3) or o.due<current_date or o.phone !~ '^[+0-9 ()-]{7,32}$' then raise exception 'Confira telefone, previsão e autorização de terceiro'; end if;
   for item in select jsonb_array_elements(d->'itens') loop
     pos:=pos+1;
     insert into private.service_items(order_id,ordinal,description,material,initial_weight,condition,damage)
     values(oid,pos,private.service_text(item,'descricao',400),private.service_text(item,'material',120),nullif(item->>'peso','')::numeric,
       private.service_text(item,'estado',500),private.service_text(item,'avarias',500));
   end loop;
   note:='Cadastro iniciado';
 else
   select * into strict o from private.service_orders where id=oid for update;
   if not private.service_visible(o) then raise exception 'Acesso negado' using errcode='42501'; end if;
   if expected is distinct from o.version then raise exception 'A ordem mudou. Atualize a consulta.' using errcode='40001'; end if;
   old:=o;
   if action in ('receber','foto','avancar','transferir','retirar') and (actor<>o.custodian or o.transfer_to is not null) then raise exception 'Somente o custodiante atual sem transferência pendente'; end if;
   if action in ('avancar','transferir','anotar') and (o.status in ('Em cadastro','Cancelada','Em contestação','Entregue') or o.delivered_at is not null) then raise exception 'Ordem indisponível para esta operação'; end if;
   case action
   when 'foto' then
     perform private.service_photo(o,d); note:='Evidência vinculada à peça';
   when 'receber' then
     if o.status<>'Em cadastro' or (d->>'confirmado') is distinct from 'true' or exists(select from private.service_items i1 where i1.order_id=oid and not exists(
      select from private.service_files f join private.evidence e using(id) where f.item=i1.id and f.variant='foto' and e.phase='recebimento')) then raise exception 'Confirme o recebimento e fotografe cada peça'; end if;
     o.status:='Recebida'; o.received_at:=now(); note:='Recebimento físico confirmado';
     perform private.service_custody(o,o.status,note,actor);
     perform private.issue_service_receipt(o,'recebimento',jsonb_build_object('confirmado',true));
   when 'avancar' then
     next_state:=d->>'situacao';
     if not exists(select 1 from private.service_flow where source=o.status and target=next_state) or note='' then raise exception 'Transição ou registro do serviço inválido'; end if;
     if next_state='Aguardando aprovação' then o.estimate:=(d->>'orcamento')::numeric; end if;
     o.status:=next_state; perform private.service_custody(o,o.status,note,actor);
   when 'anotar' then
     if actor<>o.custodian or note='' then raise exception 'Informe o serviço realizado pelo responsável'; end if;
   when 'transferir' then
     assignee:=(d->>'responsavel')::uuid; dest:=(d->>'local')::uuid; next_state:=d->>'situacao';
     if not exists(select 1 from public.profiles where id=assignee and active and id<>actor) or not exists(select 1 from private.locations where id=dest and id<>'3d140001-0000-4000-8000-000000000001') or note='' then raise exception 'Informe destino, outro responsável e motivo'; end if;
     if next_state='Enviada ao ourives' and o.status='Orçamento aprovado' and exists(select 1 from public.profiles where id=assignee and role='ourives') then null;
     elsif next_state='Retornou à joalheria' and o.status='Em manutenção' and exists(select 1 from private.locations where id=dest and kind<>'Externo') and exists(select 1 from public.profiles where id=assignee and role<>'ourives') then null;
     elsif next_state=o.status and exists(select 1 from public.profiles a join public.profiles b on b.id=assignee where a.id=actor and (a.role='ourives')=(b.role='ourives')) and exists(select 1 from private.locations where id=dest and kind<>'Externo') then null;
     else raise exception 'Destino ou etapa de transferência inválida'; end if;
     o.transfer_to:=assignee; o.transfer_location:=dest; o.transfer_state:=next_state;
     note:=note||' · Destino: '||(select label from private.locations where id=dest)||' · '||(select display_name from public.profiles where id=assignee);
   when 'aceitar','recusar' then
     if actor is distinct from o.transfer_to and not (action='recusar' and actor=o.custodian and o.transfer_to is not null) then raise exception 'Somente o destinatário pode assumir custódia'; end if;
     if action='aceitar' then
       o.status:=o.transfer_state; o.location:=o.transfer_location; o.custodian:=actor; note:='Transferência recebida. '||note; perform private.service_custody(o,o.status,note,actor);
     elsif note='' then raise exception 'Justifique a recusa'; end if;
     o.transfer_to:=null; o.transfer_location:=null; o.transfer_state:=null;
   when 'cancelar' then
     if o.status in ('Em contestação','Entregue','Cancelada') or o.transfer_to is not null or note='' or exists(select 1 from public.profiles where id=o.custodian and role='ourives') then raise exception 'Antes de cancelar, registre o retorno e a justificativa'; end if;
     o.status:='Cancelada';
     if o.received_at is null then update private.operations set completed_at=now() where id=oid;
     else perform private.service_custody(o,o.status,note,actor); end if;
   when 'bloquear','contestar' then
     if note='' or (action='contestar' and o.status='Em contestação') then raise exception 'Informe o motivo do bloqueio'; end if;
     k:=case when action='contestar' then 'contestacao' else d->>'tipo' end;
     if k is null or k not in ('contestacao','reclamacao','investigacao','excepcional') or (action='bloquear' and k='contestacao') then raise exception 'Tipo de retenção inválido'; end if;
     insert into private.retention_holds(operation_id,reason,opened_by,justification) values(oid,k,actor,note);
     if action='contestar' then o.before_dispute:=o.status; o.status:='Em contestação'; o.transfer_to:=null; o.transfer_location:=null; o.transfer_state:=null;
       update private.operations set completed_at=null where id=oid; end if;
   when 'liberar','resolver' then
     if note='' then raise exception 'Justifique o encerramento'; end if;
     update private.retention_holds set released_at=now() where operation_id=oid and released_at is null and
       ((action='resolver' and reason='contestacao' and o.status='Em contestação') or (action='liberar' and reason<>'contestacao' and id=(d->>'bloqueio')::uuid)) returning id into strict h;
     if action='resolver' then o.status:=o.before_dispute; o.before_dispute:=null;
       if o.delivered_at is not null or (o.status='Cancelada' and o.received_at is null) then update private.operations set completed_at=now() where id=oid; end if; end if;
   when 'excecao' then
     if not private.service_admin() or actor=o.custodian or length(note)<12 or o.status not in ('Disponível para retirada','Cancelada') or o.delivered_at is not null or o.received_at is null then raise exception 'Exige autorização administrativa independente e justificada'; end if;
     o.exception_by:=actor; o.exception_note:=note;
   when 'retirar' then
     if o.status not in ('Disponível para retirada','Cancelada') or o.received_at is null or o.delivered_at is not null then raise exception 'Retirada indisponível'; end if;
     receiver:=private.service_text(d,'recebedor',120); rid:=private.service_text(d,'identificacao',80);
     if not coalesce((lower(receiver)=lower(o.customer) and lower(rid)=lower(o.customer_id)) or
       (lower(receiver)=lower(o.delegate_name) and lower(rid)=lower(o.delegate_id)),false) then raise exception 'Recebedor não autorizado'; end if;
     if jsonb_typeof(d->'assinatura') is distinct from 'array' or jsonb_array_length(d->'assinatura') not between 3 and 2500
        or (d->>'aceite') is distinct from 'true' then raise exception 'Assinatura e aceite da retirada obrigatórios'; end if;
     for item in select jsonb_array_elements(d->'assinatura') loop
       if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item)<>3 or
       not coalesce((item->>0)::int between 0 and 1000 and (item->>1)::int between 0 and 400 and (item->>2)::int in (0,1),false) then raise exception 'Traço de assinatura inválido'; end if;
     end loop;
     if (select count(distinct (pt->0,pt->1)) from jsonb_array_elements(d->'assinatura') pt)<3 then raise exception 'Assinatura incompleta'; end if;
     missing:=o.estimate>o.deposit and (d->>'pago') is distinct from 'true';
     for i in select * from private.service_items where order_id=oid loop
       item:=d->'finais'->i.id::text;
       update private.service_items set final_condition=private.service_text(item,'estado',500), final_weight=nullif(item->>'peso','')::numeric where id=i.id;
       missing:=missing or (i.initial_weight is not null and nullif(item->>'peso','') is null) or not exists(select from private.service_files f join private.evidence e using(id) where f.item=i.id and f.variant='foto' and e.phase='devolucao');
     end loop;
     if missing and (o.exception_by is null or o.exception_by=actor) then raise exception 'Faltam fotos finais, peso ou confirmação financeira'; end if;
     o.delivered_at:=now(); if o.status<>'Cancelada' then o.status:='Entregue'; end if;
     o.location:='3d140001-0000-4000-8000-000000000001'; note:='Retirada confirmada por '||receiver;
     acceptance:=jsonb_build_object('recebedor',receiver,'identificacao',rid,'pago',coalesce(d->>'pago','false')='true',
       'assinatura',d->'assinatura','declaracao','Confirmo o recebimento das peças descritas neste comprovante.',
       'autorizacao_terceiro',case when lower(rid)=lower(o.delegate_id) then o.delegate_authority end,
       'excecao',case when missing then o.exception_note end,'aprovador',case when missing then o.exception_by end);
     perform private.service_custody(o,'Entregue ao recebedor',note,actor); perform private.issue_service_receipt(o,'retirada',acceptance);
     update private.operations set completed_at=o.delivered_at where id=oid;
   else raise exception 'Ação inválida';
   end case;
   -- Uma autorização excepcional vale para a custódia e etapa aprovadas.
   if action not in ('excecao','foto','retirar') then o.exception_by:=null; o.exception_note:=null; end if;
   update private.service_orders set status=o.status,version=version+1,before_dispute=o.before_dispute,custodian=o.custodian,location=o.location,
   transfer_to=o.transfer_to,transfer_location=o.transfer_location,transfer_state=o.transfer_state,received_at=o.received_at,delivered_at=o.delivered_at,
   estimate=o.estimate,exception_by=o.exception_by,exception_note=o.exception_note where id=oid;
 end if;
 insert into private.service_events(order_id,action,status,actor,previous_custodian,custodian,previous_location,location,note)
 values(oid,action,o.status,actor,old.custodian,o.custodian,old.location,o.location,note);
 insert into public.audit_events(actor_id,event,entity,after_state,request_id) values(actor,'os.'||action,oid::text,jsonb_build_object('numero',o.number,'situacao',o.status),req);
 insert into private.service_requests values(actor,req,fingerprint,oid);
 return oid;
end $$;
revoke all on function private.issue_service_receipt(private.service_orders,text,jsonb),private.service_photo(private.service_orders,jsonb),public.service_command(text,uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.service_command(text,uuid,integer,uuid,jsonb) to authenticated;
