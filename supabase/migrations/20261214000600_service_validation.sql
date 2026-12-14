create or replace function private.service_photo(o private.service_orders,d jsonb) returns void language plpgsql set search_path='' as $$
declare item_id uuid:=(d->>'item')::uuid; photo_id uuid:=gen_random_uuid(); eid uuid; v text; raw bytea; mime text; file_phase text:=d->>'fase';
begin
 if not exists(select 1 from private.service_items where id=item_id and order_id=o.id) or
 not ((file_phase='recebimento' and o.status='Em cadastro' and private.permitted('os.receber')) or
 (file_phase='devolucao' and o.status in ('Retornou à joalheria','Conferência de qualidade','Disponível para retirada','Cancelada') and o.received_at is not null and private.permitted('os.retirar')))
 or file_phase is null or o.delivered_at is not null then raise exception 'Fase incompatível com o envio'; end if;
 if (select count(*) from private.service_files f join private.evidence e using(id) where f.item=item_id and e.phase=file_phase and f.variant='foto')>=12 then raise exception 'Limite de 12 fotos por peça e fase'; end if;
 foreach v in array array['foto','miniatura'] loop
   raw:=decode(d->>v,'base64');
   if raw is null or length(raw)<12 or length(raw)>(case when v='foto' then 4194304 else 131072 end) then raise exception 'Imagem fora dos limites'; end if;
   mime:=case when substring(raw from 1 for 3)=decode('ffd8ff','hex') and substring(raw from length(raw)-1)=decode('ffd9','hex') then 'image/jpeg'
    when substring(raw from 1 for 4)=convert_to('RIFF','UTF8') and substring(raw from 9 for 4)=convert_to('WEBP','UTF8') and substring(raw from 13 for 4) in (convert_to('VP8 ','UTF8'),convert_to('VP8L','UTF8'),convert_to('VP8X','UTF8')) then 'image/webp' end;
   if mime is null then raise exception 'Imagem JPEG ou WebP inválida'; end if;
   eid:=gen_random_uuid();
   insert into private.evidence(id,operation_id,phase,object_key,sha256,captured_by)
     values(eid,o.id,file_phase,'os/'||o.id||'/'||eid,encode(sha256(raw),'hex'),auth.uid());
   insert into private.service_files(id,item,photo,variant,mime,size_bytes,payload) values(eid,item_id,photo_id,v,mime,length(raw),raw);
 end loop;
end $$;
alter table private.service_orders add check(isfinite(due) and estimate<>'NaN'::numeric and deposit<>'NaN'::numeric);
alter table private.service_items add check(initial_weight<>'NaN'::numeric and final_weight<>'NaN'::numeric);
create function private.service_transfer_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if new.transfer_to is not null and exists(select from (values('os.ler'),('os.executar')) as needs(code)
 where not exists(select from public.profiles p where p.id=new.transfer_to and p.active and coalesce(
 (select allowed from private.user_permissions u where u.user_id=p.id and u.code=needs.code),
 exists(select from private.role_permissions r where r.role=p.role and r.code=needs.code)))) then
 raise exception 'O destinatário precisa de acesso ativo para assumir a custódia'; end if;
 return new;
end $$;
create trigger service_transfer_access before update of transfer_to on private.service_orders for each row execute function private.service_transfer_guard();
revoke all on function private.service_transfer_guard() from public,anon,authenticated;
