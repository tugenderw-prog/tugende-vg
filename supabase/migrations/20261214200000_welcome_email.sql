-- =====================================================================
--  DUTWARE! — Phase 5 : e-mail de bienvenue apres confirmation
--
--  Quand auth.users.email_confirmed_at passe de vide a rempli, la base
--  appelle (pg_net, asynchrone) la fonction Edge welcome-email avec
--  l'identifiant du joueur. La fonction reserve l'envoi par
--  public.claim_welcome_email() : un seul e-mail de bienvenue par compte,
--  meme si l'appel est rejoue.
--
--  L'adresse de la fonction vit dans private.settings (pas dans le code de
--  la fonction de trigger), pour pouvoir changer de projet sans migration.
-- =====================================================================

-- pg_net dans le schema extensions (pas public) : voir aussi la migration
-- 20261214200500_pg_net_schema.sql, qui corrige le premier deploiement.
create extension if not exists pg_net with schema extensions;

create table if not exists private.settings (
  key   text primary key,
  value text not null
);
insert into private.settings (key, value)
values ('welcome_function_url', 'https://wunxkquqesziznphight.supabase.co/functions/v1/welcome-email')
on conflict (key) do update set value = excluded.value;

-- Une ligne = un e-mail de bienvenue deja envoye (ou en cours).
create table if not exists private.welcome_emails (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now()
);

-- --------------------------------------------- reservation de l'envoi
-- Reservee au role service_role (la fonction Edge). Renvoie l'e-mail, le
-- pseudo et la langue SEULEMENT si le compte est confirme et n'a jamais eu
-- de bienvenue ; sinon aucune ligne.
create or replace function public.claim_welcome_email(p_user uuid)
returns table (email text, username text, language text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.welcome_emails (user_id)
  select u.id from auth.users u
   where u.id = p_user and u.email_confirmed_at is not null
  on conflict (user_id) do nothing;
  if not found then
    return;
  end if;
  return query
    select u.email::text, p.username, p.language
      from auth.users u
      left join public.profiles p on p.id = u.id
     where u.id = p_user;
end;
$$;

create or replace function public.release_welcome_email(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.welcome_emails where user_id = p_user;
$$;

revoke all on function public.claim_welcome_email(uuid) from public, anon, authenticated;
revoke all on function public.release_welcome_email(uuid) from public, anon, authenticated;
grant execute on function public.claim_welcome_email(uuid) to service_role;
grant execute on function public.release_welcome_email(uuid) to service_role;

-- ------------------------------------------------- declencheur
-- Ne bloque JAMAIS la confirmation : toute erreur est avalee (le joueur
-- est confirme meme si la bienvenue ne part pas).
create or replace function private.on_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text;
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    select value into url from private.settings where key = 'welcome_function_url';
    if url is not null then
      perform net.http_post(
        url     := url,
        body    := jsonb_build_object('user_id', new.id),
        headers := '{"Content-Type": "application/json"}'::jsonb
      );
    end if;
  end if;
  return new;
exception when others then
  return new;
end;
$$;

revoke all on function private.on_email_confirmed() from public, anon, authenticated;

drop trigger if exists on_auth_email_confirmed on auth.users;
create trigger on_auth_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function private.on_email_confirmed();
