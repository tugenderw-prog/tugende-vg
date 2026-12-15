# DUTWARE — Roadmap de lancement

> Règle : une case ne se coche qu'après **vérification**, pas à l'écriture du
> code. Ne jamais modifier rétroactivement l'historique des phases.

---

## PHASE 0 — Sécurisation et Git
**STATUS: DONE**

- [x] Audit architecture
- [x] Vérification des secrets
- [x] Création `.gitignore`
- [x] Création `.env.example`
- [x] Création `requirements.txt`
- [x] Initialisation Git
- [x] Premier commit
- [x] Configuration Cloudflare préparée
- [x] Tests CSP

---

## PHASE 1 — GitHub
**STATUS: IN PROGRESS**

- [x] Créer repository GitHub privé
- [x] Connecter origin
- [ ] Push main
- [ ] Vérifier que `.env` n'est pas présent
- [ ] Vérifier que `dist/` n'est pas présent
- [ ] Vérifier qu'aucun secret n'est présent

> **Bloquant actuel :** aucun identifiant GitHub sur la machine (trousseau
> vide, aucune clé SSH). Le push exige une authentification que seul
> l'utilisateur peut fournir — Personal Access Token ou `gh auth login`.
>
> Les trois dernières cases portent sur le contenu **réellement envoyé** : les
> contrôles équivalents ont déjà été passés en local avec succès, mais ils ne
> seront cochés ici qu'une fois vérifiés sur le dépôt distant.

---

## PHASE 2 — Cloudflare Pages
**STATUS: TODO**

- [ ] Connecter GitHub
- [ ] Configurer le build
- [ ] Configurer Python/Pillow
- [ ] Configurer `dist/web`
- [ ] Déployer une première version
- [ ] Tester DUTWARE sur téléphone
- [ ] Tester DUTWARE sur ordinateur
- [ ] Tester PWA
- [ ] Tester service worker
- [ ] Tester cache
- [ ] Vérifier CSP

---

## PHASE 3 — Supabase
**STATUS: DONE**

- [x] Créer projet Supabase (`wunxkquqesziznphight`, eu-west-1)
- [x] Configurer Authentication — mot de passe ≥ 8 (vérifié : 7 caractères refusés), confirmation email active, liens email valables 1 h
- [x] Configurer URLs — Site URL `https://dutware.dutware.workers.dev` ; redirections `https://dutware.dutware.workers.dev/**` et `http://localhost:8000/**` (à retirer avant le lancement)
- [x] Créer table `profiles` — `supabase/migrations/20261214180000_profiles.sql`, ligne créée à l'inscription
- [x] Configurer RLS — chacun ne lit / modifie que son profil ; 15 tests d'attaque passés (14/12/2026)
- [x] Connecter DUTWARE à Supabase — `frontend/js/supabase_client.js` + CSP `connect-src` ; aucun appel automatique avant la Phase 4

---

