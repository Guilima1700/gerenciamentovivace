-- Only executed in the disposable database created by concurrency.mjs.
create extension dblink;
insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');
insert into public.profiles(id,display_name,role) values
  ('00000000-0000-4000-8000-000000000001','Admin de teste','administrador'),
  ('00000000-0000-4000-8000-000000000002','Funcionário de teste','vendedor');
insert into auth.sessions(id,user_id) values
  ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001');

do $$
declare connection_name text;
begin
  foreach connection_name in array array['first_writer','second_writer'] loop
    perform dblink_connect(connection_name,format('dbname=%s',current_database()));
    perform dblink_exec(connection_name,
      $claims$set "request.jwt.claims" = '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000003","aal":"aal2"}'$claims$);
    perform dblink_exec(connection_name,'set role authenticated');
  end loop;
end $$;

-- Observe the actual blocking PID before releasing the first transaction.
create function pg_temp.race(first_sql text, second_sql text, expect_conflict boolean)
returns void language plpgsql as $$
declare
  first_pid integer;
  second_pid integer;
  deadline timestamptz := clock_timestamp() + interval '10 seconds';
  conflicted boolean := false;
begin
  select pid into first_pid from dblink('first_writer','select pg_backend_pid()') as t(pid integer);
  select pid into second_pid from dblink('second_writer','select pg_backend_pid()') as t(pid integer);
  perform dblink_exec('first_writer','begin');
  perform * from dblink('first_writer',first_sql) as t(result text);
  perform dblink_send_query('second_writer',second_sql);
  while not (first_pid=any(pg_blocking_pids(second_pid))) loop
    if clock_timestamp()>deadline then raise exception 'A segunda conexão não aguardou o bloqueio esperado'; end if;
    perform pg_sleep(0.01);
  end loop;
  perform dblink_exec('first_writer','commit');
  begin
    perform * from dblink_get_result('second_writer') as t(result text);
  exception when serialization_failure then
    conflicted := true;
  when raise_exception then
    if sqlerrm <> 'Peça alterada. Atualize a consulta.' then raise; end if;
    conflicted := true;
  end;
  perform * from dblink_get_result('second_writer') as t(result text);
  if conflicted is distinct from expect_conflict then raise exception 'Resultado inesperado de concorrência'; end if;
end $$;

do $$
declare
  first_write text;
  second_write text;
  employee uuid := '00000000-0000-4000-8000-000000000002';
begin
  first_write := format('select public.save_company(%L,%L,1,%L)','Primeira','America/Sao_Paulo',gen_random_uuid());
  second_write := format('select public.save_company(%L,%L,1,%L)','Concorrente','America/Sao_Paulo',gen_random_uuid());
  perform pg_temp.race(first_write,second_write,true);
  first_write := format('select public.save_company(%L,%L,2,%L)','Repetida','America/Sao_Paulo',gen_random_uuid());
  perform pg_temp.race(first_write,first_write,false);
  if not exists(select 1 from public.company where name='Repetida' and version=3)
    or (select count(*) from public.audit_events where event='empresa.atualizada')<>2 then
    raise exception 'Versão, estado ou auditoria da empresa divergente';
  end if;

  first_write := format('select public.set_staff_access(%L,%L,true,null,%L)',employee,'auditoria.ler',gen_random_uuid());
  second_write := format('select public.set_staff_access(%L,%L,false,null,%L)',employee,'auditoria.ler',gen_random_uuid());
  perform pg_temp.race(first_write,second_write,true);
  first_write := format('select public.set_staff_access(%L,%L,false,true,%L)',employee,'auditoria.ler',gen_random_uuid());
  perform pg_temp.race(first_write,first_write,false);
  if not exists(select 1 from private.user_permissions where user_id=employee and code='auditoria.ler' and not allowed)
    or (select count(*) from public.audit_events where event='permissao.confirmada')<>2
    or (select count(*) from public.audit_events where event='permissao.alterada')<>2 then
    raise exception 'Permissão ou auditoria da equipe divergente';
  end if;
end $$;
