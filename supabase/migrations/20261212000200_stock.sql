insert into private.permissions values ('estoque.ler'),('estoque.cadastrar'),('estoque.mover'),('inventario.contar'),('estoque.aprovar');
insert into private.role_permissions select r,c from unnest(enum_range(null::public.staff_role)) r cross join (select code c from private.permissions where code like 'estoque.%' or code='inventario.contar') p
where r in ('administrador','proprietaria','gerente') or (r='estoquista' and c<>'estoque.aprovar') or (r='vendedor' and c in ('estoque.ler','estoque.mover'));

create table private.products(id uuid primary key default gen_random_uuid(),sku text unique not null check(length(trim(sku)) between 1 and 80),name text not null check(length(trim(name)) between 1 and 160),details jsonb not null,
check(coalesce((details->>'custo')::numeric,0)>=0 and coalesce((details->>'preco')::numeric,0)>=0 and coalesce((details->>'peso')::numeric,0)>=0));
create table private.product_photos(id uuid primary key default gen_random_uuid(),product uuid not null references private.products, jpeg text not null check(length(jpeg)<=350000 and jpeg like '/9j/%'));
alter table private.locations add column kind text not null default 'Outra';
alter table private.pieces add column product uuid references private.products, add column owner_name text, add column entered date not null default current_date;
alter table private.custody_events add column movement text not null default 'Entrada',add column origin uuid references private.locations,add column approved_by uuid references public.profiles, add column order_ref text;
create view private.stock as select p.id,p.reference,p.product,p.owner_name,p.entered,g.name,g.sku,g.details,e.sequence_no,e.location_id,e.state,e.custodian_id from private.pieces p left join private.products g on g.id=p.product cross join lateral(select * from private.custody_events where piece_id=p.id order by sequence_no desc limit 1)e;
create table private.move_requests(id uuid primary key default gen_random_uuid(),author uuid not null references public.profiles,payload jsonb not null,status text not null default 'Pendente');
create table private.counts(id uuid primary key default gen_random_uuid(),label text not null,blind boolean not null,scope jsonb not null,status text not null default 'Aberto',author uuid not null references public.profiles);
create table private.count_lines(count_id uuid references private.counts,piece uuid references private.pieces,expected uuid references private.locations,observed uuid references private.locations,version integer not null,counter uuid references public.profiles,adjusted boolean not null default false,primary key(count_id,piece));
create table private.stock_receipts(actor uuid,request uuid,digest bytea not null,result uuid not null,primary key(actor,request));
alter table private.products enable row level security;
alter table private.product_photos enable row level security;
alter table private.move_requests enable row level security;
alter table private.counts enable row level security;
alter table private.count_lines enable row level security;
alter table private.stock_receipts enable row level security;

create function private.apply_move(d jsonb, actor uuid, approval uuid, req uuid) returns uuid language plpgsql set search_path='' as $$
declare s private.stock; k text:=d->>'tipo'; next_state text; dest uuid:=(d->>'destino')::uuid; responsible uuid:=(d->>'responsavel')::uuid; eid uuid;
begin
 perform 1 from private.pieces where id=(d->>'peca')::uuid for update;
 select * into strict s from private.stock where id=(d->>'peca')::uuid;
 if s.sequence_no is distinct from (d->>'versao')::int then raise exception 'Peça alterada. Atualize a consulta.';end if;
 if nullif(trim(d->>'motivo'),'') is null or not exists(select 1 from public.profiles where id=responsible and active) then raise exception 'Informe motivo e responsável ativo';end if;
 next_state:=case
 when k='Venda' and s.state in ('Disponível','Reservada') and s.owner_name is null then 'Vendida'
 when k='Reserva' and s.state='Disponível' and s.owner_name is null then 'Reservada'
 when k='Transferência' and s.state in ('Disponível','Reservada','Avariada') and dest<>s.location_id then s.state
 when k in ('Troca','Devolução') and s.state in ('Vendida','Reservada','Consignada','Em demonstração') then 'Disponível'
 when k='Envio para manutenção' and s.state in ('Disponível','Avariada') then 'Em manutenção'
 when k='Retorno de manutenção' and s.state='Em manutenção' then 'Disponível'
 when k='Envio por motoboy' and s.state in ('Disponível','Reservada') then 'Em entrega'
 when k='Retorno de entrega' and s.state='Em entrega' then 'Disponível'
 when k='Consignação' and s.state='Disponível' and s.owner_name is null then 'Consignada'
 when k='Demonstração externa' and s.state='Disponível' and s.owner_name is null then 'Em demonstração'
 when k='Perda' and s.state not in ('Vendida','Perdida','Ausente') then 'Perdida'
 when k='Avaria' and s.state in ('Disponível','Reservada') then 'Avariada'
 when k='Ajuste de inventário' and approval is not null then case when d->>'ausente'='true' then 'Ausente' when s.state in ('Ausente','Perdida') then 'Disponível' else s.state end end;
 if next_state is null then raise exception 'Movimentação incompatível com a situação ou propriedade da peça';end if;
 insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id,movement,origin,approved_by,order_ref)
 values(s.id,s.sequence_no+1,dest,responsible,next_state,d->>'motivo',actor,req,k,s.location_id,approval,d->>'ordem') returning id into eid;
 return eid;
end $$;
create function public.stock_command(op text,d jsonb,req uuid) returns uuid language plpgsql security definer set search_path='' as $$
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
 if d->>'tipo' in ('Envio por motoboy','Consignação','Demonstração externa','Perda','Troca') then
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
revoke all on function private.apply_move(jsonb,uuid,uuid,uuid),public.stock_command(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.stock_command(text,jsonb,uuid) to authenticated;

