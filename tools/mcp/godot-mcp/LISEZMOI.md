# Serveur MCP Godot (copie relue et figée)

Permet à Claude Code de piloter Godot : créer des scènes, ajouter des nœuds,
lancer le projet et lire sa sortie de débogage. Déclaré dans `/.mcp.json`.

## Provenance

| | |
|---|---|
| Paquet d'origine | `@coding-solo/godot-mcp` **0.1.1** (npm), licence MIT — voir `LICENSE` |
| Dépôt | https://github.com/Coding-Solo/godot-mcp |
| Archive npm (SHA-256) | `980edf926c3591093f84ed2c399ef7ce7a3210356eff799f70e52b36c789350d` |
| Fichiers copiés tels quels | `build/index.js`, `build/scripts/godot_operations.gd` |

On n'utilise **pas** `npx @coding-solo/godot-mcp` : `npx` téléchargerait à
chaque lancement la dernière version publiée, jamais relue.

## Relecture (21 novembre 2026)

- Aucun appel réseau. `axios` et `fs-extra` sont déclarés par le paquet
  d'origine mais jamais importés : ils ne sont pas installés ici.
- Godot est lancé par `spawn` / `execFile` avec des tableaux d'arguments,
  jamais via un shell.
- Les chemins contenant `..` sont refusés.
- Le script GDScript n'écrit que dans le projet Godot visé (scènes,
  MeshLibrary, fichiers `.uid`). En mode debug il affiche `PATH`, `HOME`,
  `USER`, `TEMP` et `GODOT_PATH` — aucune autre variable, donc pas `.env`.
- Défaut connu, sans gravité : `get_project_info` utilise `require('fs')` dans
  un module ESM ; l'erreur est rattrapée et seul le nom du projet retombe sur
  le nom du dossier.

## Écart volontaire avec l'original

Le paquet d'origine fige `@modelcontextprotocol/sdk` en **0.6.0**, qui a des
failles connues (transports HTTP, `zod`). Ici le SDK est en **1.32.2**
(`npm audit` : 0 vulnérabilité). Vérifié compatible : poignée de main,
14 outils, création de scène et ajout de nœud avec Godot 4.7.2.

## Installation

```bash
cd tools/mcp/godot-mcp && npm ci --ignore-scripts --omit=dev
```

`node_modules/` n'est pas versionné. Le chemin de Godot vient de la variable
`GODOT_PATH` (réglée dans `.claude/settings.local.json`, propre à la machine),
sinon le serveur cherche `/Applications/Godot.app`.
