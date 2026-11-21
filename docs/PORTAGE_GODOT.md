# TUGENDE — Plan de portage vers Godot

> Décision du 21 novembre 2026 : porter **tout le jeu** de Three.js vers
> Godot 4.7.2. Ce document décrit **ce qui change, pourquoi, quels fichiers,
> quels risques** (règle 8 de `CLAUDE.md`). Rien n'est encore implémenté.

---

## 1. Principe directeur

**La version Three.js reste la référence jusqu'à ce que la version Godot
l'égale.** Rien n'est supprimé : le jeu actuel continue de se construire, de se
tester et, si besoin, de se déployer. Le portage vit dans un dossier séparé du
même dépôt :

```
TUGENDE/
├── frontend/   jeu actuel (Three.js) — inchangé pendant le portage
├── godot/      NOUVEAU : projet Godot (project.godot, scènes, scripts)
├── tools/      + un script d'export des données vers Godot
└── assets/     sources partagées (modèles .glb, musique, images)
```

La bascule (le jour où Godot remplace la version web) est une **décision à
part**, prise seulement quand la parité est vérifiée.

---

## 2. Ce que représente le jeu actuel

| Mesure | Valeur |
|---|---|
| Code moteur | ~6 300 lignes JS (`tugende_game.js`) + 225 (`car_audio.js`) |
| Interface | HTML/CSS : ~200 éléments, 900 lignes CSS |
| Appels Three.js | ~480 |
| Fonctions / modules | ~256 |
| Données | 395 questions FR/EN/RW, 124 images, 77 modèles, 1 musique |

---

## 3. Correspondance système par système

| Système actuel | En Godot | Remarque |
|---|---|---|
| `questions_db.js` (395 questions) | `godot/data/questions.json`, généré par un script Python | **Questions inchangées** (règle 3) : simple conversion de format |
| Images de questions (base64) | PNG/WebP importés comme ressources | Plus de base64 |
| Modèles `.glb` (base64 gzip) | `.glb` importés directement par Godot | Correction `metalness` faite à l'import |
| I18N FR/EN/RW | `TranslationServer` + CSV | Mêmes textes |
| Tracé (`makeTrack`) | Classe GDScript, **mêmes formules** | Même graine = même route |
| Conduite, voies, caméra | Script cinématique maison (pas de `RigidBody`) | Pour garder **exactement** le ressenti actuel (règle 2) |
| Portiques, flux de questions, vies, score, modes | Scènes + scripts GDScript | Cœur du gameplay : priorité absolue de parité |
| Décor (biomes, ville, collines, Convention Center) | `MultiMeshInstance3D`, `ArrayMesh` | L'instanciation est native dans Godot |
| Ciel, brouillard, bloom, tonemapping | `WorldEnvironment` + shader de ciel | |
| Pluie, avions, oiseaux | `GPUParticles3D` / scènes | |
| Son moteur synthétisé (WebAudio) | `AudioStreamGenerator` | **Sons inchangés** (règle 4) : à reproduire à l'identique |
| Musique | `AudioStreamPlayer` | Même fichier |
| Menus, compte, garage, tutoriel (HTML/CSS) | Scènes `Control` + thème | **Le plus gros chantier** ; même design (règle 5) |
| Profils `localStorage` | Fichier `user://` (JSON) | Hachage SHA-256 de Godot (`HashingContext`) |
| PWA / service worker | Exports Godot | Voir risques |

---

## 4. Étapes

Chaque étape se termine par un test et une vérification. Une seule à la fois.

| Étape | Contenu | Terminé quand |
|---|---|---|
| **G0** | MCP Godot branché, modèles d'export installés, projet vide, export web de test | Un écran vide s'exporte et tourne sur téléphone ; **poids mesuré** |
| **G1** | Données : questions JSON, images, modèles importés | 395 questions et 77 modèles chargés, comptés par un test |
| **G2** | Route + voiture + caméra (décor gris) | On conduit, change de voie, freine comme dans la version actuelle |
| **G3** | Portiques et flux de questions, vies, score, Route 1 scénarisée | Route 1 jouable de bout en bout |
| **G4** | Décor complet : biomes, ville, villages, collines, Convention Center | Captures comparées à la version actuelle |
| **G5** | Interface : menu, modes, choix de route, examen blanc, erreurs, garage, comptes, tutoriel | Tous les écrans actuels existent |
| **G6** | Audio : moteur, klaxon, musique, réglages | Sons identiques à l'oreille |
| **G7** | Météo, ciel vivant, effets, moments de jour | |
| **G8** | Exports (web, Android, ordinateur) et performances sur téléphone | Fluide sur un téléphone d'entrée de gamme |
| **G9** | Décision de bascule | Parité vérifiée écran par écran |

