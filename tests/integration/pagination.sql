begin;
set local "request.jwt.claims"='{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000003","aal":"aal2"}';
insert into private.products(sku,name,details) select 'PAGE-'||i,'Modelo de página','{}' from generate_series(1,27)i;
do $$ declare data jsonb; begin
 data:=public.stock_read('base','{"paginacao_v2":true,"incluir_modelos":true,"modelo":"PAGE-","lista":2}');
 if data->>'modelsTotal' <> '27' or jsonb_array_length(data->'products')<>2 then raise exception 'Página de catálogo incorreta'; end if;
 data:=public.stock_read('base','{"paginacao_v2":true}');
 if jsonb_array_length(data->'products')<>0 then raise exception 'Catálogo solicitado fora da entrada'; end if;
end $$;
do $$ declare inv uuid; data jsonb; begin
 inv:=public.stock_command('abrir','{"nome":"Validação cega de página","cego":true}',gen_random_uuid());
 data:=public.stock_read('inventario',jsonb_build_object('paginacao_v2',true,'inventario',inv));
 if (data->>'total')::integer<>0 or jsonb_array_length(data->'lines')<>0 then
   raise exception 'Total esperado exposto na conferência cega'; end if;
end $$;
rollback;
