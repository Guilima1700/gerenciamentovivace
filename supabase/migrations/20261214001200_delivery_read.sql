-- A senha transitória só existe na transação do remetente e na caixa do cliente.
create function private.delivery_next_email() returns table(destination text,token text,number bigint,labels text[]) language plpgsql security definer set search_path='' as $$
declare o private.deliveries; c private.delivery_challenges; secret text;
begin
 if not (select email_enabled from private.delivery_policy) then return; end if;
 select x.* into o from private.deliveries x where x.status='A confirmar' and x.confirmation_email and x.email is not null and exists
 (select from private.delivery_challenges t where t.delivery=x.id and not t.closed and t.issued_at is null)
 order by x.number limit 1 for update of x skip locked;
 if not found then return;end if;
 select * into strict c from private.delivery_challenges where delivery=o.id and not closed and issued_at is null for update;
 secret:=encode(extensions.gen_random_bytes(32),'hex');
 update private.delivery_challenges set digest=sha256(convert_to(secret,'UTF8')),issued_at=now(),expires=now()+interval '30 minutes' where id=c.id;
 return query select o.email,secret,o.number,array(select p.reference from private.pieces p where p.id=any(c.pieces) order by p.reference);
end $$;
create function public.delivery_customer(token text,receiver text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare h bytea; oid uuid; o private.deliveries; c private.delivery_challenges; who text;
begin
 if token is null or token !~ '^[a-f0-9]{64}$' then return null;end if;
 h:=sha256(convert_to(token,'UTF8'));
 select delivery into oid from private.delivery_challenges where digest=h and not closed and expires>clock_timestamp();
 if not found then return null;end if;
 select * into strict o from private.deliveries where id=oid for update;
 select * into c from private.delivery_challenges where digest=h and not closed and expires>clock_timestamp() for update;
 if not found or o.status<>'A confirmar' then return null;end if;
 if receiver is null then return jsonb_build_object('numero',o.number,'pecas',array(select reference from private.pieces where id=any(c.pieces) order by reference));end if;
 who:=btrim(receiver);
 if length(who) not between 2 and 120 then raise exception 'Identifique quem recebeu';end if;
 perform private.delivery_finish(o,c.pieces,null,who,'Link independente de uso único','Confirmação do destinatário pelo e-mail verificado');
 return jsonb_build_object('confirmada',true,'numero',o.number);
end $$;
revoke all on function private.delivery_next_email(),public.delivery_customer(text,text) from public,anon,authenticated;
grant execute on function public.delivery_customer(text,text) to anon;

create function public.delivery_read(oid uuid default null, seller uuid default null, driver uuid default null, page_no integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare o private.deliveries; mobile boolean; result jsonb; skip integer:=25*(least(100000,greatest(1,page_no))-1);
begin
 if not private.permitted('entrega.ler') then raise exception 'Acesso negado' using errcode='42501';end if;
 select role='motoboy' into mobile from public.profiles where id=auth.uid();
 if oid is null then
 with filtered as materialized(select x.*,op.completed_at from private.deliveries x join private.operations op using(id)
 where private.delivery_visible(x) and (seller is null or x.requester=seller) and (driver is null or x.courier=driver))
 select jsonb_build_object('total',count(*),'pendentes',count(*) filter(where status='Aguardando autorização'),
 'andamento',count(*) filter(where completed_at is null and status<>'Aguardando autorização'),
 'concluidas',count(*) filter(where completed_at is not null),'atrasadas',count(*) filter(where due<now() and completed_at is null),
 'lista',(select coalesce(jsonb_agg(to_jsonb(t) order by number desc),'[]') from (select id,number,customer,status,due,(due<now() and completed_at is null) as late from filtered order by number desc limit 25 offset skip)t)) into result from filtered;
 if not mobile then
 result:=result||jsonb_build_object('transporte',(select jsonb_build_object('quantidade',count(*),'valor',coalesce(sum(i.price),0))
 from private.delivery_items i join private.deliveries x on x.id=i.delivery where x.dispatched_by is not null and i.active and (seller is null or x.requester=seller) and (driver is null or x.courier=driver)),
 'equipe',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',display_name) order by display_name),'[]') from public.profiles where role<>'motoboy' and (active or exists(select from private.deliveries where requester=profiles.id))),
 'motoboys',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nome',p.display_name,'liberado',private.delivery_driver(p.id)) order by p.display_name),'[]') from public.profiles p where role='motoboy'),
 'ocorrencias',(select coalesce(jsonb_agg(to_jsonb(t) order by id desc),'[]') from (select e.id,e.delivery,x.number,e.at,e.details->>'ocorrencia' as tipo,e.details->>'nota' as nota from private.delivery_events e join private.deliveries x on x.id=e.delivery where e.kind='ocorrencia' and (seller is null or x.requester=seller) and (driver is null or x.courier=driver) order by e.id desc limit 25)t));
 if private.permitted('entrega.administrar') then result:=result||jsonb_build_object('politica',(select to_jsonb(p) from private.delivery_policy p),
 'cadastros',(select coalesce(jsonb_agg(to_jsonb(c)),'[]') from private.couriers c));end if;
 end if;
 return result;
 end if;
 select * into o from private.deliveries where id=oid;
 if not found or not private.delivery_visible(o) then raise exception 'Acesso negado' using errcode='42501';end if;
 result:=jsonb_build_object('id',o.id,'number',o.number,'customer',o.customer,'phone',o.phone,'address',o.address,'due',o.due,'status',o.status,
 'seal',o.seal,'version',o.version,'courier',o.courier,'motoboy',(select display_name from public.profiles where id=o.courier),
 'pecas',(select jsonb_agg(jsonb_build_object('id',i.piece,'codigo',p.reference,'situacao',i.status) order by p.reference) from private.delivery_items i join private.pieces p on p.id=i.piece where i.delivery=oid),
 'eventos',(select coalesce(jsonb_agg(to_jsonb(t) order by id desc),'[]') from
 (select e.id,e.kind,e.at,coalesce(p.display_name,'Destinatário') as nome,
 case when mobile then case when e.kind in ('aceitar','recebimento_cliente','tentativa','ocorrencia','saida','conferir') then e.details-'comprovacao'-'nota' else '{}' end else e.details end as dados
 from private.delivery_events e left join public.profiles p on p.id=e.actor where e.delivery=oid order by e.id desc limit 25 offset skip)t),
 'eventos_total',(select count(*) from private.delivery_events where delivery=oid),
 'fotos',(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'expurgo',e.purged_at,'instante',e.captured_at) order by e.captured_at),'[]') from private.evidence e where e.operation_id=oid));
 if not mobile then result:=result||jsonb_build_object('total',o.total,'pagamento',o.payment,'venda',o.sale,'solicitante',o.requester,'vendedor',(select display_name from public.profiles where id=o.requester),
 'observacoes',o.notes,'risco',o.high_risk,'aprovador',o.approved_by,'canal',case when o.approved_by is null then (select email_enabled from private.delivery_policy) else o.confirmation_email end,
 'investigacao',exists(select from private.retention_holds where operation_id=o.id and reason='investigacao' and released_at is null),
 'locais',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',label) order by label),'[]') from private.locations where kind<>'Externo'));end if;
 return result;
end $$;
revoke all on function public.delivery_read(uuid,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.delivery_read(uuid,uuid,uuid,integer) to authenticated;