---

## 5. Risques

1. **Poids du jeu web.** Un export web Godot embarque le moteur en
   WebAssembly : le premier téléchargement sera nettement plus lourd que les
   ~5 Mo actuels. Sur forfait mobile au Rwanda, c'est un vrai frein. **À
   mesurer en G0 avant d'aller plus loin.**
2. **Performances web sur Android d'entrée de gamme** (rendu
   « Compatibility » / WebGL 2). À mesurer en G0 et G8.
3. **Fin du fichier unique hors ligne.** `dist/TUGENDE.html` (double-clic,
   sans réseau) n'a pas d'équivalent Godot. Le hors-ligne passera par une
   application installée (Android, ordinateur).
4. **Configuration Cloudflare à refaire** : la CSP actuelle bloquerait le
   WebAssembly (`'wasm-unsafe-eval'` nécessaire), en-têtes à revoir.
5. **Parité du gameplay.** Le ressenti de conduite a été réglé finement ;
   toute différence est une modification du gameplay (règle 2). Les formules
   sont reprises telles quelles, et chaque écart sera signalé.
6. **Durée.** Plusieurs semaines de travail. Les phases GitHub / Cloudflare /
   Supabase de `TUGENDE_ROADMAP.md` ne doivent pas avancer en même temps sans
   décision explicite.
7. **MCP Godot communautaire.** Pas de serveur officiel : celui retenu sera lu
   avant installation, puisqu'il pilote Godot et écrit sur le disque.

---

## 6. Décisions (21 novembre 2026)

| Question | Décision |
|---|---|
| Version Three.js pendant le portage | **Gardée** : référence, construite et déployable ; rien supprimé avant la parité |
| Plateforme prioritaire | **Web (navigateur)** uniquement pour l'instant. Le risque n°1 (poids) devient donc le point à mesurer en tout premier en G0 |
| Serveur MCP Godot | `@coding-solo/godot-mcp` 0.1.1, relu et copié dans `tools/mcp/godot-mcp/` (SDK MCP mis à jour en 1.32.2), déclaré dans `.mcp.json`. Testé avec Godot 4.7.2 : 14 outils, création de scène OK. Détails : `tools/mcp/godot-mcp/LISEZMOI.md` |
| Roadmap de déploiement (GitHub, Cloudflare, Supabase…) | **En pause** pendant le portage ; reprendra adapté aux exports Godot |

---

## 7. Reprise — où en est-on (21 novembre 2026)

**Fait :** plan validé (sections 1-6), serveur MCP Godot relu, installé et
testé (`tools/mcp/godot-mcp/`, `.mcp.json`). Aucune ligne Godot du jeu
n'existe encore : le dossier `godot/` est à créer.

**Prochaine étape : G0**, dans cet ordre :

1. Vérifier que les outils MCP `godot` sont disponibles dans la session
   (`get_godot_version` doit répondre `4.7.2`). Sinon, voir
   `tools/mcp/godot-mcp/LISEZMOI.md`.
2. Installer les modèles d'export Godot 4.7.2 (éditeur → *Gérer les modèles
   d'export*, ~1 Go) — **action de l'utilisateur**.
3. Créer `godot/project.godot` (rendu *Compatibility*, compatible web).
4. Exporter un projet presque vide en web, **mesurer le poids**
   (non compressé et gzip/brotli) et le comparer aux ~5 Mo de la version
   actuelle. Résultat à noter ici avant toute autre étape.
5. Tester cet export sur un téléphone.

Rappels : une étape à la fois ; la version Three.js reste la référence et
ne se supprime pas ; roadmap de déploiement en pause ; gameplay, questions
et sons à reproduire à l'identique (règles 2 à 5 de `CLAUDE.md`).
