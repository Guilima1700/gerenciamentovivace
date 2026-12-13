create table private.unit_specs(piece uuid primary key references private.pieces, details jsonb not null, photos jsonb not null);
alter table private.unit_specs enable row level security;
create or replace view private.stock as select p.id,p.reference,p.product,p.owner_name,p.entered,g.name,g.sku,coalesce(g.details,'{}')||coalesce(u.details,'{}') as details,e.sequence_no,e.location_id,e.state,e.custodian_id from private.pieces p left join private.products g on g.id=p.product left join private.unit_specs u on u.piece=p.id cross join lateral(select * from private.custody_events where piece_id=p.id order by sequence_no desc limit 1)e;

alter function public.stock_command(text,jsonb,uuid) set schema private;
revoke execute on function private.stock_command(text,jsonb,uuid) from authenticated;
create function public.stock_command(op text,d jsonb,req uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid; overrides jsonb; photo text;
begin
 if op='entrada' then
 if not private.permitted('estoque.cadastrar') then raise exception 'Acesso negado' using errcode='42501';end if;
 if nullif(trim(d->>'origem'),'') is null then raise exception 'Informe a origem da peça';end if;
 select coalesce(jsonb_object_agg(key,value),'{}') into overrides from jsonb_each_text(d)
 where key in ('peso','tamanho','pedras','quilates','certificado','garantia','custo','preco','origem','material') and value<>'';
 if least(coalesce((overrides->>'peso')::numeric,0),coalesce((overrides->>'preco')::numeric,0),coalesce((overrides->>'custo')::numeric,0))<0 then raise exception 'Valores negativos são inválidos';end if;
 end if;
 if op in ('produto','entrada') then
 if jsonb_array_length(d->'fotos')>3 then raise exception 'Limite de três fotografias';end if;
 for photo in select jsonb_array_elements_text(d->'fotos') loop
 if length(photo)>333336 or left(photo,4)<>'/9j/' or photo !~ '^[a-zA-Z0-9+/]+={0,2}$' then raise exception 'Fotografia JPEG inválida';end if;
 end loop;
 end if;
 -- The original command checks permissions and the actor-scoped idempotency receipt.
 if op='produto' then
 d:=d || jsonb_strip_nulls(jsonb_build_object('peso',nullif(d->>'peso',''),'preco',nullif(d->>'preco',''),'custo',nullif(d->>'custo','')));
 if d->>'peso'='' then d:=d-'peso';end if;
 if d->>'preco'='' then d:=d-'preco';end if;
 if d->>'custo'='' then d:=d-'custo';end if;
 end if;
 rid:=private.stock_command(op,d,req);
 if op='entrada' then insert into private.unit_specs values(rid,overrides,coalesce(d->'fotos','[]')) on conflict(piece) do nothing;end if;
 return rid;
end $$;
alter function public.stock_read(text,jsonb) set schema private;
revoke execute on function private.stock_read(text,jsonb) from authenticated;
create function public.stock_read(section text,filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb;
begin
 data:=private.stock_read(section,filters);
 if section='historico' then data:=jsonb_set(data,'{photos}',coalesce(data->'photos','[]')||coalesce((select photos from private.unit_specs where piece=(filters->>'peca')::uuid),'[]'));end if;
 return data;
end $$;
revoke all on function public.stock_command(text,jsonb,uuid),public.stock_read(text,jsonb) from public,anon;
grant execute on function public.stock_command(text,jsonb,uuid),public.stock_read(text,jsonb) to authenticated;

