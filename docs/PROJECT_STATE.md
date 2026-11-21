# TUGENDE — État réel du projet

> Document de référence factuel. **Toutes les informations ci-dessous ont été
> vérifiées** par l'audit du projet et par des tests exécutés. Rien n'est
> supposé ni extrapolé. Ce qui n'a pas pu être vérifié est signalé comme tel.
>
> Dernière vérification : 30 août 2026 (audit de sécurité : 21 novembre 2026, section 17).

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
| `frontend/js/tugende_game.js` | 5 994 lignes — tout le moteur |
| `frontend/css/tugende.css` | 903 lignes |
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

`frontend/generated/voice_b64.js` (300 Ko) est **orphelin** : aucun marqueur
`__VOICE__` dans `shell.html` depuis le retrait de la voix. Le code le gère
(`typeof VOICE_CLIPS==='undefined'`). Le fichier est conservé, sans effet.

---

## 5. Fonctionnement offline

| | |
|---|---|
| Livrable | `dist/TUGENDE.html` |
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
| Dépôt local | `/Users/loannito/Desktop/TUGENDE/.git` |
| Branche | `main` |
| Commits | **2** |
| Fichiers versionnés | 316 |
| `.env` | ignoré (`.gitignore:4`), **0 fichier dans l'index** |
| `dist/` | ignoré (`.gitignore:13`), **0 fichier dans l'index** |
| Historique | intact, jamais réécrit |

Commits :

1. `6be9cd6` — Premier commit : TUGENDE!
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

**Rien n'existe.** Aucun projet, aucune table, aucune configuration, aucune
clé. Aucune ligne de code du jeu ne référence Supabase.

---

## 11. État Flutterwave

**Rien n'existe.** Aucun compte marchand configuré, aucun endpoint, aucun
webhook, aucune clé. Aucune ligne de code du jeu ne référence Flutterwave.

---

## 12. État des comptes

Un système de **profils locaux** existe déjà, entièrement côté client.

| | |
|---|---|
| Stockage | `localStorage`, clé `tug_profiles` |
| Isolation par profil | préfixe `tug_u_<id>_` sur toutes les clés de progression |
| Mots de passe | **hachés** — SHA-256 en JS pur, salés, 2 000 itérations |
| Mots de passe en clair | **aucun**, jamais stockés |
| Backend | aucun |
| Mode invité | oui, avec transfert de la progression à l'inscription |

SHA-256 est implémenté en JavaScript pur parce que `crypto.subtle` n'existe
pas en contexte `file://` — contrainte imposée par la version hors ligne.

**Limites assumées :** pas de synchronisation entre appareils, pas de
récupération de mot de passe, pas de vérification d'email, et **progression
perdue si le domaine change** (le `localStorage` est lié à l'origine).

C'est ce système que la Phase 3/4 doit remplacer par Supabase Auth.

---

## 13. État des paiements

**Rien n'existe.** Aucun système de paiement, aucun statut Premium, aucune
offre, aucune transaction. Conformément aux consignes, rien n'a été
développé dans ce domaine.

---

## 14. État des emails

**Rien n'existe.** Aucun envoi d'email, aucun fournisseur configuré, aucun
gabarit.

---

## 15. Secrets

| Secret | Emplacement | État |
|---|---|---|
| `ELEVENLABS_API_KEY` | `.env` uniquement | ignoré par Git |

Vérifications passées :

- Absente de `dist/TUGENDE.html` et de `dist/web/index.html` (0 occurrence)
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
2. **Version périmée au premier retour.** Stratégie « cache d'abord » sans
   notification de mise à jour : après une publication, le joueur voit encore
   l'ancienne version tant qu'il n'a pas rechargé deux fois. Une bannière
   « nouvelle version disponible » reste à ajouter.
3. **Repli du service worker trop large.** `catch(()=>caches.match('./index.html'))`
   renvoie la page pour *n'importe quelle* requête échouée, y compris
   `music.m4a`. Sans conséquence visible aujourd'hui.
4. **9 requêtes 404 par session.** `car_audio.js` demande
   `assets/audio/car/engine_*.mp3` qui n'existent pas. Rattrapé proprement
   (moteur de synthèse), mais bruyant en console et gaspilleur en ligne.
5. **Première visite : 5,0 Mo.** Le HTML est monolithique — changer une ligne
   de JS force le re-téléchargement des 3,2 Mo de modèles 3D. Principal frein
   sur forfait mobile.

### Observabilité

6. **Aucune télémétrie ni remontée d'erreur.** Après mise en ligne : ni taux de
   complétion, ni crashs, ni appareils en échec.

### Contenu et documentation

7. **`README.md` périmé** : annonce 274 questions, ~3 800 lignes, ~4 Mo,
   28 routes. Réalité : 395 / 5 994 / 8 020 Ko / 40.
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
| 2 | Sauvegarde du garage (`tugende_car`) non validée : un index hors bornes faisait planter le jeu au démarrage (`CAROPTS.paint[99][1]`) | Moyenne | `loadCarConfig` remet chaque champ invalide à sa valeur par défaut | Chrome headless sur `dist/TUGENDE.html` avec sauvegarde corrompue : 0 erreur, valeurs par défaut restaurées |
| 3 | Valeurs lues dans `localStorage` (stats, XP, scores d'examen) insérées telles quelles via `innerHTML` → injection HTML possible si le stockage est altéré | Moyenne | Passage par `esc()` dans le garage, la grille des routes et le panneau de compte ; `esc()` échappe aussi `'` | Charge `<img onerror>` dans `tugende_stats` : rendue en texte, non exécutée |
| 4 | Sel des mots de passe locaux généré par `Math.random()` (prévisible) | Faible | `crypto.getRandomValues` (128 bits, disponible en `file://`), `Math.random` en repli seulement. Comptes existants inchangés | Sel de 32 caractères hex produit en headless |
| 5 | Script de la bannière de mise à jour (web) : `localStorage` non protégé, pouvait bloquer l'enregistrement du service worker si le stockage est refusé | Faible | `try/catch` + recherche de langue par `hasOwnProperty` | Build web OK |
| 6 | En-têtes Cloudflare sans HSTS ni CORP | Faible | `Strict-Transport-Security: max-age=31536000` (sans `includeSubDomains`/`preload`, le domaine n'étant pas choisi) et `Cross-Origin-Resource-Policy: same-origin` | Présents dans `dist/web/_headers` ; **non vérifié en ligne** (aucun déploiement) |

### Risques connus, non corrigés (hors périmètre ou action utilisateur)

- **Clé ElevenLabs à régénérer** : elle a été exposée sur le réseau local tant que le serveur de dev tournait. Action utilisateur.
- **Mots de passe locaux** : protection « entre membres d'une même famille » seulement. Hash et sel sont lisibles dans `localStorage`, 2 000 itérations de SHA-256 ne résistent pas à une attaque hors ligne sérieuse. Remplacement prévu par Supabase Auth (Phases 3-4).
- **CSP avec `'unsafe-inline'`** : inhérent au fichier unique inline.
- **`dist/TUGENDE.html` sans CSP** : pas d'en-têtes en `file://`.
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
`dist/TUGENDE.html` 8 022 → 7 801 Ko ; `dist/web/index.html` 5 136 → 4 915 Ko.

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
