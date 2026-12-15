# DUTWARE ! — Politique de confidentialité

*Dernière mise à jour : 14 décembre 2026 (arrivée des comptes en ligne)*

## En une phrase

En **invité**, DUTWARE n'envoie rien : tout reste sur votre appareil. Si vous
créez un **compte en ligne**, nous gardons votre pseudo, votre adresse e-mail
et votre progression, uniquement pour faire fonctionner ce compte. Ni traceur
ni publicité, dans aucun cas.

---

## Jouer en invité (sans compte)

Le jeu enregistre quelques informations dans le **stockage local de votre
navigateur** (`localStorage`). Elles ne quittent pas votre appareil.

| Ce qui est gardé | Pourquoi |
|---|---|
| Votre progression (routes terminées, scores, séries) | Reprendre là où vous vous êtes arrêté |
| Vos réponses fausses | Alimenter la révision des erreurs |
| Vos réglages (langue, son, musique, effets) | Ne pas les redemander à chaque partie |
| Votre véhicule et sa personnalisation | Retrouver votre voiture |
| Les profils locaux créés sur l'appareil | Permettre à plusieurs personnes de jouer |

Un invité ne déclenche **aucune requête** vers nos serveurs.

---

## Avec un compte en ligne

### Ce que nous conservons

| Donnée | Pourquoi |
|---|---|
| Adresse e-mail | Vous connecter, confirmer le compte, réinitialiser le mot de passe |
| Pseudo et langue choisis à l'inscription | Les afficher dans le jeu |
| Progression : niveau, XP, parties jouées, meilleur score, bonnes et mauvaises réponses | La retrouver sur tous vos appareils |
| Dates de création et de dernière connexion | Fonctionnement normal du service de comptes |

Le reste (routes terminées, erreurs à réviser, garage, historique des
examens blancs, réglages) reste sur l'appareil, comme en invité.

### Votre mot de passe

Le jeu ne le stocke pas : il est transmis chiffré (HTTPS) au service de
comptes, qui n'en garde qu'une empreinte (bcrypt). Personne, y compris nous,
ne peut le lire.

### Où sont les données

Chez notre hébergeur **Supabase**, sur des serveurs situés dans l'Union
européenne (Irlande, région `eu-west-1`). Supabase agit pour notre compte et
n'utilise pas ces données pour lui-même.

Sur votre appareil, le jeu garde aussi la **session** (des jetons de
connexion, pas votre mot de passe) pour que vous restiez connecté.

### Qui peut les voir

Chaque joueur ne peut lire et modifier **que son propre profil** : c'est
imposé par la base de données elle-même (règles RLS), pas seulement par le
jeu. Nous ne vendons, ne louons et ne partageons rien.

### E-mails

Nous n'envoyons que les e-mails nécessaires au compte : confirmation de
l'adresse, bienvenue (une seule fois), réinitialisation et alerte de
changement du mot de passe. Ils partent par **Resend** (prestataire d'envoi),
sans pixel de suivi ni lien traqué. Aucune lettre d'information, aucune
publicité.

### Vérification anti-robot

À l'ouverture du formulaire d'inscription ou de connexion d'un compte en
ligne, **Cloudflare Turnstile** vérifie que vous n'êtes pas un robot. Il
n'est jamais chargé pour un invité.

---

## Ce que le jeu ne fait jamais

- Aucun cookie, aucun traceur, aucun outil de mesure d'audience.
- Aucune publicité, aucun partage avec des tiers.
- Aucun accès à la caméra, au micro, à la position, aux contacts ni aux
  fichiers.

C'est vérifiable : la page déclare une politique de sécurité de contenu qui
**interdit au navigateur** toute connexion vers un autre domaine que le jeu
lui-même et son service de comptes (`wunxkquqesziznphight.supabase.co`).

---

## Effacer vos données

- **Compte en ligne** : panneau **Compte** → *Supprimer ce compte*. Le compte
  et son profil sont effacés du serveur immédiatement et définitivement.
- **Profils locaux et invité** : le panneau **Compte** permet de supprimer un
  profil local ; effacer les données du site dans le navigateur supprime tout
  ce qui est sur l'appareil, sans retour possible.

---

## Enfants

Le jeu s'adresse aux personnes qui préparent l'examen du code de la route.
Il se joue entièrement sans compte. Un compte en ligne ne demande qu'une
adresse e-mail et un pseudo, rien d'autre.

---

## Modifications

Si cette politique change, la date en haut de page change avec elle. Les
titulaires d'un compte en ligne seront prévenus par e-mail d'un changement
important.

---

## Nous écrire

*(À compléter avant l'ouverture des comptes au public : adresse de contact du
responsable de la publication.)*
