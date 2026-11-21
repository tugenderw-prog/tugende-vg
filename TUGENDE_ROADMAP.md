# TUGENDE — Roadmap de lancement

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
- [ ] Tester TUGENDE sur téléphone
- [ ] Tester TUGENDE sur ordinateur
- [ ] Tester PWA
- [ ] Tester service worker
- [ ] Tester cache
- [ ] Vérifier CSP

---

## PHASE 3 — Supabase
**STATUS: TODO**

- [ ] Créer projet Supabase
- [ ] Configurer Authentication
- [ ] Configurer URLs
- [ ] Créer table `profiles`
- [ ] Configurer RLS
- [ ] Connecter TUGENDE à Supabase

---

## PHASE 4 — Comptes
**STATUS: TODO**

- [ ] Créer un compte
- [ ] Connexion
- [ ] Déconnexion
- [ ] Session persistante
- [ ] Profil utilisateur
- [ ] Vérification email
- [ ] Mot de passe oublié
- [ ] Réinitialisation du mot de passe

---

## PHASE 5 — Emails
**STATUS: TODO**

- [ ] Email de bienvenue
- [ ] Email de vérification
- [ ] Email de récupération
- [ ] Design des emails
- [ ] Tester réception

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
**STATUS: TODO**

- [ ] Audit secrets
- [ ] Audit RLS
- [ ] Audit API
- [ ] Audit CORS
- [ ] Audit paiements
- [ ] Audit authentification
- [ ] Audit frontend
- [ ] Audit headers
- [ ] Audit dépendances

---

## PHASE 12 — Tests
**STATUS: TODO**

- [ ] iPhone
- [ ] Android
- [ ] ordinateur
- [ ] navigateur mobile
- [ ] navigateur desktop
- [ ] connexion lente
- [ ] compte nouveau
- [ ] compte existant
- [ ] mot de passe oublié
- [ ] paiement réussi
- [ ] paiement annulé
- [ ] paiement échoué
- [ ] accès Premium
- [ ] service worker
- [ ] mode offline

---

## PHASE 13 — Lancement
**STATUS: TODO**

- [ ] Version finale
- [ ] Vérification légale des images/questions
- [ ] Privacy Policy
- [ ] Terms
- [ ] Credits
- [ ] Monitoring
- [ ] Analytics si nécessaire
- [ ] Dernier audit
- [ ] Lancement public
