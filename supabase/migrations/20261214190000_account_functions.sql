-- =====================================================================
--  DUTWARE! — Phase 4 : fonctions de compte appelees par le jeu
--
--  public.sync_my_progress(...)  envoie la progression de l'appareil ;
--      chaque compteur garde la plus grande valeur (serveur ou appareil),
--      rien ne recule. Le niveau est recalcule cote serveur. Agit
--      UNIQUEMENT sur la ligne du joueur connecte (auth.uid()).
--  public.delete_my_account()    supprime le compte du joueur connecte
--      (et son profil, par cascade). Aucun parametre : impossible de
--      viser le compte de quelqu'un d'autre.
--
--  Rappel (voir 20261214180000_profiles.sql) : la progression vient de
--  l'appareil du joueur et peut etre gonflee par lui. Elle ne doit JAMAIS
--  decider de quelque chose d'important (Premium, paiements).
-- =====================================================================

-- ----------------------------------------------------- synchronisation
-- security invoker : s'execute avec les droits du joueur, donc soumise aux
-- regles RLS et aux droits par colonne de profiles.
create or replace function public.sync_my_progress(
  p_xp              integer,
  p_games_played    integer,
  p_best_score      integer,
  p_correct_answers integer,
  p_wrong_answers   integer
)
returns public.profiles
language sql
security invoker
set search_path = ''
as $$
  update public.profiles
     set xp              = greatest(xp,              coalesce(p_xp, 0)),
         games_played    = greatest(games_played,    coalesce(p_games_played, 0)),
         best_score      = greatest(best_score,      coalesce(p_best_score, 0)),
         correct_answers = greatest(correct_answers, coalesce(p_correct_answers, 0)),
         wrong_answers   = greatest(wrong_answers,   coalesce(p_wrong_answers, 0)),
         -- meme formule que niveauPour() dans le jeu (XP_PALIER = 120)
         level = 1 + floor(sqrt(greatest(xp, coalesce(p_xp, 0)) / 120.0))::integer
   where id = (select auth.uid())
  returning *;
$$;

revoke all on function public.sync_my_progress(integer, integer, integer, integer, integer)
  from public, anon;
grant execute on function public.sync_my_progress(integer, integer, integer, integer, integer)
  to authenticated;

-- ------------------------------------------------- suppression du compte
-- Le travail est fait par une fonction privee (hors API, security definer :
-- un joueur n'a evidemment aucun droit sur auth.users). La fonction publique
-- n'est qu'une porte, sans privilege, qui ne transmet aucun identifiant :
-- la fonction privee ne connait que auth.uid().
create or replace function private.delete_current_user()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;   -- profiles suit (on delete cascade)
end;
$$;

revoke all on function private.delete_current_user() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.delete_current_user() to authenticated;

create or replace function public.delete_my_account()
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.delete_current_user();
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
