begin;
do $$
declare model uuid; photo uuid; item record; jpg text:='/9j/AA=='; digest text:=encode(sha256(decode(jpg,'base64')),'hex');
begin
 insert into private.products(sku,name,details) values('ARCHIVE-TEST','Foto','{}') returning id into model;
 insert into private.product_photos(product,jpeg) values(model,jpg) returning id into photo;
 begin
   perform private.confirm_catalog_photo('produto',photo,repeat('0',64));
   raise exception 'Aceitou hash divergente' using errcode='23514';
 exception when raise_exception then
   if sqlerrm <> 'Conteúdo divergente' then raise; end if;
 end;
 perform private.confirm_catalog_photo('produto',photo,digest);
 if exists(select from private.product_photos where id=photo) or not exists(select from private.catalog_media where product=model and sha256=digest) then
   raise exception 'Arquivamento incompleto'; end if;
 if has_function_privilege('authenticated','private.confirm_catalog_photo(text,uuid,text)','execute') or
   has_function_privilege('anon','public.catalog_hashes(uuid)','execute') then raise exception 'Permissão indevida'; end if;
end $$;
rollback;
