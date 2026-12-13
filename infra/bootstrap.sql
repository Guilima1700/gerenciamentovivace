-- Local PostgREST roles and Supabase JWT helpers. Auth creates its own tables.
\getenv auth_password AUTH_PASSWORD
\getenv rest_password REST_PASSWORD
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator login noinherit password :'rest_password';
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login password :'auth_password';
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path=auth;
grant usage on schema auth to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$
 select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
 select (auth.jwt()->>'sub')::uuid
$$;
alter function auth.uid() owner to supabase_auth_admin;
alter function auth.jwt() owner to supabase_auth_admin;
alter default privileges in schema public grant all on tables to service_role;
revoke create on schema public from public;

