-- Correctif : pg_net avait ete installe dans le schema public (alerte du
-- Security Advisor « Extension in Public »). L'extension n'est pas
-- deplacable : on la reinstalle dans le schema extensions. Elle ne contient
-- aucune donnee a garder (file d'attente de requetes HTTP vide). Ses
-- fonctions restent dans le schema net (net.http_post), donc le trigger
-- on_auth_email_confirmed n'a pas a changer.
drop extension if exists pg_net;
create extension if not exists pg_net with schema extensions;
