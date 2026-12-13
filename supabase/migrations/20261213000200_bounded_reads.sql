-- A versão anterior do aplicativo pode continuar chamando a assinatura sem paginacao_v2.
alter function private.stock_read(text,jsonb) rename to stock_read_legacy;
create function private.stock_read(section text, filters jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  result jsonb;
  n integer := 25;
  pag bigint;
  aux bigint;
  pid uuid;
  inv private.counts;
  term text := left(coalesce(filters->>'modelo',''),160);
begin
  if not private.permitted('estoque.ler') then raise exception 'Acesso negado' using errcode='42501'; end if;
  if not (filters @> '{"paginacao_v2":true}') or section='estoque' then
    return private.stock_read_legacy(section,filters);
  end if;
  pag := n * (greatest(1,least(1000000,coalesce((filters->>'pagina')::integer,1)))::bigint - 1);
  aux := n * (greatest(1,least(1000000,coalesce((filters->>'lista')::integer,1)))::bigint - 1);
  case section
  when 'base' then
    with modelos as (select id,sku,name from private.products where filters->>'incluir_modelos'='true'
       and (term='' or sku ilike '%'||term||'%' or name ilike '%'||term||'%'))
    select jsonb_build_object(
      'locations',(select coalesce(jsonb_agg(to_jsonb(l) order by label,id),'[]') from private.locations l),
      'staff',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name,id),'[]') from public.profiles where active),
      'modelsTotal',(select count(*) from modelos),
      'products',(select coalesce(jsonb_agg(to_jsonb(t) order by name,id),'[]') from (select * from modelos order by name,id limit n offset aux)t)
    ) into result;
  when 'historico' then
    pid := (filters->>'peca')::uuid;
    select jsonb_build_object(
      'total',(select count(*) from private.custody_events where piece_id=pid),
      'events',(select coalesce(jsonb_agg(to_jsonb(t) order by sequence_no desc),'[]') from (select * from private.custody_events where piece_id=pid order by sequence_no desc limit n offset pag)t),
      'piece',(select to_jsonb(s) from private.stock s where id=pid),
      'photos',(select coalesce(jsonb_agg(f.jpeg order by f.id),'[]') from private.product_photos f join private.pieces p on p.product=f.product where p.id=pid)
    ) into result;
  when 'movimentacoes' then
    select jsonb_build_object(
      'total',(select count(*) from private.custody_events),
      'rows',(select coalesce(jsonb_agg(to_jsonb(t) order by occurred_at desc,id),'[]') from (select e.*,p.reference from private.custody_events e join private.pieces p on p.id=e.piece_id order by occurred_at desc,e.id limit n offset pag)t),
      'pendingTotal',(select count(*) from private.move_requests where status='Pendente'),
      'pending',(select coalesce(jsonb_agg(to_jsonb(t) order by id),'[]') from (select * from private.move_requests where status='Pendente' order by id limit n offset aux)t)
    ) into result;
  when 'inventario' then
    if not (private.permitted('inventario.contar') or private.permitted('estoque.aprovar')) then raise exception 'Acesso negado' using errcode='42501'; end if;
    select * into inv from private.counts where id=nullif(filters->>'inventario','')::uuid;
    with visible as (
      select l.piece,p.reference,case when inv.blind and inv.status='Aberto' then null else l.expected end expected,
        l.observed,l.adjusted,l.counter
      from private.count_lines l join private.pieces p on p.id=l.piece
      where l.count_id=inv.id and (not inv.blind or inv.status<>'Aberto' or l.observed is not null)
    )
    select jsonb_build_object(
      'selected',to_jsonb(inv),'countTotal',(select count(*) from private.counts),
      'counts',(select coalesce(jsonb_agg(to_jsonb(t) order by label,id),'[]') from(select * from private.counts order by label,id limit n offset aux)t),
      'total',(select count(*) from visible),
      'lines',(select coalesce(jsonb_agg(to_jsonb(t) order by reference),'[]') from(select * from visible order by reference limit n offset pag)t)
    ) into result;
  else raise exception 'Consulta inválida';
  end case;
  return result;
end $$;
revoke all on function private.stock_read(text,jsonb) from public,anon,authenticated;
