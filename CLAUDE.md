# DUTWARE — Instructions permanentes

> **À chaque nouvelle session : lire `CLAUDE.md` et `DUTWARE_ROADMAP.md` avant
> de commencer une tâche importante.**

---

## Projet

DUTWARE est un jeu éducatif 3D permettant de réviser le code de la route
rwandais.

### Stack actuelle

- HTML
- CSS
- JavaScript vanilla
- Python
- Three.js r128
- GLTFLoader
- fichiers d'assets locaux
- système de build Python
- version offline
- version web/PWA

### Architecture actuelle

```
frontend/
backend/
tools/
assets/
dist/
```

Le frontend est principalement côté client.

Le backend Python actuel est principalement un serveur de développement
statique et **n'est PAS encore un véritable backend applicatif**.

La persistance actuelle du jeu utilise `localStorage`.

---

## RÈGLES ABSOLUES

### Respect de l'existant

1. Ne jamais supprimer une fonctionnalité existante sans autorisation explicite.
2. Ne jamais modifier le gameplay sans autorisation explicite.
3. Ne jamais modifier les questions existantes sans autorisation explicite.
4. Ne jamais modifier les sons existants sans autorisation explicite.
5. Ne jamais refaire le design existant sans autorisation explicite.
6. Ne jamais remplacer une architecture existante simplement parce qu'une autre
   architecture semble plus moderne.
7. Toujours analyser les fichiers concernés avant de les modifier.
8. Pour les modifications importantes, expliquer d'abord :
   - ce qui va être changé ;
   - pourquoi ;
   - quels fichiers seront touchés ;
   - quels risques existent.
9. Toujours privilégier les petits changements progressifs plutôt qu'une
   réécriture complète.

### Secrets

10. Ne jamais mettre de secret dans :
    - HTML
    - CSS
    - JavaScript frontend
    - GitHub
    - fichiers publics
    - fichiers `dist/`
11. Les secrets doivent uniquement utiliser des variables d'environnement
    appropriées.
12. Ne jamais afficher la valeur complète d'une clé API dans un rapport.

### Git

13. Ne jamais utiliser `git push --force` sans autorisation explicite.
14. Ne jamais supprimer l'historique Git.
15. Avant un commit important, vérifier qu'aucun secret n'est inclus.

### Paiements

16. Ne jamais donner Premium uniquement parce que le frontend affirme qu'un
    paiement est réussi.
17. Les paiements devront être vérifiés côté serveur.

### Authentification

18. Ne jamais stocker les mots de passe en clair.
19. Pour l'authentification, utiliser une solution sécurisée telle que Supabase
    Auth plutôt que de créer soi-même un système de mots de passe.
20. Ne jamais exposer une clé secrète Supabase ou Flutterwave dans le frontend.

---

## MÉTHODE DE TRAVAIL

Pour chaque tâche :

1. Lire les fichiers concernés.
2. Comprendre l'architecture actuelle.
3. Identifier les dépendances.
4. Identifier les risques.
5. Proposer le changement.
6. Implémenter uniquement ce qui est demandé.
7. Tester.
8. Vérifier qu'aucune fonctionnalité existante n'a été cassée.
9. Donner un rapport clair.

Ne jamais effectuer plusieurs grandes phases du roadmap simultanément sauf si
l'utilisateur le demande explicitement.

---

## ÉTAT ACTUEL

Le projet possède déjà :

- 395 questions
- 124 questions illustrées
- 77 modèles 3D (17 modèles inutilisés retirés du build le 21 novembre 2026)
- système audio
- version offline
- version web/PWA
- build Python
- configuration Cloudflare préparée
- CSP testée
- Git initialisé
- deux commits locaux
- `.env` ignoré
- `dist/` ignoré

Le dépôt GitHub n'est pas encore connecté.

> L'état détaillé et vérifié se trouve dans **`docs/PROJECT_STATE.md`**.

---

## DÉPLOIEMENT ENVISAGÉ

Architecture cible :

| Couche | Choix |
|---|---|
| Frontend | Cloudflare Pages |
| Backend | hébergement cloud pour Python |
| Database | Supabase |
| Authentication | Supabase Auth |
| Payments | Flutterwave |
| Emails | Supabase Auth au départ, puis éventuellement un fournisseur SMTP/email dédié |
| Repository | GitHub |
| Domaine | domaine personnalisé à déterminer |

---

## IMPORTANT

Ne considère jamais une fonctionnalité comme terminée simplement parce que le
code existe.

Une fonctionnalité est terminée uniquement lorsqu'elle a été :

- implémentée ;
- testée ;
- vérifiée ;
- documentée si nécessaire.

---

## GESTION DES SESSIONS ET DU ROADMAP

**À chaque nouvelle session, lire `CLAUDE.md` et `DUTWARE_ROADMAP.md` avant de
commencer une tâche importante.**

Lorsqu'une phase est terminée :

- mettre à jour son `STATUS` ;
- cocher les tâches terminées ;
- mettre à jour `docs/PROJECT_STATE.md` ;
- **ne pas modifier rétroactivement l'historique des phases.**

Une case ne se coche que si la tâche a été *vérifiée*, pas seulement écrite.
Si une tâche est faite mais non vérifiable dans l'environnement courant, le
noter explicitement plutôt que de la cocher.
