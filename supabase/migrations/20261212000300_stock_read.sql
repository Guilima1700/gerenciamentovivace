create function public.stock_read(section text, filters jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare data jsonb; rows_json jsonb; total integer; take integer:=25; skip integer:=25*least(80000000,greatest(0,coalesce((filters->>'pagina')::int,1)-1)); inv private.counts;
begin
 if not private.permitted('estoque.ler') then raise exception 'Acesso negado' using errcode='42501';end if;
 case section when 'base' then
 select jsonb_build_object('locations',(select coalesce(jsonb_agg(to_jsonb(l) order by label),'[]') from private.locations l),'products',(select coalesce(jsonb_agg(to_jsonb(g) order by name),'[]') from private.products g),'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name),'[]') from public.profiles where active)) into data;
 when 'estoque' then
 with filtered as (select s.* from private.stock s where (nullif(filters->>'busca','') is null or concat_ws(' ',s.reference,s.name,s.sku,s.details::text,s.owner_name) ilike '%'||(filters->>'busca')||'%') and (nullif(filters->>'local','') is null or s.location_id::text=filters->>'local') and (nullif(filters->>'situacao','') is null or s.state=filters->>'situacao') and (nullif(filters->>'categoria','') is null or s.details->>'categoria'=filters->>'categoria') and (nullif(filters->>'posse','') is null or (s.owner_name is null)=(filters->>'posse'='Loja')))
 select jsonb_build_object('total',count(*),'available',count(*) filter(where state='Disponível' and owner_name is null),'clients',count(*) filter(where owner_name is not null),'rows',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from(select * from filtered order by reference limit take offset skip)t)) into data from filtered;
 when 'historico' then
 select jsonb_build_object('events',(select coalesce(jsonb_agg(to_jsonb(e) order by sequence_no desc),'[]') from private.custody_events e where piece_id=(filters->>'peca')::uuid),'piece',(select to_jsonb(s) from private.stock s where id=(filters->>'peca')::uuid),'photos',(select coalesce(jsonb_agg(f.jpeg),'[]') from private.product_photos f join private.pieces p on p.product=f.product where p.id=(filters->>'peca')::uuid)) into data;
 when 'movimentacoes' then
 select jsonb_build_object('total',(select count(*) from private.custody_events),'rows',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from(select e.*,p.reference from private.custody_events e join private.pieces p on p.id=e.piece_id order by occurred_at desc,e.id limit take offset skip)t),'pending',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from private.move_requests r where status='Pendente')) into data;
 when 'inventario' then
 if not (private.permitted('inventario.contar') or private.permitted('estoque.aprovar')) then raise exception 'Acesso negado';end if;
 select * into inv from private.counts where id=nullif(filters->>'inventario','')::uuid;
 select jsonb_build_object('counts',(select coalesce(jsonb_agg(to_jsonb(c) order by c.label),'[]') from private.counts c),'lines',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from(select l.piece,p.reference,case when inv.blind and inv.status='Aberto' then null else l.expected end expected,l.observed,l.adjusted,l.counter from private.count_lines l join private.pieces p on p.id=l.piece where l.count_id=inv.id and (not inv.blind or inv.status<>'Aberto' or l.observed is not null) order by p.reference)t)) into data;
 else raise exception 'Consulta inválida';
 end case;return data;
end $$;
revoke all on function public.stock_read(text,jsonb) from public,anon;
grant execute on function public.stock_read(text,jsonb) to authenticated;

