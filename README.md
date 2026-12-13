# TUGENDE !

Jeu 3D d'apprentissage du code de la route au Rwanda.
On conduit une voiture et on répond aux questions en choisissant la bonne voie.

**Technique :** Three.js / WebGL (r128), JavaScript pur.
Pas de framework, pas de `npm install`, pas d'étape de compilation.

---

## Démarrer en 10 secondes

Double-cliquez sur **`jouer.command`**.

C'est tout. Le jeu est un fichier HTML autonome (`dist/TUGENDE.html`) : il
fonctionne hors ligne, sans serveur et sans connexion.

---

## Structure du dossier

```
TUGENDE/
├── jouer.command          ← double-clic : lance le jeu
├── build.command          ← double-clic : reconstruit le jeu après modification
├── serveur-dev.command    ← double-clic : serveur local pour développer
│
├── dist/                  ← LE LIVRABLE
│   └── TUGENDE.html          fichier unique, autonome (~5,9 Mo)
│
├── frontend/              ← LES SOURCES DU JEU
│   ├── shell.html            gabarit HTML + interface
│   ├── css/tugende.css       styles, HUD, menus, garage
│   ├── js/tugende_game.js    le cœur du jeu (~6 900 lignes)
│   ├── data/questions_db.js  395 questions FR / EN / RW
│   ├── vendor/               three.min.js, GLTFLoader.js
│   └── generated/            assets_b64.js — NE PAS ÉDITER À LA MAIN
│
├── backend/               ← serveur de développement uniquement
│   └── server.py             (le jeu n'en a pas besoin, voir plus bas)
│
├── assets/models/         ← LES MODÈLES 3D SOURCES
│   ├── kenney_cars/          véhicules + décor de garage
│   ├── kenney_city/          immeubles et tours
│   ├── kenney_suburban/      pavillons, clôtures
│   ├── kenney_nature/        arbres, rochers, herbe
│   ├── animals/              vaches, moutons, zèbres
│   ├── decor/                cônes, débris, accessoires
│   └── opt/                  variantes allégées (optimisées)
│
└── tools/                 ← CHAÎNE DE FABRICATION
    ├── build.py              assemble dist/TUGENDE.html
    ├── pack_assets.py        modèles 3D → generated/assets_b64.js
    ├── quantize_glb.py       allège les sommets (appelé par pack_assets.py)
    ├── verifier_quantification.py  contrôle les modèles avant le build
    ├── import_kits.py        importe un kit Kenney depuis un .zip
    └── optimize_glb.py       allège un .glb
```

---

## Modifier le jeu

1. Éditez un fichier dans **`frontend/`** (le plus souvent `js/tugende_game.js`).
2. Double-cliquez sur **`build.command`** — ou en terminal :

```bash
python3 tools/build.py
```

3. Rechargez le jeu.

> Le navigateur garde le fichier en cache : rechargez avec **Cmd+Shift+R**,
> ou passez par `serveur-dev.command` qui désactive le cache.

### Ajouter des modèles 3D

Les modèles sont **encodés en base64 dans le HTML** — c'est ce qui permet au jeu
de tourner par double-clic, sans serveur. Après avoir ajouté un `.glb` dans
`assets/models/` :

```bash
python3 tools/pack_assets.py   # régénère frontend/generated/assets_b64.js
python3 tools/build.py         # réassemble le jeu
```

Pour importer un kit Kenney complet depuis un `.zip` du dossier Téléchargements :

```bash
python3 tools/import_kits.py kenney_cars
```

---

## Développer dans VS Code

Ouvrez le dossier `TUGENDE/` — **Fichier → Ouvrir le dossier**, ou en terminal :

```bash
code ~/Desktop/TUGENDE
```

Le projet est préconfiguré (dossier `.vscode/`). Trois raccourcis suffisent :

| Raccourci | Effet |
|---|---|
| **F5** | Construit, lance le serveur et ouvre le jeu dans Chrome avec le débogueur |
| **Cmd + Shift + B** | Reconstruit `dist/TUGENDE.html` |
| **Cmd + Shift + P** → *Run Task* | Toutes les tâches : build, ré-empaqueter les modèles, serveur, arrêt |

### Le cycle de travail

1. Modifiez un fichier dans `frontend/` (le plus souvent `js/tugende_game.js`)
2. **Cmd + Shift + B**
3. Rechargez l'onglet

Le serveur envoie `Cache-Control: no-store`, donc un simple **Cmd + R** suffit —
pas besoin de Cmd+Shift+R comme avec l'ouverture par double-clic.

### Débogage

Avec **F5**, les points d'arrêt posés dans `frontend/js/tugende_game.js`
fonctionnent directement, et `console.log` s'affiche dans le panneau *Debug
Console* de VS Code.

> `dist/TUGENDE.html` fait 5,9 Mo sur peu de lignes : ne l'ouvrez pas dans
> l'éditeur, il fige VS Code. Il est déjà exclu de la recherche par
> `.vscode/settings.json`. Travaillez toujours dans `frontend/`.

