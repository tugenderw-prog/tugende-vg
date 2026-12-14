-- =====================================================================
--  DUTWARE! — securite par defaut du schema public
--
--  Par defaut, Supabase donne a « anon » (la cle publique) et a
--  « authenticated » TOUS les droits sur chaque futur objet du schema
--  public. Une table creee sans RLS etait donc lisible et modifiable par
--  n'importe qui possedant la cle publique.
--
--  1. On retire ces droits automatiques : chaque table devra recevoir
--     des GRANT explicites, en meme temps que ses politiques RLS.
--  2. Filet de securite : toute nouvelle table du schema public a RLS
--     active d'office (sans politique = aucune ligne visible).
--
--  Ne touche aucune donnee. Ne retire rien a service_role.
-- =====================================================================

-- 1. Plus de droits automatiques pour anon / authenticated
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, public;

-- 2. RLS active automatiquement sur toute nouvelle table de public
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.rls_auto_enable()
returns event_trigger
language plpgsql
set search_path = pg_catalog
as $$
declare
  obj record;
begin
  for obj in
    select * from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type = 'table'
      and schema_name = 'public'
  loop
    execute format('alter table %s enable row level security', obj.object_identity);
  end loop;
end;
$$;

revoke all on function private.rls_auto_enable() from public, anon, authenticated;

drop event trigger if exists rls_auto_enable;
create event trigger rls_auto_enable
  on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.rls_auto_enable();
