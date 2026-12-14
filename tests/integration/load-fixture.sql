insert into private.pieces(reference,product)
 select 'LOAD-'||i,(select id from private.products limit 1) from generate_series(1,2500) i;
do $$ declare i integer; begin
 for i in 1..4 loop
   insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id)
   select p.id,i,(select id from private.locations where kind<>'Externo' limit 1),a.id,'Disponível','Carga fictícia',a.id,gen_random_uuid()
   from private.pieces p cross join lateral(select id from public.profiles where role='administrador' limit 1) a where reference like 'LOAD-%';
 end loop;
end $$;
analyze;
