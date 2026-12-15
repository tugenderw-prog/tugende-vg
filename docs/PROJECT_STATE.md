# DUTWARE — État réel du projet

> Document de référence factuel. **Toutes les informations ci-dessous ont été
> vérifiées** par l'audit du projet et par des tests exécutés. Rien n'est
> supposé ni extrapolé. Ce qui n'a pas pu être vérifié est signalé comme tel.
>
> Dernière vérification : 27 novembre 2026 (voir section 19).

---

## 1. Architecture

```
TUGENDE/
├── frontend/     sources du jeu
├── backend/      serveur de développement statique (PAS un backend applicatif)
├── tools/        11 scripts Python : build + import d'assets
├── assets/       sources : modèles 3D, audio, images de questions
├── deploy/       configuration d'hébergement (Cloudflare)
├── docs/         documentation
└── dist/         livrables reconstruits (non versionnés)
```

Le jeu est **100 % côté client**. `tools/build.py` inline tout (CSS, Three.js,
modèles, musique, images, questions, moteur) dans un unique fichier HTML
autonome. Ce choix est structurant : un navigateur bloque les requêtes réseau
depuis une page `file://`, donc l'encodage base64 est ce qui permet le
lancement hors ligne par double-clic.

`frontend/shell.html` est un gabarit contenant 10 marqueurs `/*__NOM__*/`
remplacés au build.

### Tailles des sources principales

| Fichier | Taille |
|---|---|
| `frontend/js/dutware_game.js` | 5 994 lignes — tout le moteur |
| `frontend/css/dutware.css` | 903 lignes |
| `frontend/shell.html` | 383 lignes |
| `frontend/js/car_audio.js` | 225 lignes |
| `backend/server.py` | 74 lignes |

---

## 2. Technologies

| Couche | Choix | Version |
|---|---|---|
| Rendu 3D | Three.js + GLTFLoader | r128, vendorisé dans `frontend/vendor/` |
| Frontend | HTML / CSS / JavaScript vanilla | aucun framework, aucun `npm` |
| Build | Python | 3.9.13 en local |
| Génération d'icônes | Pillow | 11.3.0 en local |
| Persistance | `localStorage` du navigateur | — |

**Dépendances à l'exécution : aucune.** La page ne charge rien depuis le
réseau (hors les fichiers du jeu lui-même en version web).

**Dépendance de build : Pillow uniquement**, déclarée dans `requirements.txt`.
Elle est obligatoire pour produire `dist/web/` (icônes PWA), donc obligatoire
sur toute machine de déploiement.

---

## 3. Questions

| Mesure | Valeur |
|---|---|
| Questions dans le jeu | **395** |
| Questions illustrées | **124** |
| Parcours générés | 40 (1 scénarisé + 39 issus de la banque) |
| Langues | français, anglais, kinyarwanda |
| Source des images | livre officiel rwandais, `assets/questions/questions.json` (404 entrées) |
| Sauvegarde | `frontend/data/questions_db.backup.js` |

Un nettoyage a été effectué : 3 doublons exacts supprimés, corrections
orthographiques FR/EN, résidus d'extraction réparés. **Le kinyarwanda n'a
délibérément pas été retouché** — il demande un relecteur natif.

**5 groupes de questions restent à arbitrer** contre le livre officiel.

---

## 4. Assets

| Type | Quantité / poids |
|---|---|
| Modèles 3D chargés au runtime | **77 sur 77** (94 avant le nettoyage du 21/11/2026, voir section 18) |
| Format de stockage | gzip + base64 dans `frontend/generated/assets_b64.js` (3,2 Mo) |
| Images de questions | 124, WebP 160 px base64 (444 Ko) |
| Musique | AAC 64 kbps mono, 274 s |
| Sons moteur | **synthétisés** — `car_audio_b64.js` est un stub vide |

La voix de synthèse a été **entièrement retirée le 27 novembre 2026** : plus de
fichier `voice_b64.js`, plus d'outils de génération, plus de code mort. Voir
section 19.

---

## 5. Fonctionnement offline

| | |
|---|---|
| Livrable | `dist/DUTWARE.html` |
| Poids | **8 020 Ko** |
| Lancement | double-clic, aucun serveur, aucun réseau |
| Build | `python3 tools/build.py` |

C'est la référence hors ligne. Tout y est inline, y compris la musique.

---

## 6. Fonctionnement web / PWA

| Fichier | Poids |
|---|---|
| `dist/web/index.html` | 5 130 Ko |
| `dist/web/assets/music.m4a` | 2 168 Ko (sorti de la page, mis en cache après) |
| `dist/web/sw.js` | service worker, stratégie « cache d'abord » |
| `dist/web/manifest.webmanifest` | installation sur l'écran d'accueil |
| `dist/web/icons/` | 4 PNG générés par Pillow |
| `dist/web/_headers` + `_redirects` | copiés depuis `deploy/cloudflare/` |

Compression mesurée : **5,0 Mo → 3,1 Mo en gzip**.

La version web est **compatible sous-dossier** : `start_url:"."`, `scope:"."`,
portée du service worker relative, aucun chemin absolu dans le code.

Le nom du cache du service worker porte l'empreinte du build, donc une
nouvelle publication purge automatiquement l'ancien cache.

---

## 7. État Git

| | |
|---|---|
| Dépôt local | `TUGENDE/.git` (à la racine du projet) |
| Branche | `main` |
| Commits | **2** |
| Fichiers versionnés | 316 |
| `.env` | ignoré (`.gitignore:4`), **0 fichier dans l'index** |
| `dist/` | ignoré (`.gitignore:13`), **0 fichier dans l'index** |
| Historique | intact, jamais réécrit |

Commits :

1. `6be9cd6` — Premier commit : DUTWARE!
2. `90156fe` — Préparation au déploiement : configuration Cloudflare Pages

Identité configurée **au niveau du dépôt seulement** (pas globalement).

---

## 8. État GitHub

| | |
|---|---|
| Dépôt | `https://github.com/tugenderw-prog/tugende.git` |
| Remote `origin` | **configuré** |
| Visibilité | **privé** — requête anonyme sur la page et sur l'API : HTTP 404 |
| Push | **non effectué** |
| Tracking `origin/main` | **non configuré** |

**Bloquant :** aucun identifiant GitHub sur la machine. Trousseau macOS vide
pour `github.com`, aucune clé SSH dans `~/.ssh`. Le push exige une
authentification que seul l'utilisateur peut fournir (Personal Access Token,
ou `gh auth login` — `gh` n'est pas installé).

**Aucun commit n'a quitté la machine.**

---

## 9. État Cloudflare

| | |
|---|---|
| Projet Pages | **non créé** |
| Compte connecté | non |
| Déploiement | aucun |
| Configuration | **préparée et testée** |

Fichiers prêts :

- `deploy/cloudflare/_headers` — cache, sécurité, CSP
- `deploy/cloudflare/_redirects` — volontairement sans règle active
- `docs/DEPLOY.md` — procédure, vérifications, limites

Réglages à saisir le moment venu :

```
Build command : pip install -r requirements.txt && python3 tools/build_web.py
Output dir    : dist/web
Variable      : PYTHON_VERSION = 3.11
```

### CSP — testée en conditions réelles

La CSP a été validée en servant `dist/web/` derrière un serveur appliquant
réellement les en-têtes.

**Première version rejetée par le test** : `connect-src 'self'` bloquait le
chargement des 94 modèles 3D. Les `.glb` sont stockés gzippés en base64,
décompressés au runtime via un Blob, et GLTFLoader recharge leurs textures par
`fetch(blob:…)`. L'échec était **silencieux** — le jeu se rabattait sur ses
primitives sans rien signaler.

Corrigée en `connect-src 'self' blob: data:`, puis revalidée :

| Contrôle | Résultat |
|---|---|
| Modèles 3D | 94/94, zéro manquant |
| Images de questions (`data:` WebP) | 124 chargées, décodage OK |
| Panneaux dessinés en canvas | OK |
| Musique (`media-src 'self'`) | OK, 274 s |
| Erreurs CSP en console | **0** |

---

## 10. État Supabase

Mis à jour le 14 décembre 2026 (Phase 3 terminée).

