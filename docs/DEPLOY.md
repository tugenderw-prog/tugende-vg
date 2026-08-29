# Publier TUGENDE! sur Cloudflare Pages

Le jeu est **entièrement statique**. Il n'y a pas de serveur applicatif à
déployer, pas de base de données, pas de variable d'environnement à
configurer. Cloudflare Pages construit le dossier `dist/web/` et le sert.

> La clé `ELEVENLABS_API_KEY` ne sert **qu'aux outils de génération de voix**,
> jamais au jeu ni au build web. Ne la mettez pas dans Cloudflare.

---

## 1. Réglages à saisir dans Cloudflare Pages

Créez un projet Pages relié au dépôt Git, puis :

| Champ | Valeur |
|---|---|
| Build command | `pip install -r requirements.txt && python3 tools/build_web.py` |
| Build output directory | `dist/web` |
| Root directory | *(laisser vide)* |

Et une variable d'environnement de **build** (pas de runtime) :

| Nom | Valeur |
|---|---|
| `PYTHON_VERSION` | `3.11` |

Sans `PYTHON_VERSION`, l'image de build peut choisir un Python trop ancien
pour Pillow. Si le build échoue à l'installation de Pillow, c'est la première
chose à vérifier.

`dist/` n'étant pas versionné, **c'est Cloudflare qui reconstruit le jeu** à
chaque publication. C'est voulu : la source reste l'unique vérité.

---

## 2. Ce que le build produit

```
dist/web/
├── index.html              5,0 Mo   page + moteur + questions + modèles 3D
├── assets/music.m4a        2,1 Mo   chargé après, mis en cache
├── icons/                  4 PNG    générés par Pillow
├── manifest.webmanifest             installation sur l'écran d'accueil
├── sw.js                            cache hors ligne
├── _headers                         ← en-têtes HTTP (voir §3)
└── _redirects                       ← volontairement sans règle active
```

`_headers` et `_redirects` sont copiés depuis `deploy/cloudflare/` par
`tools/build_web.py`. **Modifiez-les là-bas, pas dans `dist/`** — `dist/` est
écrasé à chaque build.

---

## 3. Ce que font les en-têtes

**Cache.** `index.html`, `sw.js` et le manifeste sont en `no-cache` : le
navigateur garde sa copie mais demande confirmation à chaque visite, et reçoit
un 304 de quelques centaines d'octets si rien n'a changé. Sans cela, un joueur
resterait bloqué sur une ancienne version après une publication.

La musique et les icônes sont mises en cache 1 à 7 jours — sans `immutable`,
parce que leurs noms ne portent pas d'empreinte de contenu. En pratique le
service worker les sert depuis son propre cache après la première visite.

**Sécurité.** `nosniff`, `X-Frame-Options`, `Referrer-Policy`,
`Permissions-Policy` (caméra, micro, géolocalisation, paiement tous refusés),
et une CSP.

La CSP contient `'unsafe-inline'` pour les scripts. C'est **inévitable et
assumé** : tout TUGENDE est inline dans la page, ce qui est exactement ce qui
permet au fichier unique de tourner hors ligne. Le reste de la politique garde
sa valeur — rien ne peut être chargé depuis un autre domaine.

> ⚠️ `connect-src` **doit** inclure `blob:` et `data:`. Les modèles 3D sont
> stockés gzippés en base64 et décompressés au runtime via un Blob ; GLTFLoader
> recharge ensuite leurs textures par `fetch(blob:…)`. Sans ces deux valeurs,
> les arbres, l'herbe et le décor disparaissent **en silence** — le jeu se
> rabat sur ses primitives sans erreur visible. C'est le piège de ce fichier.

---

## 4. Vérifier après publication

```bash
DOM=https://votre-projet.pages.dev

# la page ne doit PAS être mise en cache longtemps
curl -sI $DOM/ | grep -i cache-control          # attendu : no-cache

# la CSP doit être présente ET contenir blob: dans connect-src
curl -sI $DOM/ | grep -i content-security | grep -o "connect-src[^;]*"

# le service worker doit être servi en JavaScript
curl -sI $DOM/sw.js | grep -i content-type      # attendu : text/javascript

# un fichier absent doit répondre 404, PAS 200 avec la page
curl -s -o /dev/null -w "%{http_code}\n" $DOM/nexistepas.mp3   # attendu : 404
```

Puis, dans le navigateur : ouvrir la console, vérifier **zéro erreur CSP**, et
contrôler que les arbres et l'herbe sont bien là — c'est le symptôme visuel
d'une CSP trop stricte.

---

## 5. Limites connues

- **Le service worker n'a pas pu être testé de bout en bout** en local : le
  navigateur intégré utilisé pendant le développement refuse d'enregistrer les
  service workers, quels que soient les en-têtes (vérifié avec et sans). Le
  fichier est correct et servi avec le bon type MIME, mais **le premier
  déploiement réel doit confirmer** l'installation hors ligne : ouvrir le site,
  couper le réseau, recharger.
- **Après une publication, le nouveau contenu n'apparaît qu'au second
  chargement.** Le service worker sert d'abord son cache. Une bannière
  « nouvelle version disponible » reste à ajouter.
- **Première visite : 5,0 Mo** (≈ 3,1 Mo une fois compressé par Cloudflare).
  C'est le principal frein sur forfait mobile.
- Le jeu demande encore 9 fichiers `assets/audio/car/*.mp3` qui n'existent
  pas : 9 réponses 404 par session, rattrapées proprement (moteur de synthèse),
  mais visibles dans la console.

---

## 6. Revenir en arrière

Cloudflare Pages garde chaque déploiement. Dans le tableau de bord :
*Deployments* → choisir la version précédente → **Rollback**. Aucun rebuild.
