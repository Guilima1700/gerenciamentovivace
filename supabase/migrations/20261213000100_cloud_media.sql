-- Mantém o JPEG transacional até a confirmação de leitura no armazenamento privado.
create table private.catalog_media (
  id uuid primary key default gen_random_uuid(),
  product uuid references private.products,
  piece uuid references private.pieces,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  archived_at timestamptz not null default now(),
  check (num_nonnulls(product,piece)=1)
);
alter table private.catalog_media enable row level security;
revoke all on private.catalog_media from public,anon,authenticated;
create index catalog_media_product on private.catalog_media(product,sha256) where product is not null;
create index catalog_media_piece on private.catalog_media(piece,sha256) where piece is not null;
create index product_photos_product on private.product_photos(product);
create index unit_photos_pending on private.unit_specs(piece) where jsonb_array_length(photos)>0;
create index custody_recent on private.custody_events(occurred_at desc,id);
create index move_requests_pending on private.move_requests(id) where status='Pendente';
create index evidence_operation on private.evidence(operation_id) where purged_at is null;
create index holds_open on private.retention_holds(operation_id) where released_at is null;

create function public.catalog_hashes(p_piece uuid) returns setof text
language sql stable security definer set search_path='' as $$
 select m.sha256 from private.pieces p join private.catalog_media m on (m.piece=p.id or m.product=p.product)
 where p.id=p_piece and private.permitted('estoque.ler') order by m.archived_at,m.id
$$;
-- Uma consulta consistente evita lacunas durante o arquivamento concorrente.
alter function public.stock_read(text,jsonb) rename to stock_read_before_media;
alter function public.stock_read_before_media(text,jsonb) set schema private;
revoke all on function private.stock_read_before_media(text,jsonb) from public,anon,authenticated;
create function public.stock_read(section text, filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 result := private.stock_read_before_media(section,filters);
 if section='historico' then
   result := jsonb_set(result,'{photos}',(result->'photos') ||
    (select coalesce(jsonb_agg('r2:' || h),'[]') from public.catalog_hashes((filters->>'peca')::uuid) h));
 end if;
 return result;
end $$;
revoke all on function public.stock_read(text,jsonb),public.catalog_hashes(uuid) from public,anon,authenticated;
grant execute on function public.stock_read(text,jsonb),public.catalog_hashes(uuid) to authenticated;

create function private.next_catalog_photo() returns table(kind text, source uuid, jpeg text)
language plpgsql security definer set search_path='' as $$
begin
 return query select 'produto'::text,p.id,p.jpeg from private.product_photos p order by p.id limit 1 for update skip locked;
 if found then return; end if;
 return query select 'unidade'::text,u.piece,u.photos->>0 from private.unit_specs u
 where jsonb_array_length(u.photos)>0 order by u.piece limit 1 for update skip locked;
end $$;
create function private.confirm_catalog_photo(kind text,source uuid,digest text) returns void
language plpgsql security definer set search_path='' as $$
declare img text; product_id uuid; piece_id uuid;
begin
 if kind='produto' then
   select product,jpeg into strict product_id,img from private.product_photos where id=source for update;
 elsif kind='unidade' then
   select piece,photos->>0 into strict piece_id,img from private.unit_specs where piece=source for update;
 else raise exception 'Origem inválida'; end if;
 if img is null or encode(sha256(decode(img,'base64')),'hex') is distinct from digest then
   raise exception 'Conteúdo divergente'; end if;
 insert into private.catalog_media(product,piece,sha256) values(product_id,piece_id,digest);
 if kind='produto' then delete from private.product_photos where id=source;
 else update private.unit_specs set photos=photos-0 where piece=source; end if;
end $$;
revoke all on function private.next_catalog_photo(),private.confirm_catalog_photo(text,uuid,text) from public,anon,authenticated;
