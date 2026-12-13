create or replace function private.stock_command(op text,d jsonb,req uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result_id uuid; receipt private.stock_receipts; hash bytea:=sha256(convert_to(jsonb_build_array(op,d)::text,'UTF8')); perm text; s private.stock; proposal private.move_requests; inv private.counts; line private.count_lines; img text;
begin
 perm:=case when op in ('produto','local','entrada') then 'estoque.cadastrar' when op='mover' then 'estoque.mover' when op in ('aprovar','recusar','ajustar') then 'estoque.aprovar' when op in ('abrir','ler','encerrar') then 'inventario.contar' end;
 if perm is null or not private.permitted(perm) or not private.permitted('estoque.ler') or req is null then raise exception 'Acesso negado' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||req::text,0));
 select * into receipt from private.stock_receipts where stock_receipts.actor=auth.uid() and request=req;
 if found then if receipt.digest<>hash then raise exception 'Chave reutilizada';end if;return receipt.result;end if;
 case op
 when 'produto' then
 insert into private.products(sku,name,details) values(trim(d->>'sku'),trim(d->>'nome'),d-'fotos'-'sku'-'nome') returning id into result_id;
 if jsonb_array_length(d->'fotos')>3 then raise exception 'Máximo de três fotos';end if;
 for img in select jsonb_array_elements_text(d->'fotos') loop insert into private.product_photos(product,jpeg) values(result_id,img);end loop;
 when 'local' then
 if nullif(trim(d->>'nome'),'') is null then raise exception 'Informe o nome do local';end if;
 insert into private.locations(label,kind) values(trim(d->>'nome'),d->>'tipo') returning id into result_id;
 when 'entrada' then
 if nullif(trim(d->>'codigo'),'') is null or length(d->>'codigo')>80 or (d->>'codigo') !~ '^[A-Za-z0-9._-]+$' or nullif(trim(d->>'motivo'),'') is null then raise exception 'Código ou motivo inválido';end if;
 insert into private.pieces(reference,product,owner_name,entered) values(trim(d->>'codigo'),(d->>'produto')::uuid,nullif(trim(d->>'cliente'),''),(d->>'data')::date) returning id into result_id;
 if d->>'produto' is null then raise exception 'Selecione o produto';end if;
 insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id)
 values(result_id,1,(d->>'destino')::uuid,actor,'Disponível',d->>'motivo',actor,req);
 when 'mover' then
 if not coalesce(d->>'tipo' in ('Venda','Reserva','Transferência','Troca','Devolução','Envio para manutenção','Retorno de manutenção','Envio por motoboy','Retorno de entrega','Consignação','Demonstração externa','Perda','Avaria'),false) then raise exception 'Tipo de movimentação inválido';end if;
 if not exists(select 1 from public.profiles where id=(d->>'responsavel')::uuid and active)
 or not exists(select 1 from private.locations where id=(d->>'destino')::uuid) then raise exception 'Responsável ou destino inválido';end if;
 if d->>'tipo'='Ajuste de inventário' then raise exception 'Use uma divergência encerrada';end if;
 if d->>'tipo' in ('Envio por motoboy','Consignação','Demonstração externa','Perda','Troca') or exists(select 1 from private.locations where id=(d->>'destino')::uuid and kind='Externo') then
 if nullif(trim(d->>'ordem'),'') is null or nullif(trim(d->>'motivo'),'') is null then raise exception 'Informe ordem, destinatário e justificativa';end if;
 select * into strict s from private.stock where id=(d->>'peca')::uuid and sequence_no=(d->>'versao')::integer;
 insert into private.move_requests(author,payload) values(actor,d) returning id into result_id;
 elsif d->>'tipo'='Ajuste de inventário' then raise exception 'Use uma divergência encerrada';
 else result_id:=private.apply_move(d,actor,null,req);end if;
 when 'aprovar','recusar' then
 select * into strict proposal from private.move_requests where id=(d->>'pedido')::uuid for update;
 if proposal.author=actor or proposal.status<>'Pendente' then raise exception 'Aprovação independente obrigatória';end if;
 if op='aprovar' then perform private.apply_move(proposal.payload,proposal.author,actor,proposal.id);end if;
 update private.move_requests set status=case op when 'aprovar' then 'Aprovado' else 'Recusado' end where id=proposal.id; result_id:=proposal.id;
 when 'abrir' then
 if nullif(trim(d->>'nome'),'') is null then raise exception 'Informe o nome do inventário';end if;
 insert into private.counts(label,blind,scope,author) values(d->>'nome',coalesce((d->>'cego')::boolean,false),d,actor) returning id into result_id;
 insert into private.count_lines(count_id,piece,expected,version) select result_id,id,location_id,sequence_no from private.stock where state in ('Disponível','Reservada','Avariada') and (nullif(d->>'local','') is null or location_id=(nullif(d->>'local',''))::uuid) and (nullif(d->>'categoria','') is null or details->>'categoria'=d->>'categoria');
 when 'ler','encerrar','ajustar' then
 select * into strict inv from private.counts where id=(d->>'inventario')::uuid for update;
 result_id:=inv.id;
 if op='ajustar' then
 select * into strict line from private.count_lines where count_id=inv.id and piece=(d->>'peca')::uuid for update;
 if inv.status<>'Encerrado' or line.adjusted or line.expected is not distinct from line.observed or actor=coalesce(line.counter,inv.author) or actor=inv.author then raise exception 'Ajuste exige divergência e aprovação independente';end if;
 perform private.apply_move(jsonb_build_object('tipo','Ajuste de inventário','peca',line.piece,'destino',coalesce(line.observed,line.expected),'ausente',line.observed is null,'versao',line.version,'motivo','Inventário '||inv.id,'responsavel',actor),coalesce(line.counter,inv.author),actor,req);
 update private.count_lines set adjusted=true where count_id=inv.id and piece=line.piece;
 elsif inv.status<>'Aberto' then raise exception 'Inventário encerrado';
 elsif op='encerrar' then update private.counts set status='Encerrado' where id=inv.id;
 else
 select * into strict s from private.stock where reference=d->>'codigo';
 if d->>'local' is null then raise exception 'Informe o local observado';end if;
 insert into private.count_lines(count_id,piece,expected,observed,version,counter) values(inv.id,s.id,null,(d->>'local')::uuid,s.sequence_no,actor)
 on conflict(count_id,piece) do update set observed=excluded.observed,counter=excluded.counter where private.count_lines.observed is null;
 if not found then raise exception 'Peça já conferida';end if;
 end if;
 end case;
 insert into private.stock_receipts values(actor,req,hash,result_id);
 insert into public.audit_events(actor_id,event,entity,after_state,request_id) values(actor,'patrimonio.'||op,result_id::text,d-'fotos',req);
 return result_id;
end $$;

create function private.require_recipient() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from private.locations where id=(new.payload->>'destino')::uuid and kind='Externo') and nullif(trim(new.payload->>'destinatario'),'') is null then raise exception 'Informe o destinatário da saída externa';end if;
 return new;
end $$;
create trigger external_recipient before insert on private.move_requests for each row execute function private.require_recipient();
revoke all on function private.require_recipient() from public,anon,authenticated;