| | |
|---|---|
| Projet | `wunxkquqesziznphight` (« tugendevg »), région eu-west-1 |
| Clé côté navigateur | clé **publique** `sb_publishable_…` uniquement, dans `frontend/js/supabase_client.js` |
| Clés secrètes | aucune dans le dépôt ni dans le site |
| Migrations | `supabase/migrations/` — verrouillage par défaut, puis `profiles` |
| Tables | `public.profiles` (une ligne par compte, créée par trigger à l'inscription) |
| RLS | active ; un joueur ne lit / modifie que sa ligne ; ni INSERT ni DELETE côté client ; `id` et `created_at` non modifiables |
| Nouvelles tables | RLS activée automatiquement, aucun droit par défaut pour `anon` / `authenticated` |
| Stockage, Edge Functions | aucun |
| Jeu | comptes en ligne (Phase 4, voir §12) ; un invité n'envoie rien |
| CSP | `connect-src` autorise `https://wunxkquqesziznphight.supabase.co` et rien d'autre |

**Authentication (tableau de bord) :** inscription par email avec confirmation
obligatoire ; mot de passe ≥ 8 caractères ; liens / codes email valables 1 h ;
connexion anonyme désactivée. Site URL `https://dutware.dutware.workers.dev`,
redirections autorisées `https://dutware.dutware.workers.dev/**` et
`http://localhost:8000/**` (serveur de dev — **à retirer avant le lancement**).
Protection contre les mots de passe divulgués : plan Pro requis, non activée.

**Limite assumée :** les compteurs de progression de `profiles` viennent de
l'appareil du joueur, qui peut donc les gonfler. Rien d'important (Premium,
paiements) ne doit en dépendre.

Vérification : `python3 tools/security_check.py` (voir `SECURITY.md`).

---

## 11. État Flutterwave

**Rien n'existe.** Aucun compte marchand configuré, aucun endpoint, aucun
webhook, aucune clé. Aucune ligne de code du jeu ne référence Flutterwave.

---

## 12. État des comptes

Mis à jour le 14 décembre 2026 (Phase 4 terminée).

Deux sortes de comptes coexistent, **dans les mêmes écrans** :

| | Compte en ligne (nouveau) | Profil local (historique) |
|---|---|---|
| Où | Supabase Auth + `public.profiles` | `localStorage`, clé `tug_profiles` |
| Disponible | version web (https, ou localhost) | partout ; seul choix en version fichier hors ligne |
| Création | oui (inscription par e-mail, confirmation obligatoire) | en ligne : non ; hors ligne : oui |
| Connexion | e-mail + mot de passe | pseudo ou e-mail + mot de passe local |
| Mot de passe | bcrypt côté Supabase, jamais stocké par le jeu | SHA-256 salé, 2 000 itérations, sur l'appareil |
| Mot de passe oublié | lien de réinitialisation par e-mail | supprime le profil (inchangé) |
| Progression | sur l'appareil (`tug_u_sb_<uuid>_…`) + compteurs synchronisés, le maximum gagne | sur l'appareil |

**Code :** `frontend/js/supabase_client.js` (module `DutwareCloud` : appels
`fetch` à l'API Auth et REST, session dans `localStorage` clé `dw_session`,
lecture du fragment `#…` au retour d'un lien e-mail, puis effacement) et la
section « comptes en ligne » de `dutware_game.js` (`CLOUD`, `cloudSignedIn`,
`cloudSync`, `initCloud`…). Inscription en attente : clé `dw_pending`
(e-mail + quelle progression doit suivre), 7 jours.

**Base :** migrations `20261214180000_profiles.sql` et
`20261214190000_account_functions.sql` (`sync_my_progress`,
`delete_my_account` → `private.delete_current_user`).

**Vie privée :** un invité n'envoie toujours aucune requête (vérifié).

**Tests du 14/12/2026 :** connexion (bonne, mauvais mot de passe, e-mail non
confirmé, hors ligne, pseudo sans profil local), synchronisation dans les
deux sens, session renouvelée après expiration, déconnexion serveur, retour
de lien d'inscription avec transfert de la progression invité, lien de
réinitialisation, lien expiré, jeton falsifié, suppression du compte,
connexion d'un profil local, 15 + 9 tests d'attaque RLS / fonctions. Les
comptes de test ont été supprimés.

**Bloquant avant d'ouvrir au public — Phase 5 :** le service e-mail intégré
de Supabase n'écrit qu'aux membres de l'équipe et très peu par heure. Un
joueur ordinaire verrait « Les comptes en ligne ne sont pas encore ouverts à
tous ». Il faut un serveur d'envoi (SMTP) configuré dans Supabase.

**Limite assumée :** les compteurs de progression viennent de l'appareil et
peuvent être gonflés par le joueur. Rien d'important ne doit en dépendre.

---

## 13. État des paiements

**Rien n'existe.** Aucun système de paiement, aucun statut Premium, aucune
offre, aucune transaction. Conformément aux consignes, rien n'a été
développé dans ce domaine.

---

## 14. État des emails

Fournisseur : **Resend** (pas encore configuré dans Supabase). Domaine : aucun
pour l'instant → expéditeur de test `onboarding@resend.dev` (ne livre qu'au
propriétaire du compte Resend). Bascule : `docs/DOMAIN_CHECKLIST.md`.

- Modèles Auth (7) : `supabase/templates/`, générés par `tools/build_emails.py`
  (une langue par joueur via `.Data.language`). Liens = `{{ .SiteURL }}/?token_hash=…&type=…`,
  vérifiés par le jeu après « Continuer » (`DutwareCloud.verifierCode`).
- Bienvenue : fonction Edge `welcome-email` (verify_jwt off ; sûre car
  `claim_welcome_email()` n'envoie qu'une fois et seulement à un compte confirmé),
  appelée par le trigger `on_auth_email_confirmed` (pg_net, schéma extensions).
- Secrets (tableau de bord seulement) : `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL`,
  `EMAIL_REPLY_TO` (facultatif).
- Valeurs publiques (adresse Supabase, clé publique, clé de site Turnstile) :
  `config/public.json`, injectées au build par `tools/public_config.py`.

---

## 15. Secrets

| Secret | Emplacement | État |
|---|---|---|
| `ELEVENLABS_API_KEY` | `.env` uniquement | ignoré par Git |

Vérifications passées :

- Absente de `dist/DUTWARE.html` et de `dist/web/index.html` (0 occurrence)
- Absente de **tous les objets** des deux commits
- En dur dans aucun fichier source
- `.env.example` ne contient qu'un placeholder

Un motif générique matche dans `frontend/generated/music_b64.js` : c'est un
**faux positif**, la chaîne se trouve à l'intérieur des 2,96 millions de
caractères de base64 de la musique.

Cette clé ne sert **qu'aux outils de génération de voix**, jamais au jeu ni au
build web. **À régénérer par précaution** — action utilisateur.

---

## 16. Problèmes connus

### Déploiement

1. **Service worker non vérifié de bout en bout.** L'enregistrement échoue
   dans le navigateur intégré de développement — testé **avec et sans**
   en-têtes, échec identique, donc ce n'est pas la CSP. `sw.js` est servi en
   200 / `text/javascript`, contexte sûr, API présente. À confirmer au premier
   déploiement réel : ouvrir le site, couper le réseau, recharger.
2. ~~Version périmée au premier retour.~~ **Corrigé.** `tools/build_web.py`
   injecte une bannière « nouvelle version disponible » : le nouveau worker
   s'installe en attente, le joueur choisit le moment, et la bannière ne
   s'affiche jamais pendant une partie.
3. ~~Repli du service worker trop large.~~ **Corrigé.** Le repli sur
   `index.html` est restreint aux navigations
   (`e.request.mode==='navigate'`) ; tout le reste reçoit `Response.error()`.
4. ~~9 requêtes 404 par session.~~ **Corrigé** (27 novembre 2026). Le build
   déclare toujours `CAR_AUDIO`, même vide : un objet vide est donc
   l'affirmation explicite qu'il n'y a aucun son à embarquer, et non une
   absence d'information. `car_audio.js` ne lance plus **aucune** requête dans
   le livrable. Le chemin de développement (sources servies, `CAR_AUDIO`
   absent) continue de sonder un fichier, pas neuf.
5. **Première visite : 5,0 Mo.** Le HTML est monolithique — changer une ligne
   de JS force le re-téléchargement des 3,2 Mo de modèles 3D. Principal frein
   sur forfait mobile.

### Observabilité

6. **Aucune télémétrie ni remontée d'erreur.** Après mise en ligne : ni taux de
   complétion, ni crashs, ni appareils en échec.

### Contenu et documentation

7. ~~`README.md` périmé.~~ **Corrigé** (27 novembre 2026) : 395 questions,
   ~6 400 lignes, 7,6 Mo, 40 routes, arborescence `assets/models/` réelle.
8. **5 groupes de questions à arbitrer** contre le livre officiel.
9. **Kinyarwanda non relu** — demande un locuteur natif.

### Juridique

10. **Les 124 images de questions viennent du livre officiel rwandais.** Le
    point est à trancher **avant** diffusion publique sur un domaine. Ce n'est
    pas un problème technique.

---

## 17. Audit de sécurité — 21 novembre 2026

### Failles corrigées et vérifiées

| # | Faille | Gravité | Correction | Vérification |
|---|---|---|---|---|
| 1 | `backend/server.py` écoutait sur **toutes les interfaces** et servait tout le projet : `.env` (clé ElevenLabs), `.git/`, `.claude/` téléchargeables par n'importe quel appareil du Wi-Fi, index des dossiers visible | **Haute** | Écoute sur `127.0.0.1` par défaut (`HOST=0.0.0.0` pour un test volontaire sur téléphone, avec avertissement) ; refus 404 de tout chemin contenant un élément commençant par `.`, des dossiers `backend/ tools/ docs/ deploy/`, des fichiers `.py` / `.command` ; plus d'index de dossier. Filtre appliqué après décodage `%xx`, pour GET et HEAD | Avant : `/.env` → 200 depuis l'IP LAN. Après : 404 en local, injoignable depuis le LAN ; `/%2Eenv`, `/dist/../.env`, `/..%2F.env` → 404 ; le jeu reste en 200 |
| 2 | Sauvegarde du garage (`tugende_car`) non validée : un index hors bornes faisait planter le jeu au démarrage (`CAROPTS.paint[99][1]`) | Moyenne | `loadCarConfig` remet chaque champ invalide à sa valeur par défaut | Chrome headless sur `dist/DUTWARE.html` avec sauvegarde corrompue : 0 erreur, valeurs par défaut restaurées |
| 3 | Valeurs lues dans `localStorage` (stats, XP, scores d'examen) insérées telles quelles via `innerHTML` → injection HTML possible si le stockage est altéré | Moyenne | Passage par `esc()` dans le garage, la grille des routes et le panneau de compte ; `esc()` échappe aussi `'` | Charge `<img onerror>` dans `tugende_stats` : rendue en texte, non exécutée |
| 4 | Sel des mots de passe locaux généré par `Math.random()` (prévisible) | Faible | `crypto.getRandomValues` (128 bits, disponible en `file://`), `Math.random` en repli seulement. Comptes existants inchangés | Sel de 32 caractères hex produit en headless |
| 5 | Script de la bannière de mise à jour (web) : `localStorage` non protégé, pouvait bloquer l'enregistrement du service worker si le stockage est refusé | Faible | `try/catch` + recherche de langue par `hasOwnProperty` | Build web OK |
| 6 | En-têtes Cloudflare sans HSTS ni CORP | Faible | `Strict-Transport-Security: max-age=31536000` (sans `includeSubDomains`/`preload`, le domaine n'étant pas choisi) et `Cross-Origin-Resource-Policy: same-origin` | Présents dans `dist/web/_headers` ; **non vérifié en ligne** (aucun déploiement) |

### Risques connus, non corrigés (hors périmètre ou action utilisateur)

- **Clé ElevenLabs à régénérer** : elle a été exposée sur le réseau local tant que le serveur de dev tournait. Action utilisateur.
- **Mots de passe locaux** : protection « entre membres d'une même famille » seulement. Hash et sel sont lisibles dans `localStorage`, 2 000 itérations de SHA-256 ne résistent pas à une attaque hors ligne sérieuse. Remplacement prévu par Supabase Auth (Phases 3-4).
- **CSP avec `'unsafe-inline'`** : inhérent au fichier unique inline.
- **`dist/DUTWARE.html` sans CSP** : pas d'en-têtes en `file://`.
- **Build web** : `python3` par défaut sur cette machine est 3.14 sans Pillow ; le build web a été lancé avec `python3.9`.

---

## 18. Décor et paysage — 21 novembre 2026

### Ce qui a changé

| Élément | Avant | Après |
|---|---|---|
| Collines au loin | 34 demi-sphères posées à l'horizon, lues comme des « boules » | Relief continu (`buildTerrain`) : couloir plat le long de la route, puis collines cultivées en parcelles (texture générée) et crêtes bleutées jusqu'à ~1,3 km |
| Convention Center | Dôme lisse + sprite plat qui apparaissait/disparaissait | Modèle fidèle (`kccModel`) : 9 anneaux de verre en retrait sous des corniches blanches, coupole, socle, hôtel courbe derrière le dôme. Posé sur une colline après l'arrivée, visible de loin (brouillard atténué) ; illuminé en bandes vert/bleu/or au crépuscule (`syncLamps`) |
| Kigali au loin | — | Tours et immeubles du kit autour du Convention Center |
| Collines habitées | — | Bosquets, eucalyptus, acacias, villages et fermes isolées en formes légères instanciées (5 appels de dessin) |
| Bord de route | Palmiers / arbres ronds / buissons | + alignements d'eucalyptus, acacias en savane, feuillus ; arbres de jardin et clôtures basses aux maisons ; clôtures de bois le long des cultures. Jamais à moins de 70 m d'un portique |
| Kit nature | Arbres, buissons, rochers, cultures rendus **noirs** (matériaux exportés en `metalness = 1`) | Corrigé dans `kitParts` : surfaces mates |
| Portée caméra | 1 600 m | 3 000 m (le ciel est dessiné en premier, `renderOrder = -1`) |

Le gameplay, les questions, les portiques et les sons ne sont pas touchés.

### Assets retirés

Du build (`tools/pack_assets.py`) : `berline`, `sports_car`, `racing`, `suv`
(anciennes voitures remplacées par le kit Kenney), les 8 pièces `road_*`,
les 3 lampadaires `lamp_*`, `car_wheel`, `driveway`, et l'atlas `road_atlas`.
94 → **77 modèles** ; `assets_b64.js` 3 302 → 3 058 Ko ;
`dist/DUTWARE.html` 8 022 → 7 801 Ko ; `dist/web/index.html` 5 136 → 4 915 Ko.

Du disque (récupérables dans l'historique Git) : `assets/models/vehicles/`,
`assets/models/buildings/`, `assets/models/kenney_roads/`, les versions `opt/`
correspondantes, `driveway-short.glb`, `wheel-default.glb`.
`tools/import_kits.py` listerait encore ces fichiers si on le relançait — sans
effet sur le build.

Conservés volontairement : `assets/models/animals/` et `assets/models/decor/`
(sources des versions `opt/`), `assets/audio/voice/` (sons — règle 4),
les 20 images `_optA..D` (questions à réponses illustrées).

### Vérifications

Chrome headless piloté par DevTools, route 3 (10 questions) :

| Mesure (passe d'ombre comprise) | Avant | Après |
|---|---|---|
| Triangles par image | 324 k – 428 k | 424 k – 490 k |
| Appels de dessin | 282 – 365 | 347 – 448 |

Soit environ +20 à 30 %. Aucune erreur console. Captures vérifiées : départ,
milieu, approche de l'arrivée, vue aérienne, Convention Center de jour et au
crépuscule, menu.

**Non vérifié** : fluidité réelle sur téléphone (le rendu headless est
logiciel, ses images sont traversées de grands triangles parasites qui
existent aussi avec la version d'origine — artefact du moteur SwiftShader,
pas du jeu).

---

## 19. Retrait de la voix et du portage Godot — 27 novembre 2026

### Voix de synthèse « Kaze » — retirée

Décision de l'utilisateur : *« je ne veux rien lié à l'IA Kaze »*.

Point de départ vérifié : **la mention « Kaze voice (synthetic) » n'existait
déjà plus** ni dans les sources ni dans le build courant. Le panneau Réglages
affichait Langue / Son / Musique / volumes / FX cinématiques. La capture de
l'utilisateur venait d'un build antérieur. Ce qui restait était du code mort.

Retiré :

| Élément | Détail |
|---|---|
| Objet `Voice` | 41 lignes, `frontend/js/dutware_game.js` |
| `showKaze()` | fonction fantôme et son minuteur `_introKazeT` |
| Textes i18n | `kazeIntro`, `kazeEnd`, `barks` ; `kazeLane` renommé `laneEnds` |
| CSS `#kaze` | 5 règles mortes, `frontend/css/dutware.css` |
| `frontend/generated/voice_b64.js` | 300 Ko, orphelin depuis le retrait de la voix |
| `assets/audio/voice/` | 528 Ko |
| Outils | `generate_voice.py`, `elevenlabs_tts.py`, `import_voice.py` |

**Un vrai bug trouvé au passage.** Une ligne orpheline lisait encore
`I18N.barks.length` alors que la définition de `barks` avait disparu : à la
première bonne réponse, le jeu aurait levé une exception. `node --check` ne
pouvait pas l'attraper — la syntaxe était valide, c'est la propriété qui
n'existait plus.

Les messages de jeu concernés restent visibles, désormais via `toast()` :
temps écoulé, plus de vies, fin de la voie de droite.

Vérifié : 0 occurrence de `kaze`, `barks`, `VOICE_CLIPS` ou `speechSynthesis`
dans les sources comme dans le code du build ; syntaxe du build valide ;
livrable inchangé en taille (7 797 Ko), donc rien d'utile n'avait été embarqué.

### Portage Godot — abandonné

Les phases G1 à G3 avaient été portées et vérifiées (parité de conduite à 3,4 %
près, 395 questions, structure de parcours conforme). Le portage est **arrêté**
sur décision de l'utilisateur : *« Godot est trop compliqué à gérer, gardons la
version web »*.

Deux mesures nourrissaient déjà le doute, et elles sont consignées ici parce
qu'elles valent pour toute reprise future :

| | Brut | Brotli 11 |
|---|---|---|
| Godot, jeu nu (G1) | 49,97 Mo | **18,19 Mo** |
| dont moteur seul (`wasm` + `js`) | 37,95 Mo | 6,82 Mo |
| Godot avec le décor MegaKit | 108,19 Mo | non mesuré |
| **DUTWARE Three.js, jeu complet** | 7,62 Mo | **4,89 Mo** |

Le plancher de 6,82 Mo du moteur Godot dépasse à lui seul le jeu web entier, et
il ne se dilue pas. Second blocage : **Godot ne lit pas l'AAC**, format de la
musique du build web.

Supprimé : `godot/` (466 Mo, MegaKit compris), `docs/PORTAGE_GODOT.md`,
`tools/mcp/godot-mcp/`, `.mcp.json`, `GODOT_PATH` des réglages, l'entrée du
`.gitignore`, et `/Applications/Godot.app` (337 Mo).

Le projet passe de **581 Mo à 88 Mo**. La version web est désormais la seule.

---

## 20. Correctifs de rendu et d'audio — 27 novembre 2026

### Lampadaires : tampon d'instances sous-dimensionné

`buildStreetlights()` allouait ses quatre `InstancedMesh` sur
`Math.ceil(track.sEnd/58)` mais parcourait la route par pas de
`58/PERF.decor`. Or `PERF.decor` vaut **1,4 sur ordinateur** et 1,15 sur
tablette : la boucle tournait donc jusqu'à 40 % plus souvent que le tampon ne
le permettait, puis `count` était forcé à cette valeur trop grande.

Mesuré dans le navigateur avant correction : **70 instances déclarées pour 51
allouées**, sur 4 maillages. WebGL lisait hors des bornes et émettait
`GL_INVALID_OPERATION: glDrawElementsInstanced: Vertex buffer is not big enough`
**à chaque image** — plus de 250 avertissements par chargement.

Correction : le pas est calculé une seule fois et sert à la fois à dimensionner
les tampons et à parcourir la route, ce qui rend la désynchronisation
impossible.

Les autres constructeurs instanciés ont été vérifiés : les délinéateurs
(pas littéral de 34) et les arbres (`for i<nT`) sont corrects par construction.
Le défaut ne touchait que les lampadaires, seul endroit mêlant un pas divisé
par `PERF.decor` et une allocation qui l'ignore.

**Vérifié après correction**, `PERF.decor` valant bien 1,4 :

| Contrôle | Résultat |
|---|---|
| Maillages instanciés dans la scène | 322 |
| `count > instanceMatrix.count` | **0** (4 avant) |
| Erreurs GL relevées après chaque objet dessiné, 2,5 s de conduite | **0** |
| Console sur un onglet neuf, chargement complet | **vide** |

### Audio moteur : plus aucune requête dans le livrable

Voir section 16, point 4. Vérifié par exécution sur banc d'essai avec `fetch`
espionné, puis dans le navigateur :

| Contexte | Requêtes réseau |
|---|---|
| Livrable (`CAR_AUDIO={}`) | **0** |
| Sources servies (`CAR_AUDIO` absent) | 1 sonde |

Relevé réseau du jeu chargé : uniquement des `blob:` (assets décodés depuis le
base64 embarqué), **aucun 404**.

### Copie périmée hors projet

`~/Documents/my wda/TUGENDE_site/index.html` pointe vers
`~/Documents/my wda/DUTWARE.html`, un build de **juillet 2026** qui contient
encore la voix Kaze. Il n'appartient pas au projet et n'est pas reconstruit.
C'est très probablement la version d'où venait la capture d'écran signalant
« Kaze voice (synthetic) ».

---

## 21. Allegement : quantification des sommets — 27 novembre 2026

### Ce qui a ete mesure avant d'agir

Le plan initial — sortir les modeles du HTML monolithique — ne valait rien :

| | Poids |
|---|---|
| Modeles en base64, recompresses par l'hebergeur | 2,24 Mo |
| Les memes octets servis en binaire brut | 2,21 Mo |

**30 Ko d'ecart.** gzip rattrape deja presque tout le surcout du base64.

Le vrai gisement etait ailleurs : `tree_round` pesait **1 029 Ko a lui seul,
46 % de tous les modeles** et 21 % de la premiere visite, pour 36 690 sommets
contre une mediane de 1 557. La soudure des sommets n'aurait rien donne
(36 642 uniques sur 36 690) : le maillage est reellement dense.

### Ce qui a ete fait

Les sommets passent de float32 a des entiers (`KHR_mesh_quantization`, que le
`GLTFLoader` embarque annonce) : position en int16, normale en int8, UV en
uint16. 32 octets par sommet deviennent 16, et surtout les entiers se
compressent bien mieux que des mantisses flottantes.

- `tools/quantize_glb.py` — conversion, en memoire, appelee par `pack_assets.py`.
  Les fichiers sources ne sont pas touches.
- `tools/verifier_quantification.py` — controle, lance automatiquement par
  `pack_assets.py`.
- `deQuantifierGeometrie()` dans le jeu : repasse en float des le chargement.

### Pourquoi cette reconversion au chargement

Le jeu **cuit** ses geometries : `bakedVariantParts()` et `cityGeometry()`
appellent `applyMatrix4()`, qui reecrit les coordonnees transformees DANS le
tableau d'attributs. Sur un `Int16Array`, three.js tronque et deborde a
+/-32767 : les immeubles devenaient des dalles geantes. Le gain doit donc
rester sur le reseau, pas en memoire. Cout mesure : **95 ms** au chargement
pour 168 774 sommets, contre ~5 s gagnees sur un lien a 1 Mb/s.

### Defauts trouves par la verification, avant le navigateur

1. **References pendantes.** Un attribut qu'on decide de NE PAS convertir (UV
   hors de [0,1]) etait compte comme traite, donc jamais recopie : son
   `bufferView` pointait dans l'ancien tableau. La moitie du kit nature ne se
   chargeait plus, en silence, remplacee par des gabarits gris.
2. **Roues decalees de 50 %.** Dans les voitures du kit, la carrosserie porte
   une roue comme ENFANT. La matrice de dequantification se propageait a
   l'enfant. Corrige en compensant chaque enfant par la matrice inverse, en
   deux passes — en une seule, un enfant portant lui-meme un maillage voyait
   sa compensation ecrasee.

### Resultat verifie

| | Avant | Apres |
|---|---|---|
| Premiere visite, sur le fil | 5,02 Mo | **4,39 Mo** |
| `dist/DUTWARE.html` | 7 798 Ko | 6 949 Ko |
| `assets_b64.js` | 3 062 Ko | 2 207 Ko |

| Controle | Resultat |
|---|---|
| Modeles valides | 80 |
| Anomalies de coherence | 0 |
| Pire ecart geometrique | **0,0013 %** |
| Modeles charges dans le jeu | 77 / 77 |
| Console sur onglet neuf | vide |
| Dimensions ville vs table de reference | 0,4 % (troncature de la table) |

74 modeles sur 77 sont quantifies ; `cow`, `zebra` et `sheep` sont ecartes
automatiquement car articules ou animes.

**La musique est desormais le premier poste** : 2,07 Mo, 47 % de ce qui reste.

---

## 22. Cinq paysages, un par route — 28 novembre 2026

### Ce qui a change

**Une route = un paysage.** Chaque parcours traversait les cinq regions a la
suite : on quittait Kigali pour la savane puis les collines en trois
kilometres, et aucune route n'avait d'identite. Desormais le paysage decoule
du NUMERO de route, donc la progression et le deblocage ne changent pas d'un
iota.

| Route | Paysage | Herbe | Arbres | Relief | Humidite |
|---|---|---|---|---|---|
| 1, 6, 11… | Campagne | `#5E9449` | 112 | 1,00 | 0,55 |
| 2, 7, 12… | Savane | `#B5A152` | 62 | 0,72 | 0,15 |
| 3, 8, 13… | Foret | `#3C6B33` | 240 | 1,05 | 1,00 |
| 4, 9, 14… | Montagnes | `#4E8450` | 96 | 1,95 | 0,85 |
| 5, 10, 15… | Ville | `#6FA355` | 58 | 0,58 | 0,75 |

Le biome n'est jamais pur : une seconde region, choisie pour rester credible a
cote de la premiere, revient et s'efface le long du parcours (campagne +
peripherie pour les hameaux, foret + collines, ville + peripherie). Les poids
renvoyes par `biomeAt()` gardent la meme forme qu'avant, donc **aucun
constructeur de decor n'a eu besoin d'etre reecrit**.

L'examen blanc tourne en campagne (`n:1`), le paysage le plus neutre.

### Un seul kit d'arbres

Les arbres venaient de deux sources : trois anciens modeles du dossier `opt/`,
chacun avec sa propre texture, et le kit nature Kenney, dont les vingt modeles
partagent un atlas unique. Ils ne s'accordaient pas entre eux.

| | Modeles | Essences | Poids compresse |
|---|---|---|---|
| Anciens `opt/` | 4 | 3 | **683 Ko** |
| Kit nature Kenney | 20 | **7** | **66 Ko** |

`tree_round` pesait a lui seul 562 Ko, dix fois tout le kit nature. Les anciens sont retires du jeu, et leurs fichiers sources ont ete supprimes
de `assets/models/opt/` le 28 novembre 2026 (1 637 Ko). `cow.glb`, `sheep.glb`
et `zebra.glb` y restent : ils servent toujours.

Au passage, les arbres de bord de route passaient par `bakedVariantParts()` et
non par `kitParts()` : ils echappaient donc a la correction qui rattrape le
kit nature, exporte en metal pur et en turquoise. Ils sortaient vert d'eau a
cote des buissons du meme kit. Corrige.

### Defauts de paysage corriges

1. **Immeubles en pleine savane.** Le semis libre de batiments avait une
   densite plancher de 10 % quelle que soit la region : des tours de bureaux
   poussaient au milieu des acacias. La densite suit maintenant la region,
   sans plancher.
2. **« Rectangle » pose sur les collines.** Le terrain lointain recevait un
   lavis gris-bleu a 55 % des 380 m, qui coupait net le paysage en deux. Le
   relief prend desormais la teinte du paysage, derivee de la meme couleur que
   l'herbe du bord de route, et le recul atmospherique est discret (22 % a
   partir de 700 m) — le brouillard de la scene fait deja ce travail.
3. **Relief identique partout.** L'amplitude du terrain ne dependait pas de la
   region : une route de montagne ressemblait a une route de campagne.

### Phares

Le kit Kenney ne modelise aucun feu : la nuit, la voiture restait noire alors
que lampadaires et vitrines s'allumaient. Quatre feux sont poses, aux
dimensions deduites de la carrosserie, et **apres** le calcul de la boite qui
sert a placer la plaque et le badge L — c'est pour avoir fait l'inverse que ces
decals s'etaient decolles lors d'une session precedente.

La camera suivant la voiture par l'arriere, le joueur ne voit jamais les
optiques avant : ce qui dit « phares allumes », c'est la route eclairee. Un
ruban de lumiere en melange additif epouse la chaussee sur 30 m. Un plan fixe
dans le repere du vehicule ne convenait pas : il s'enterrait sous le bitume des
la premiere cote.

### Temps de lecture

La question apparaissait 200 m avant son portique, quelle que soit sa
longueur. La banque va de « Que signifie un feu rouge ? » a des enonces de
deux cent cinquante caracteres : la distance suit maintenant la longueur du
texte, plafonnee a `qSpacing - 15` pour qu'une question ne s'affiche jamais
avant d'avoir passe le portique precedent. La fenetre de
`activeQuestionAt()` a ete alignee sur ce meme plafond.

### Verifie

| Controle | Resultat |
|---|---|
| Attribution des paysages | 1→Campagne, 2→Savane, 3→Foret, 4→Montagnes, 5→Ville, puis cycle |
| Somme des poids de biome | 1,00 |
| Erreurs console | **0** |
| Triangles en foret | 912 000 au total, **183 000 affiches** (masquage par distance) |
| Garage, peinture, plaque, badge L | intacts |
| Premiere visite, sur le fil | **3,72 Mo** (5,02 au debut de la session) |

Le semis de vegetation passe par `placeKitChunked` : c'est ce qui rend une
foret dense tenable — un millier d'elements semes, une centaine dessinee.

---

## 23. Travaux sans intervention de l'utilisateur — 7 decembre 2026

### Mobile : deux defauts reels, corriges

Le jeu n'avait jamais ete regarde a une largeur de telephone. Deux defauts
sont apparus aussitot.

**1. L'ATH etait recouvert pendant toute la partie.** En 375 px, le bandeau de
question (`z-index: 22`, hauteur 150 a 366 px selon l'enonce) passait par
dessus les coeurs de vie, le score et la serie. Le joueur mobile ne voyait
donc **ni ses vies ni ses points**, du debut a la fin d'une route.

La reserve laterale prevue (`max-width: calc(100vw - 160px)`) ne pouvait pas
fonctionner : `max-width` ne comptait pas les 80 px de padding du bandeau, qui
debordait de 25 px a droite. Et sur un telephone, il n'y a de toute facon pas
la place pour le bandeau **et** l'ATH sur une meme ligne.

Correction verticale : `montrerRuban()` publie la hauteur du bandeau dans
`--ribbon-h`, et l'ATH se range dessous via `top: max(...)`. La regle vaut a
toute largeur — sur grand ecran aussi, un enonce long recouvrait deja les
coeurs.

Piege rencontre en chemin : mesurer `getBoundingClientRect().bottom` donnait
**zero**, parce que le bandeau descend par une transition sur `transform` et
qu'une image apres l'ajout de la classe il est encore au-dessus de l'ecran,
donc son bas est negatif. `offsetHeight` ignore les transformations.

**2. En paysage, le bandeau mangeait 63 % de l'ecran.** Sur 812 x 375, un
enonce de 242 caracteres laissait trop peu de route pour conduire. Corps,
interligne et marges resserres dans la requete media paysage existante :
le meme enonce occupe desormais **32 %**.

| Controle (667 x 375, tactile emule) | Resultat |
|---|---|
| Part d'ecran du bandeau | 32 % (63 % avant) |
| Chevauchement bandeau / coeurs | **aucun** |
| Boutons tactiles a l'ecran | 4 / 4 |
| Plus petit bouton | 56 px (minimum recommande : 44) |
| Debordement horizontal | aucun |

**Ces mesures viennent d'une emulation, pas d'un appareil.** Elles ne disent
rien de la fluidite reelle, de la chauffe ni du toucher.

### Service worker : verifie de bout en bout

Le probleme connu n&deg;1 disait l'enregistrement en echec. Il ne l'est pas.

| Controle | Resultat |
|---|---|
| Enregistrement | **reussi**, scope correct, etat `activated` |
| Fichiers en cache | 7 |
| Serveur arrete, rechargement | **le jeu se charge et tourne** : 73 modeles, 395 questions |
| Musique disponible hors ligne | oui |

**Doublon de cache supprime.** `index.html` etait mis en cache deux fois, sous
`./` et sous `./index.html` : deux copies de 3,1 Mo sur l'appareil de chaque
joueur. La liste ne garde plus que `./`, et une navigation directe vers
`/index.html` hors ligne retombe sur le repli, qui sert `./`. Verifie serveur
coupe. **Cache : 8 519 Ko -> 5 348 Ko.**

### Audit de securite (phase 11)

| Point | Resultat |
|---|---|
| Secrets en dur | **aucun** ; `.env` present, ignore par Git, absent du build |
| Requetes vers d'autres domaines | **zero** dans le moteur ; la CSP les interdit |
| Injection HTML | `p.username` et toutes les valeurs saisies passent par `esc()` |
| En-tetes | CSP, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` en place |
| Dependances | Pillow pour le build uniquement ; three.js vendorise ; 0 `node_modules` |
| Mots de passe de profil | SHA-256 sale, 2 000 iterations |

RLS, API, paiements et authentification ne sont pas auditables : ils
n'existent pas encore.

### Licences et mentions legales

Le projet n'avait **ni fichier de licence ni credits**, alors qu'il distribue
three.js. La licence MIT oblige a joindre sa notice — c'est la seule
obligation legale du lot.

- La notice de `three.min.js` voyageait deja jusqu'au livrable. Celle de
  `GLTFLoader.js` etait absente : ajoutee. Le livrable en porte **deux**.
- `CREDITS.md` ecrit, avec le texte MIT complet et les kits Kenney. Licence
  **CC0 1.0** relevee dans le `License.txt` des archives d'origine, pas
  supposee : usage commercial libre, credit demande mais non obligatoire.
- `docs/CONFIDENTIALITE.md` et `docs/CONDITIONS.md` ecrits.

**Deux risques consignes dans `CREDITS.md`.** Les 124 images du livre officiel,
deja connues. Et `dutware_drive.mp3`, qui ne porte **aucune trace de son
origine** : ni auteur, ni licence, ni fichier d'accompagnement. Tant que sa
provenance n'est pas etablie, elle pose le meme probleme que les images.

### Reste a faire, et pourquoi

| | Bloque par |
|---|---|
| Tests iPhone / Android / connexion lente | les appareils de l'utilisateur |
| Mise en ligne | les identifiants GitHub |
| Images et musique | une decision de l'utilisateur |
| Kinyarwanda, 5 groupes de questions | un relecteur rwandais |
| Telemetrie | a brancher au moment du deploiement |

Les mentions legales sont ecrites mais **ne sont encore reliees a aucun bouton
du jeu** : les afficher demande une modification de l'interface, laissee a
l'arbitrage de l'utilisateur.

Avancement du roadmap : **23 / 117** cases (11 avant cette session).

---

## 24. Audit systematique de l'ATH — 7 decembre 2026

Les deux defauts de la section 23 avaient ete trouves a l'oeil. Un controle
ecrit — toutes les paires d'elements d'ATH, tous les modes, plusieurs tailles
— en a revele **quatre autres**, dont deux signales par l'utilisateur.

### Ce que le controle verifie

Pour chaque mode et chaque taille : aucun element visible n'en recouvre un
autre, aucun ne sort de l'ecran, la page ne defile pas horizontalement.

**Premiere version fautive.** J'avais exclu `#touchpad` du test en le prenant
pour un simple cadre plein ecran. C'est vrai du conteneur, pas de ses
**boutons** : l'exclusion masquait precisement le defaut que l'utilisateur a
vu, le frein pose sur le compteur de vitesse.

### Defauts trouves

**1. Le chrono invisible en Contre la montre.** `#timerbox` occupe le coin
haut-gauche et ne suivait pas `--ribbon-h` : il restait sous le bandeau de
question. Dans le mode dont le chrono est l'enjeu, il n'etait pas lisible.

**2. Deux detections de tactile desynchronisees.** Les touches s'affichent
selon la variable JS `TOUCH`, qui vaut
`matchMedia('(hover:none) and (pointer:coarse)') || maxTouchPoints > 1`.
Le compteur de vitesse, lui, ne liberait le coin bas-droit que sur la requete
media seule — **plus etroite**. Sur un portable a ecran tactile, une tablette
avec trackpad ou un Android avec souris, les touches apparaissaient et le
frein se posait sur le compteur.

Corrige a la source : le JS pose `.tactile` sur `<html>` depuis `TOUCH`, et le
CSS s'y accroche. Une seule decision pilote desormais les deux.

**3 et 4. Le chrono flottant.** Il atterrissait sur les vies, puis sur le
bandeau. Deux causes : la garde verticale etait trop courte, et une regle
mobile `top:52%` ecrasait silencieusement le `max()` de la regle de base.

### Ordre vertical etabli

Les elements se suivent au lieu de se disputer la meme ligne :

| | Position |
|---|---|
| Bandeau de question | haut de l'ecran, hauteur variable |
| Chrono | `--ribbon-h` + 12 |
| Vies | `--ribbon-h` + 68 |
| Chrono flottant | `--ribbon-h` + 102, ou 52 % si plus bas |

### Verifie

| Taille | Modes | Chevauchements | Hors ecran |
|---|---|---|---|
| 375 x 812 (telephone portrait) | les 4 | **0** | **0** |
| 740 x 400 (telephone paysage) | Voyage, Contre la montre | **0** | **0** |
| 846 x 937 (fenetre de l'utilisateur) | Contre la montre | **0** | **0** |

Enonce de 242 caracteres a chaque fois — le plus long de la banque, donc le
pire cas. Les quatre touches tactiles restent a l'ecran, la plus basse a 26 px
du bord.

---

## 25. Fluidite, diagnostic — 7 decembre 2026

### Fluidite : non mesurable ici, et une hypothese ecartee

Les mesures d'images par seconde prises dans le navigateur integre **ne valent
rien** : des que la fenetre passe en arriere-plan, le navigateur bride le
rafraichissement et toutes les images tombent a exactement 600 ms. Aucun
chiffre de fluidite n'est donc consigne. Seul un vrai appareil tranchera.

Un pic de 433 ms observe avant ce bridage suggerait une compilation de shaders
en cours de route — three.js compile le programme d'un maillage la **premiere
fois** qu'il le dessine, et le masquage par distance fait justement apparaitre
les troncons au fur et a mesure.

**Hypothese testee et refutee.** Le nombre de programmes compiles ne depend
pas du bridage, donc il est mesurable :

| | Programmes |
|---|---|
| Apres construction du monde (foret) | 31 |
| A 300, 700, 1 200, 1 800 et 2 400 m | 31 |
| **Compiles en roulant** | **0** |

Les materiaux sont partages par kit et par atlas : tout est compile au
montage. `renderer.compile()` aurait donc corrige un probleme inexistant, et
n'a pas ete ajoute.

### Journal de diagnostic

Un telephone n'a pas de console : une erreur s'y traduit par « le jeu ne
marche pas », sans message ni ligne ni appareil a rapporter. Le jeu garde
desormais les **20 dernieres erreurs** dans `localStorage` — message, origine,
taille d'ecran, appareil — et les signale a l'ecran au moment ou elles
surviennent.

Un garde empeche la repetition : une erreur dans la boucle de rendu se
declenche soixante fois par seconde, et sans lui l'ecran se couvrirait de
messages identiques.

```js
DUTWARE_DIAG()        // le journal, en JSON
DUTWARE_DIAG_RESET()  // le vider
```

Rien n'est envoye nulle part, conformement a la politique de confidentialite.

| Controle | Resultat |
|---|---|
| Erreur de script capturee | oui, avec fichier et ligne |
| Promesse rejetee capturee | oui |
| Deux erreurs identiques | journalisees deux fois, **signalees une seule** |
| Contexte joint | taille d'ecran et appareil |

Ce n'est pas de la telemetrie — le probleme connu n&deg;6 reste ouvert — mais
c'est ce qui rendra le futur test sur telephone exploitable.

---

## 26. Les trois langues, examen et revision — 7 decembre 2026

### Examen blanc et revision : verifies pour la premiere fois

Ces deux modes n'avaient jamais ete testes.

| Controle | Resultat |
|---|---|
| Examen : nombre de questions | **20 / 20** attendues |
| Examen : chronometre | decroit bien (19:41 -> 19:38 en 3 s) |
| Examen : mode sans echec | oui, 0 vie, `noFail` |
| Examen : verdict de fin | **« PAS ENCORE / 1 sur 20 »** affiche correctement |
| Seuil de reussite | `G.correct >= 12`, conforme a `EXAM.pass` |
| Revision : questions tirees | **9 erreurs au carnet -> 9 questions** |
| Revision : mode | `isReview`, sans echec |
| Erreurs au journal | **0** |

La precision affichee est `correct / repondues`, pas sur le total : une partie
abandonnee n'est donc pas penalisee artificiellement.

### Les trois langues

Audit de la table `I18N` par script, puis balayage du DOM reel.

| | Avant | Apres |
|---|---|---|
| Entrees de texte | 187 | 187 |
| Avec anglais | 187 | **187** |
| Avec francais | 187 | **187** |
| Avec kinyarwanda | 180 | **187** |

Les 7 manquantes etaient les mentions legales, laissees de cote la veille.
Elles sont ecrites dans le registre simple du reste du jeu et **doivent passer
par le meme relecteur natif que les questions** avant diffusion publique.

**Orthographe et typographie, releve automatique :**

| Controle | Resultat |
|---|---|
| Apostrophes | 37 courbes, **0 droite** : aucun melange |
| Espace avant `;` `:` `!` `?` en francais | **0 manquante** sur 18 textes concernes |
| Majuscules accentuees | **0 defaut** |
| Caracteres abimes (mojibake) | **0** |
| `fr` identique a `en` | 7, tous legitimes (Garage, Routes, Menu, Distance, Style...) |

**Balayage du DOM, langue par langue.** Pour chaque langue, on cherche a
l'ecran les valeurs des DEUX autres langues : une occurrence signalerait un
texte qui echappe a la traduction.

| Langue | Valeurs surveillees | Fuites |
|---|---|---|
| Francais | 345 | **0** |
| Anglais | 346 | **0** |
| Kinyarwanda | 346 | **0** |

Ecrans parcourus : menu, garage, selecteur de routes, reglages, mentions
legales, compte, partie en cours et ecran de resultats.

Deux faux positifs ont d'abord ete signales (`g_backlbl`, `rname`) : mon test
de visibilite comptait des panneaux a opacite nulle. Avec un vrai controle de
visibilite — chaine des ancetres comprise — les deux disparaissent, et le nom
de route s'affiche bien en kinyarwanda (« Umuhanda munini wa Kacyiru »).

---

## 27. Interface en anglais pour le kinyarwanda — 7 decembre 2026

### La demande

L'interface en kinyarwanda etait difficile a suivre. Decision de
l'utilisateur : **menus, boutons, reglages et panneaux passent en anglais**
quand la langue choisie est le kinyarwanda. **Les questions et le slogan
restent en kinyarwanda.**

### Ce qui a ete fait

Une seule regle, deux points d'entree :

- `T()` renvoie l'anglais quand `LANG === 'rw'`, sauf pour les cles de
  `RW_GARDE`.
- `langueUI()` sert partout ou le code lisait `[LANG]` pour de l'interface :
  noms de routes, noms de vehicules, categories de l'ecran de resultats. Sans
  cela, le menu serait passe en anglais mais pas les noms de routes.

**Rien n'est supprime.** Les 187 traductions kinyarwanda restent dans `I18N` :
retirer le test `LANG === 'rw'` rend l'interface entierement kinyarwanda, et
ajouter une cle a `RW_GARDE` la reactive au cas par cas.

### Ce qui reste en kinyarwanda

| | Pourquoi |
|---|---|
| Enonces, reponses, lecons | C'est la que la langue sert a comprendre |
| Slogan « Twara. Hitamo. Tsinda. » | Demande explicitement |
| Panneau de route « TWARA IBURYO » | Du decor, pas de l'interface — **a confirmer** |

Le contenu des questions ne passe pas par `T()` : il lit `LANG` directement,
en **7 endroits** qui n'ont pas ete touches.

### Verifie

| Controle, langue = kinyarwanda | Resultat |
|---|---|
| Slogan | « Twara. Hitamo. Tsinda. » |
| Menu, modes, boutons du bas | anglais |
| Panneau Compte | anglais |
| Reglages, mentions legales | anglais |
| Enonce affiche | **identique au `q.q.rw`** de la banque |
| Options de reponse | kinyarwanda |
| Nom de route | « Kimihurura Avenue » |

Francais et anglais inchanges : slogan, reglages, examen et noms de routes
repondent exactement comme avant.

---

## 28. Mise en ligne sur Cloudflare — 13 decembre 2026

Le jeu est en ligne : **https://tiny-feather-7494.tugenderw.workers.dev**
(Worker avec ressources statiques, compte `tugenderw`). Netlify est abandonne.

### Le deploiement est conforme

| Fichier | En ligne vs `dist/web` |
|---|---|
| `index.html` | **identique**, octet pour octet |
| `sw.js`, `manifest.webmanifest`, `music.m4a`, icones | identiques |

Tout le travail du 7 decembre est en production : les cinq paysages, les
corrections d'ATH, les phares, le journal de diagnostic, les mentions legales,
l'interface en anglais pour le kinyarwanda. Verifie en jouant une route foret
sur le site : 73 modeles, 0 erreur.

`_headers` est bien applique par Cloudflare : CSP, HSTS, `nosniff`,
`Referrer-Policy` et `Permissions-Policy` sont tous presents dans la reponse.

### Defaut trouve et corrige : le type du manifeste

Cloudflare ne connait pas l'extension `.webmanifest` et servait le fichier en
`application/octet-stream`. Chrome tolere, **Safari non** — et c'est Safari qui
decide si « Ajouter a l'ecran d'accueil » installe une vraie application ou un
simple marque-page.

`Content-Type: application/manifest+json` ajoute dans
`deploy/cloudflare/_headers`. **A redeployer** : `~/Desktop/TUGENDE-cloudflare`
a ete mis a jour depuis `dist/web`.

### Point non tranche : le service worker

Il ne s'enregistre pas dans le navigateur integre, avec une erreur generique
(« unknown error when fetching the script »). Tout ce qui depend du serveur a
ete verifie et est correct :

| Controle | Resultat |
|---|---|
| `sw.js` | 200, `text/javascript`, contenu correct |
| Avec l'en-tete `Service-Worker: script` | reponse **identique** |
| `worker-src 'self'` dans la CSP | present |
| Recuperation du script depuis la page | 200, 2 233 octets |

Le meme navigateur enregistrait le service worker sans probleme sur
`localhost` le 7 decembre. L'hypothese la plus vraisemblable est une
restriction de la fenetre integree sur les domaines distants, mais **elle n'est
pas prouvee**. A verifier sur un vrai navigateur : « Ajouter a l'ecran
d'accueil » doit proposer une installation, et le jeu doit se relancer en mode
avion.

### A noter

`/index.html` renvoie une redirection **307** vers `/` : comportement par
defaut de Cloudflare pour les ressources statiques, sans consequence.

### Rangement

Trois `.env` identiques trainaient sur le Bureau, contenant de vraies cles
(Anthropic, ElevenLabs, Gemini, Groq, xAI, SerpAPI, YouTube, jeton Home
Assistant). Un exemplaire conserve dans `~/.config/cles-api.env` en droits
`600`, les trois copies du Bureau effacees. Le `.env` du projet, different et
toujours utilise, est intact.

### Reste a faire

1. Redeployer pour le correctif du manifeste.
2. Renommer le Worker `tiny-feather-7494` en `dutware` avant de partager le lien.
3. Tableau de bord d'analyse (Supabase) : **la CSP actuelle bloquerait tout**.
   `connect-src 'self' blob: data:` doit accueillir l'URL Supabase. Cle `anon`
   uniquement cote client, jamais `service_role`.

---

## 29. Panneaux, corrections, menu mobile — 13 decembre 2026

### Panneaux : le vrai defaut n'etait pas celui qu'on croyait

`dbQuestion()` met **toujours `sign:null`** : les panneaux 3D en bord de route
n'existent que sur la route 1 scenarisee. Sur les 39 routes generees, il n'y en
a aucun. Ce que le joueur regarde, c'est **l'image du panneau dans le bandeau
de question**.

Elle etait affichee a **56 x 62 px** sur un telephone alors que la source en
fait **142 x 160** : on jetait du detail pour rien, et un panneau a chiffres ou
a fleches devenait illisible.

| | Avant | Apres |
|---|---|---|
| Taille affichee (375 px de large) | 56 x 62 | **134 x 150** |
| Part de la largeur d'ecran | 15 % | 27 % |
| Par rapport a la source | 39 % | **94 %** |

En paysage, la regle mesure desormais en `vh` et non en `vw` : c'est la hauteur
qui manque, pas la largeur. Le bandeau grandit, mais l'ATH se range dessous
tout seul grace a `--ribbon-h`.

**Anisotropie.** Les panneaux 3D la laissaient a 1 (valeur par defaut), les
portiques a 4. Les trois textures utilisent maintenant le maximum de la carte :
c'est le cas le plus defavorable pour un filtrage lineaire — un panneau vu de
loin ET de biais.

### Corrections apres une mauvaise reponse

Duree **proportionnelle au texte** : 4,5 s de base plus 45 ms par caractere,
plafonnee a 10 s. Elle valait 3 s pour tout le monde. Une correction de 93
caracteres passe a 8,7 s.

**Bouton « Passer »** ajoute sous le texte : 44 px de cible, ferme
immediatement, annule le chronometre pour qu'il ne referme pas la correction
suivante. Il n'existe que pendant une correction. `#lesson` etant en
`pointer-events:none`, le bouton les reactive pour lui seul.

### Consigne de securite

Placee sur le menu, sous le bouton de depart, en trois langues. Premier essai
errone : je l'avais mise sur le decompte, qui ne sert qu'a la reprise apres
pause et jamais au depart d'un parcours.

### Menu sur telephone

| Controle, 360 x 640 | Avant | Apres |
|---|---|---|
| Hauteur du contenu | 657 px | **640 px** |
| Boutons hors ecran | 2 (Compte, Parametres) | **0** |
| Navigation | 2 x 2 gros boutons | **une rangee de 4** |

La navigation se lit maintenant comme une barre de pied de page et non comme
un choix de meme poids que l'action principale. Le halo anime du logo est
retire sur telephone : il disputait l'attention au bouton de depart.

Le menu est aussi defilable (`touch-action:pan-y`) en filet de securite, mais
il n'en a plus besoin a cette taille.

### Marche arriere

Maintenir le frein une fois quasiment arrete fait reculer a 18 km/h ; le
compteur affiche « R 18 ». **Le verrou d'une question deja franchie ne se
defait pas** : on ne peut relire qu'une question sans reponse.

### Verifie

| Controle | Resultat |
|---|---|
| 4 modes a 360 x 640 | demarrent, **0 chevauchement** |
| Marche arriere | fonctionne |
| Journal d'erreurs | **0** |
| Cibles tactiles de la navigation | 47 px |

**Reste** : les boutons de mode font 42 px de haut sur ecran court, 2 px sous
le minimum recommande — ils sont larges, donc faciles a atteindre, mais ce
n'est pas conforme. Et la hierarchie du menu n'a pas ete repensee : elle a ete
resserree, pas redessinee.

---

## 30. Direction artistique du menu — 13 decembre 2026

### Le diagnostic

Le menu empilait **onze surfaces de verre independantes** — quatre pastilles
de mode, le bouton de depart, deux cartes d'examen, quatre pastilles de
navigation, une vignette de profil — chacune avec sa bordure, son flou et son
opacite, posees sur une scene 3D dont la luminosite va du ciel clair a la
route sombre. Rien ne regroupait, rien ne hierarchisait, et la lisibilite du
texte dependait de ce qu'il y avait derriere.

### La direction : une console

**Une seule surface sombre porte tout ce sur quoi on agit** — modes, bouton de
depart, consigne, preparation a l'examen. Le monde reste visible autour, c'est
l'identite du jeu, mais les commandes cessent de flotter.

La hierarchie passe alors par la **saturation** et non par la taille :

| Niveau | Traitement |
|---|---|
| Action principale | le seul element vert sature de l'ecran |
| Reglage (modes) | controle segmente dans un puits, neutre |
| Second plan (examen) | deux lignes sous un filet, sans bordure doree |
| Navigation | hors de la console, barre de pied de page |

Consequences concretes :

- Les quatre pastilles de mode deviennent **un controle segmente** : un objet
  au lieu de quatre, qui se lit comme un reglage et non comme quatre actions
  concurrentes de l'action principale.
- Les **ombres portees du texte sont retirees dans la console**. Elles
  compensaient un fond imprevisible ; sur une surface opaque elles ne font plus
  qu'empater les lettres.
- Les deux cartes d'examen bordees d'or **cessent de rivaliser** avec le
  depart : meme surface, filet de separation, or reserve aux icones.
- Le **halo anime du logo** est retire sur telephone : deux animations se
  disputaient le regard.
- La vignette de profil, flottante en coin, **recouvrait le logo** : a 360 px
  une carte de 212 px et un titre centre ne peuvent pas coexister. Elle est
  remise dans le flux, en barre d'etat, ce qui correspond aussi a la
  hierarchie demandee — profil et statistiques en haut.

### Un piege de specificite

`#menu .modebtn` (un id) battait `.console .modebtn` (deux classes) quel que
soit l'ordre dans le fichier : les segments restaient a 42 px, sous le minimum
tactile. Corrige en repassant par l'id.

### Verifie a 360 x 640

| Controle | Resultat |
|---|---|
| Hauteur du contenu | **640 px pour 640** |
| Boutons hors ecran | **0** |
| Cibles tactiles sous 44 px | **0** |
| Chevauchements profil / logo / console | **0** |
| Scene 3D visible au-dessus | 144 px |
| Changement de mode | fonctionne |
| 4 modes en jeu | demarrent, 0 chevauchement d'ATH |
| Journal d'erreurs | **0** |

A 1024 x 768 les quatre modes tiennent sur une seule ligne du controle
segmente ; en dessous de 620 px ils passent a deux colonnes.

---

## 31. Menu « la scene respire » et volume reel — 13 decembre 2026

### Menu

La console sombre de la section 30 bouchait la vue. Retour demande : un menu
transparent, ou l'on voit le paysage et la voiture.

- **Aucun panneau.** Lisibilite par un voile degrade (du bas en portrait, de
  la droite en paysage), un contour fin par commande et des ombres portees.
  Ni flou ni fond sombre (le « verre » a ete retire a la demande).
- **Portrait : la voiture est encadree.** Le choix du mode monte sous le logo,
  l'action reste en bas ; la voiture roule dans la bande libre entre les deux.
- **Paysage : la voiture a gauche, les commandes en colonne a droite.**
  Corrige aussi le bug ou le haut du menu etait rogne et inatteignable.
- La position de la voiture a l'ecran est MESUREE (boite englobante projetee
  par la camera), pas estimee.

| Ecran | Voiture | Tient | Hors ecran | Chevauchements |
|---|---|---|---|---|
| 360x640, 375x667, 393x852, 430x932 | degagee | oui | 0 | 0 |
| 820x1180 (tablette) | degagee | oui | 0 | 0 |
| 740x360, 852x393 (paysage) | degagee | oui | 0 | 0 |
| 1280x800 (PC) | couverte a 27 % | oui | 0 | 0 |

### Volume

Quatre causes cumulees au « ca ne baisse pas vraiment » :

1. gain lineaire (50 % = -6 dB, a peine audible) -> gain = carre du curseur ;
2. curseur Moteur ignore par le moteur de synthese -> branche ;
3. curseur Effets sans effet sur les sons de reponse -> vrai bus « effets » ;
4. Safari iOS ignore `audio.volume` -> musique passee par un GainNode Web Audio.

Mesure en sortie (RMS) : musique 100 % 0,0903 / 50 % 0,0237 (-12 dB) /
20 % 0,0039 (-27 dB) / 0 % silence. Reglages existants convertis une fois
(marqueur `courbe`) pour qu'aucun joueur n'entende de saut de volume.

---

## 32. Nouveau nom : DUTWARE! — 14 decembre 2026

Le nom TUGENDE etait deja pris. Toute la marque devient **DUTWARE!**
(titre, logo, bouton, plaque, textes dans les 3 langues, manifeste, cache,
fichiers `dutware_game.js`, `dutware.css`, `dist/DUTWARE.html`, docs).

**Volontairement inchange :**
- les cles de sauvegarde `tugende_*` dans localStorage : les renommer
  effacerait la progression, la langue, la voiture et les reglages des joueurs ;
- le dossier `~/Desktop/TUGENDE` (chemin local, invisible des joueurs) ;
- le compte GitHub `tugenderw-prog`, le depot `tugende-vg` et l'adresse
  Cloudflare `tugende-vg.tugenderw.workers.dev` : a renommer par le
  proprietaire dans GitHub / Cloudflare.
