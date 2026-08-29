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
│   └── TUGENDE.html          fichier unique, autonome (~4 Mo)
│
├── frontend/              ← LES SOURCES DU JEU
│   ├── shell.html            gabarit HTML + interface
│   ├── css/tugende.css       styles, HUD, menus, garage
│   ├── js/tugende_game.js    le cœur du jeu (~3 800 lignes)
│   ├── data/questions_db.js  274 questions FR / EN / RW
│   ├── vendor/               three.min.js, GLTFLoader.js
│   └── generated/            assets_b64.js — NE PAS ÉDITER À LA MAIN
│
├── backend/               ← serveur de développement uniquement
│   └── server.py             (le jeu n'en a pas besoin, voir plus bas)
│
├── assets/models/         ← LES MODÈLES 3D SOURCES
│   ├── kenney_cars/          véhicules + décor de garage
│   ├── kenney_city/          immeubles et tours
│   ├── kenney_roads/         pièces de route, lampadaires
│   └── opt/                  arbres, animaux, herbe (optimisés)
│
└── tools/                 ← CHAÎNE DE FABRICATION
    ├── build.py              assemble dist/TUGENDE.html
    ├── pack_assets.py        modèles 3D → generated/assets_b64.js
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

> `dist/TUGENDE.html` fait 4 Mo sur peu de lignes : ne l'ouvrez pas dans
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

- **4 modes** : Voyage (3 vies) · Contre la montre (chrono) · Survie (1 vie) ·
  Entraînement (sans échec)
- **28 routes** — 1 scénarisée + 27 générées depuis la banque de questions,
  chacune avec un contenu stable et sans question partagée
- **6 véhicules** : Berline, Sport, SUV, Van, Course, Concept — chacun avec ses
  propres valeurs de conduite, peinture personnalisable, roues qui tournent et
  braquent
- **Garage** : plateau tournant, peinture, plaque, badge L, klaxon, breloque
- **Cycle jour → crépuscule** : chaque route avance dans la journée
- **3 langues** : français, anglais, kinyarwanda

---

## Dépannage

| Symptôme | Cause probable |
|---|---|
| Les changements n'apparaissent pas | Build oublié, ou cache — `build.command` puis Cmd+Shift+R |
| `build interrompu : sources manquantes` | Un fichier de `frontend/` a été déplacé ou renommé |
| Le jeu ne démarre pas après ajout d'un modèle | Lancer `pack_assets.py` avant `build.py` |
| Modèles 3D invisibles | Vérifier la console (F12) : un `.glb` absent est signalé par un avertissement |