## PHASE 4 — Comptes
**STATUS: DONE** (14/12/2026) — ouverture au public bloquée par la Phase 5 (envoi d'e-mails)

- [x] Créer un compte — Supabase Auth, mêmes écrans qu'avant ; la progression invité suit le joueur
- [x] Connexion — par e-mail ; les profils locaux existants se connectent toujours par pseudo
- [x] Déconnexion — locale et côté serveur (vérifié : l'ancienne session est refusée)
- [x] Session persistante — jetons renouvelés sans bruit (vérifié avec un jeton expiré)
- [x] Profil utilisateur — `profiles` ; progression synchronisée, le maximum gagne (`sync_my_progress`)
- [x] Vérification email — confirmation obligatoire ; le lien ramène dans le jeu, connecté
- [x] Mot de passe oublié — lien par e-mail (remplace la suppression du profil, pour les comptes en ligne)
- [x] Réinitialisation du mot de passe — formulaire « Nouveau mot de passe » au retour du lien
- [x] Suppression du compte — `delete_my_account()`, efface le compte et le profil du serveur
- [x] Notice légale, CONFIDENTIALITE.md et CONDITIONS.md mises à jour (kinyarwanda à faire relire)
- [x] Vrai e-mail de confirmation testé par le propriétaire (14/12/2026) : compte confirmé, profil créé
- [ ] Vrai e-mail de réinitialisation : aucune demande enregistrée côté serveur pour l'instant

---

## PHASE 5 — Emails
**STATUS: IN PROGRESS**

- [x] Service choisi : Resend (15/12/2026). Expéditeur de test onboarding@resend.dev en attendant un domaine
- [ ] Domaine d'expédition — pas encore acheté : voir docs/DOMAIN_CHECKLIST.md
- [x] Email de bienvenue — fonction Edge `welcome-email` (déployée), déclenchée par la base à la confirmation ; un seul envoi par compte
- [ ] Secrets de la fonction (RESEND_API_KEY, EMAIL_FROM, SITE_URL) — à poser par le propriétaire
- [x] Liens à code (token_hash) : vérifiés après un geste du joueur, les antivirus de messagerie ne les consomment plus
- [x] Après réinitialisation : les autres sessions sont déconnectées
- [x] Turnstile (anti-robot) prêt côté jeu — s'active dès qu'une clé est mise dans config/public.json
- [x] Modèles : lien magique, invitation, changement d'e-mail, code de sécurité ; mode sombre
- [x] Email de vérification — modèle prêt : supabase/templates/confirmation.html
- [x] Email de récupération — modèle prêt : supabase/templates/recovery.html
- [x] Email « mot de passe modifié » (alerte de sécurité) — supabase/templates/password_changed.html
- [x] Design des emails — tools/build_emails.py ; anglais ou français seulement (décision du propriétaire 15/12/2026 ; joueur rw → anglais), sans image distante
- [x] SMTP Resend configuré par le propriétaire ; 7 modèles + sujets installés et vérifiés dans Supabase ; alerte « mot de passe modifié » activée (15/12/2026)
- [ ] Tester réception (Gmail, Outlook, téléphone) et la délivrabilité (SPF, DKIM, DMARC)

---

## PHASE 6 — Backend Python
**STATUS: TODO**

- [ ] Transformer le serveur actuel en backend applicatif si nécessaire
- [ ] Configuration production
- [ ] Variables d'environnement
- [ ] CORS
- [ ] API
- [ ] Sécurité
- [ ] Déploiement

---

## PHASE 7 — Flutterwave
**STATUS: TODO**

- [ ] Créer/configurer compte marchand
- [ ] Configurer environnement test
- [ ] Créer système d'offres
- [ ] Créer endpoint paiement
- [ ] Redirection paiement
- [ ] Webhook
- [ ] Vérification serveur
- [ ] Gestion paiement réussi
- [ ] Gestion paiement échoué
- [ ] Gestion paiement annulé
- [ ] Protection contre doubles transactions

---

## PHASE 8 — Premium
**STATUS: TODO**

- [ ] Ajouter statut Premium
- [ ] Relier transaction à `user_id`
- [ ] Activer Premium après confirmation
- [ ] Protéger fonctionnalités Premium
- [ ] Historique paiements
- [ ] Date d'achat
- [ ] Référence transaction
- [ ] Gestion expiration si nécessaire

---

## PHASE 9 — Emails paiement
**STATUS: TODO**

- [ ] Email paiement confirmé
- [ ] Email paiement échoué
- [ ] Référence transaction
- [ ] Montant
- [ ] Date
- [ ] Nom de l'offre

---

## PHASE 10 — Domaine
**STATUS: TODO**

- [ ] Choisir domaine
- [ ] Acheter domaine
- [ ] Connecter domaine à Cloudflare
- [ ] HTTPS
- [ ] Mettre à jour Supabase URLs
- [ ] Mettre à jour callbacks paiement
- [ ] Tester domaine

---

## PHASE 11 — Sécurité
**STATUS: IN PROGRESS**

- [x] Audit secrets
- [ ] Audit RLS
- [ ] Audit API
- [x] Audit CORS
- [ ] Audit paiements
- [ ] Audit authentification
- [x] Audit frontend
- [x] Audit headers
- [x] Audit dépendances

> Audit du 7 décembre 2026, voir `docs/PROJECT_STATE.md` section 23.
>
> Les quatre cases non cochées portent sur une base de données, une API, des
> paiements et une authentification **qui n'existent pas encore** : il n'y a
> rien à auditer tant que les phases 3 à 9 ne sont pas faites.

---

## PHASE 12 — Tests
**STATUS: IN PROGRESS**

- [ ] iPhone
- [ ] Android
- [x] ordinateur
- [ ] navigateur mobile
- [x] navigateur desktop
- [ ] connexion lente

> « iPhone », « Android » et « navigateur mobile » restent décochés
> volontairement. Les mises en page portrait (375 px) et paysage (667 px) ont
> été corrigées et vérifiées en émulation le 7 décembre 2026, ce qui a révélé
> deux vrais défauts — mais une émulation n'est pas un appareil : elle ne dit
> rien de la fluidité réelle, de la chauffe ni du toucher.
- [ ] compte nouveau
- [ ] compte existant
- [ ] mot de passe oublié
- [ ] paiement réussi
- [ ] paiement annulé
- [ ] paiement échoué
- [ ] accès Premium
- [x] service worker
- [x] mode offline

---

## PHASE 13 — Lancement
**STATUS: IN PROGRESS**

- [ ] Version finale
- [ ] Vérification légale des images/questions
- [x] Privacy Policy
- [x] Terms
- [x] Credits

> Textes longs dans `CREDITS.md`, `docs/CONFIDENTIALITE.md` et
> `docs/CONDITIONS.md`. Une version condensee est **embarquee dans le jeu**,
> accessible par Reglages > Mentions legales (7 decembre 2026). Le
> kinyarwanda manque volontairement : il retombe sur l'anglais, en attendant
> le meme relecteur natif que les questions.
- [ ] Monitoring
- [ ] Analytics si nécessaire
- [ ] Dernier audit
- [ ] Lancement public
