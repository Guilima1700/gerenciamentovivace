do $$ begin
 if (select count(*) from public.company) <> 1 or
    not (select relrowsecurity from pg_class where oid='public.profiles'::regclass) or
    has_table_privilege('authenticated','private.custody_events','INSERT') or
    has_function_privilege('anon','public.stock_command(text,jsonb,uuid)','EXECUTE') or
    exists(select 1 from private.custody_events group by piece_id having min(sequence_no)<>1 or max(sequence_no)<>count(*)) or
    exists(select 1 from public.profiles p left join auth.users u on p.id=u.id where u.id is null)
 then raise exception 'Integridade ou permissões divergentes após restauração'; end if;
end $$;
