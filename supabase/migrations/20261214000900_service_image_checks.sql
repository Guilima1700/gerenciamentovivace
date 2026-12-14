-- Verifica contêiner, dimensões e quadro de imagem também para chamadas diretas à Data API.
create function private.service_image_dimensions(b bytea, mime text) returns integer[] language plpgsql immutable set search_path='' as $$
declare n integer:=octet_length(b); p integer; len integer; marker integer; tag text; w integer; h integer; i integer;
begin
 if mime='image/jpeg' then
   p:=2;
   while p+4<n and get_byte(b,p)=255 loop
     p:=p+1; marker:=get_byte(b,p);
     if marker=255 then continue; end if;
     len:=256*get_byte(b,p+1)+get_byte(b,p+2);
     if len<2 or p+len>=n then return null; end if;
     if marker in (192,193,194) and len>=8 then
       h:=get_byte(b,p+4)*256+get_byte(b,p+5); w:=get_byte(b,p+6)*256+get_byte(b,p+7);
     elsif marker=218 then
       if w>0 and h>0 and p+len+3<n then return array[w,h]; end if;
       return null;
     end if;
     p:=p+1+len;
   end loop;
 elsif mime='image/webp' and n>=20 then
   if get_byte(b,4)+get_byte(b,5)*256+get_byte(b,6)*65536+get_byte(b,7)::bigint*16777216<>n-8 then return null;end if;
   p:=12;
   while p+8<=n loop
     tag:=encode(substring(b from p+1 for 4),'hex');
     if get_byte(b,p+7)<>0 then return null;end if;
     len:=get_byte(b,p+4)+get_byte(b,p+5)*256+get_byte(b,p+6)*65536;p:=p+8;
     if p+len>n or tag in ('414e494d','414e4d46') then return null;end if;
     if tag='56503820' and len>10 and substring(b from p+4 for 3)=decode('9d012a','hex') then
       w:=get_byte(b,p+6)+(get_byte(b,p+7)&63)*256;h:=get_byte(b,p+8)+(get_byte(b,p+9)&63)*256;
     elsif tag='5650384c' and len>5 and get_byte(b,p)=47 then
       w:=1+get_byte(b,p+1)+(get_byte(b,p+2)&63)*256;
       h:=1+(get_byte(b,p+2)>>6)+get_byte(b,p+3)*4+(get_byte(b,p+4)&15)*1024;
     end if;
     p:=p+len+mod(len,2);
   end loop;
   if p=n and w>0 and h>0 then return array[w,h];end if;
 end if;
 return null;
end $$;
create function private.validate_service_image() returns trigger language plpgsql set search_path='' as $$
declare dim integer[]:=private.service_image_dimensions(new.payload,new.mime); bound integer:=case when new.variant='miniatura' then 320 else 4096 end;
begin
 if dim is null or greatest(dim[1],dim[2])>bound or new.size_bytes is distinct from length(new.payload) then raise exception 'Quadro ou resolução da imagem inválidos';end if;
 return new;
end $$;
create trigger service_image_validation before insert on private.service_files for each row execute function private.validate_service_image();
revoke all on function private.validate_service_image(),private.service_image_dimensions(bytea,text) from public,anon,authenticated;
