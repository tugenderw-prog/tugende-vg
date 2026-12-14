-- =====================================================================
--  DUTWARE! — Phase 3 : table des profils joueurs
--
--  Une ligne par compte Supabase (auth.users), creee automatiquement a
--  l'inscription. Les colonnes de progression reprennent celles que le
--  jeu tient deja en local (Progress dans dutware_game.js).
--
--  Securite :
--  - RLS : un joueur connecte ne lit et ne modifie QUE sa propre ligne.
--  - Pas d'INSERT ni de DELETE cote client : la ligne nait avec le compte
--    (trigger) et disparait avec lui (on delete cascade).
--  - id et created_at ne sont pas modifiables (droits par colonne).
--  - La cle publique (anon) n'a aucun droit.
--  - Les fonctions vivent dans le schema private, hors de l'API.
--
--  Limite assumee : la progression vient de l'appareil du joueur, qui peut
--  donc gonfler ses propres chiffres. Rien d'important (Premium, etc.) ne
--  doit JAMAIS dependre de ces colonnes.
-- =====================================================================

create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  username        text not null check (char_length(username) between 2 and 24),
  language        text not null default 'en' check (language in ('en', 'fr', 'rw')),
  xp              integer not null default 0 check (xp >= 0),
  level           integer not null default 1 check (level >= 1),
  games_played    integer not null default 0 check (games_played >= 0),
  best_score      integer not null default 0 check (best_score >= 0),
  correct_answers integer not null default 0 check (correct_answers >= 0),
  wrong_answers   integer not null default 0 check (wrong_answers >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.profiles is
  'Profil joueur DUTWARE : une ligne par compte, lisible et modifiable par son seul proprietaire.';

alter table public.profiles enable row level security;

-- ---------------------------------------------------------------- droits
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, language, xp, level, games_played, best_score,
              correct_answers, wrong_answers)
  on public.profiles to authenticated;

-- -------------------------------------------------------------- politiques
create policy "profiles: lire son profil"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: modifier son profil"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ------------------------------------------------------ updated_at a jour
create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ------------------------------------------- profil cree a l'inscription
-- security definer : le trigger s'execute pour le compte de Supabase Auth,
-- qui n'a pas de droit d'ecriture sur public.profiles. search_path vide et
-- noms entierement qualifies : aucune fonction ne peut etre detournee.
-- Le pseudo vient des metadonnees fournies par le joueur a l'inscription :
-- il est nettoye (espaces, longueur), avec un repli si invalide.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pseudo text;
  langue text;
begin
  pseudo := btrim(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', ''),
                                 '\s+', ' ', 'g'));
  if char_length(pseudo) < 2 then
    pseudo := 'Player';
  end if;
  pseudo := left(pseudo, 24);

  langue := coalesce(new.raw_user_meta_data ->> 'language', 'en');
  if langue not in ('en', 'fr', 'rw') then
    langue := 'en';
  end if;

  insert into public.profiles (id, username, language)
  values (new.id, pseudo, langue);
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.touch_updated_at() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