---

## À propos du « backend »

**Le jeu n'a pas de backend.** Il est entièrement côté client : toute la logique,
les questions et les modèles 3D vivent dans le fichier HTML, et la progression
est enregistrée dans le `localStorage` du navigateur.

Le dossier `backend/` contient uniquement un petit serveur statique de
développement. Il sert à trois choses :

- recharger sans cache pendant qu'on développe ;
- travailler en `http://` plutôt qu'en `file://` (console et outils réseau
  du navigateur dans des conditions normales) ;
- offrir un point de départ propre si un vrai backend devient utile plus tard
  (comptes joueurs, classement en ligne, synchronisation des scores).

C'est aussi pour cette raison que les assets sont embarqués en base64 plutôt
que chargés depuis `./assets/` : un navigateur bloque les requêtes réseau
depuis une page `file://`. Sans cet encodage, le jeu ne pourrait plus se lancer
par double-clic.

---

## Contenu du jeu

- **395 questions** FR / EN / RW, dont 124 illustrées
- **4 modes** : Voyage (3 vies) · Contre la montre (chrono) · Survie (1 vie) ·
  Entraînement (sans échec) — plus **examen blanc** et **révision des erreurs**,
  qui ont leurs propres boutons
- **40 routes** — 1 scénarisée + 39 générées depuis la banque de questions,
  chacune avec un contenu stable et sans question partagée
- **6 véhicules** : Berline, Sport, SUV, Van, Course, Concept — chacun avec ses
  propres valeurs de conduite, peinture personnalisable, roues qui tournent et
  braquent
- **Garage** : plateau tournant, peinture, plaque, badge L, klaxon, breloque
- **Cycle jour → crépuscule** : chaque route avance dans la journée
- **5 paysages**, un par route : campagne, savane, forêt, montagnes, ville —
  la route 1 est une campagne, la 2 une savane, et ainsi de suite en boucle
- **3 langues** : français, anglais, kinyarwanda. En kinyarwanda, **l'interface
  est en anglais** et seuls les énoncés, les réponses, les leçons et le slogan
  restent en kinyarwanda — choix de l'utilisateur, l'interface traduite étant
  difficile à suivre. Les 187 traductions sont conservées : voir `RW_GARDE` et
  `langueUI()` dans `frontend/js/tugende_game.js`

---

## Dépannage

| Symptôme | Cause probable |
|---|---|
| Les changements n'apparaissent pas | Build oublié, ou cache — `build.command` puis Cmd+Shift+R |
| `build interrompu : sources manquantes` | Un fichier de `frontend/` a été déplacé ou renommé |
| Le jeu ne démarre pas après ajout d'un modèle | Lancer `pack_assets.py` avant `build.py` |
| Modèles 3D invisibles | Vérifier la console (F12) : un `.glb` absent est signalé par un avertissement |

---

## Licences et mentions légales

- **`CREDITS.md`** — three.js (MIT, notice obligatoire), kits Kenney (CC0 1.0),
  et les deux points à trancher avant diffusion : les images du livre officiel
  et la provenance de la musique.
- **`docs/CONFIDENTIALITE.md`** et **`docs/CONDITIONS.md`** — versions longues.
  Une version condensée est embarquée dans le jeu, sous *Réglages → Mentions
  légales*.

## Diagnostic

Un téléphone n'a pas de console. Le jeu garde donc les **20 dernières erreurs**
dans le stockage local, avec la taille d'écran et l'appareil, et les signale à
l'écran au moment où elles surviennent.

```js
TUGENDE_DIAG()        // le journal, en JSON
TUGENDE_DIAG_RESET()  // le vider
```

Rien n'est envoyé nulle part : le journal reste sur l'appareil.

---

## Publier sur GitHub et Cloudflare Pages

### Ce que Cloudflare doit faire

Le dépôt ne contient **pas** `dist/` : les livrables sont reconstruits à la
demande. Cloudflare Pages doit donc lancer la construction lui-même.

| Réglage | Valeur |
|---|---|
| Commande de construction | `python3 -m pip install -r requirements.txt && python3 tools/build_web.py` |
| Dossier de sortie | `dist/web` |
| Dossier racine | *(vide — la racine du dépôt)* |
| Variable d'environnement | `PYTHON_VERSION` = `3.11` |

Aucune variable secrète n'est nécessaire : le jeu ne se connecte à aucun
service. `.env` n'existe que pour les outils d'import locaux, et il est ignoré
par Git.

### Vérifié

Une copie du projet **sans `.env` et sans `dist/`** produit un `index.html`
identique octet pour octet à celui de la machine de développement. La
construction est donc reproductible sur un serveur vierge.

### Ce qui n'est jamais versionné

| | Pourquoi |
|---|---|
| `.env` | clés d'API. Le modèle vide `.env.example` est versionné |
| `dist/` | 12 Mo reconstruits à chaque build |
| `.claude/settings.local.json` | permissions propres à une machine |
| `__pycache__/`, `.DS_Store` | caches et fichiers système |
