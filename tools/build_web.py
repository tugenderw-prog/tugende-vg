#!/usr/bin/env python3
"""Assemble dist/web/ : la version installable de TUGENDE!

Le fichier unique dist/TUGENDE.html reste la reference hors ligne (double-clic).
Cette sortie-ci vise le partage par lien : une page servie sur le web, avec un
manifeste et un service worker, qu'on ajoute a l'ecran d'accueil et qui
fonctionne ensuite sans reseau.

Difference notable avec le fichier unique : la musique (2,8 Mo, soit 36 % du
poids) n'est plus inscrite dans la page. Elle devient un fichier a part, mis en
cache apres coup — la premiere ouverture telecharge donc nettement moins, ce qui
compte sur un forfait data.
"""
import base64
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FE   = ROOT / "frontend"
OUT  = ROOT / "dist" / "web"

PARTS = {
    "/*__CSS__*/":        FE / "css/tugende.css",
    "/*__THREE__*/":      FE / "vendor/three.min.js",
    "/*__GLTFLOADER__*/": FE / "vendor/GLTFLoader.js",
    "/*__ASSETS__*/":     FE / "generated/assets_b64.js",
    "/*__CARSOUNDS__*/":  FE / "generated/car_audio_b64.js",
    "/*__CARAUDIO__*/":   FE / "js/car_audio.js",
    "/*__QIMAGES__*/":    FE / "generated/question_images_b64.js",
    "/*__QUESTIONS__*/":  FE / "data/questions_db.js",
    "/*__GAME__*/":       FE / "js/tugende_game.js",
}

VERT, VERT_FONCE, CREME, OR, ROUGE = (58,125,68), (39,85,47), (250,247,239), (242,169,59), (200,40,30)


def icone(px, maskable=False):
    """Plaque L du conducteur apprenti sur fond vert — lisible des 48 px.
    En version « maskable », le motif tient dans les 80 % centraux exiges."""
    from PIL import Image, ImageDraw
    # Aplat plein : ImageDraw ECRASE le pixel au lieu de composer l'alpha, un
    # degrade trace ainsi laissait une bande semi-transparente en bas de l'icone.
    im = Image.new("RGBA", (px, px), VERT + (255,))
    d = ImageDraw.Draw(im)
    marge = px * (0.26 if maskable else 0.19)
    r = px * 0.10
    d.rounded_rectangle([marge, marge, px - marge, px - marge], radius=r,
                        fill=CREME + (255,), outline=OR + (255,), width=max(2, px // 42))
    # « L » trace au rectangle : net a toute taille, sans dependre d'une police
    cote = px - 2 * marge
    ep   = cote * 0.20
    x0   = marge + cote * 0.30
    y0   = marge + cote * 0.20
    h    = cote * 0.60
    w    = cote * 0.44
    d.rectangle([x0, y0, x0 + ep, y0 + h], fill=ROUGE + (255,))
    d.rectangle([x0, y0 + h - ep, x0 + w, y0 + h], fill=ROUGE + (255,))
    return im


def main():
    shell = FE / "shell.html"
    manquants = [p for p in [shell, *PARTS.values(), FE / "generated/music_b64.js"] if not p.exists()]
    if manquants:
        for p in manquants:
            print(f"  MANQUANT : {p.relative_to(ROOT)}", file=sys.stderr)
        sys.exit("build web interrompu : sources manquantes")

    out = shell.read_text(encoding="utf-8")
    for token, path in PARTS.items():
        if token not in out:
            sys.exit(f"le gabarit shell.html ne contient pas {token}")
        out = out.replace(token, path.read_text(encoding="utf-8"))

    # --- musique sortie de la page ---
    src = (FE / "generated/music_b64.js").read_text(encoding="utf-8")
    m = re.search(r'const MUSIC_SRC="data:([^;]+);base64,([A-Za-z0-9+/=]+)"', src)
    if not m:
        sys.exit("musique : format inattendu dans music_b64.js")
    mime, b64 = m.group(1), m.group(2)
    ext = {"audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/ogg": "ogg"}.get(mime, "bin")
    musique = base64.b64decode(b64)
    out = out.replace("/*__MUSIC__*/",
                      f'/* musique servie a part, mise en cache par le service worker */\n'
                      f'const MUSIC_SRC="assets/music.{ext}";')

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "assets").mkdir(exist_ok=True)
    (OUT / "icons").mkdir(exist_ok=True)
    (OUT / f"assets/music.{ext}").write_bytes(musique)

    # --- icones ---
    icones = []
    for px in (192, 512):
        f = f"icons/icon-{px}.png"
        icone(px).save(OUT / f)
        icones.append({"src": f, "sizes": f"{px}x{px}", "type": "image/png", "purpose": "any"})
    icone(512, maskable=True).save(OUT / "icons/icon-maskable-512.png")
    icones.append({"src": "icons/icon-maskable-512.png", "sizes": "512x512",
                   "type": "image/png", "purpose": "maskable"})
    icone(180).save(OUT / "icons/apple-touch-icon.png")

    # --- manifeste ---
    import json
    manifest = {
        "name": "TUGENDE! — Code de la route du Rwanda",
        "short_name": "TUGENDE!",
        "description": "Apprends le code de la route rwandais en conduisant : "
                       "choisis la voie de la bonne réponse.",
        "start_url": ".",
        "scope": ".",
        "display": "standalone",
        "orientation": "any",
        "background_color": "#000000",
        "theme_color": "#3A7D44",
        "lang": "fr",
        "categories": ["education", "games"],
        "icons": icones,
    }
    (OUT / "manifest.webmanifest").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # --- en-tete : manifeste, couleur de theme, icone iOS, plein ecran iOS ---
    tete = (
        '<link rel="manifest" href="manifest.webmanifest">\n'
        '<meta name="theme-color" content="#3A7D44">\n'
        '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
        '<meta name="apple-mobile-web-app-title" content="TUGENDE!">\n'
        '<meta name="description" content="Apprends le code de la route rwandais en conduisant.">\n'
    )
    out = out.replace("</head>", tete + "</head>", 1)

    # --- enregistrement du service worker ---
    version = hashlib.sha1(out.encode("utf-8")).hexdigest()[:10]
    reg = (
        "<script>\n"
        "/* Service worker : la page et ses fichiers sont mis en cache a la\n"
        "   premiere visite, le jeu s'ouvre ensuite sans reseau. */\n"
        "if('serviceWorker' in navigator){\n"
        "  addEventListener('load',()=>navigator.serviceWorker.register('sw.js')\n"
        "    .catch(e=>console.warn('[TUGENDE] service worker refuse :',e)));\n"
        "}\n"
        "</script>\n"
    )
    out = out.replace("</body>", reg + "</body>", 1)
    (OUT / "index.html").write_text(out, encoding="utf-8")

    # --- service worker ---
    sw = f"""/* TUGENDE! — cache hors ligne
   Strategie « cache d'abord » : le jeu est entierement statique, donc une fois
   les fichiers pris ils n'ont plus de raison de changer avant la version
   suivante. Le nom du cache porte l'empreinte du build : publier une nouvelle
   version purge automatiquement l'ancienne. */
const CACHE='tugende-{version}';
const FICHIERS=['./','./index.html','./manifest.webmanifest',
  './assets/music.{ext}',
  './icons/icon-192.png','./icons/icon-512.png',
  './icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];

self.addEventListener('install',e=>{{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FICHIERS)).then(()=>self.skipWaiting()));
}});

self.addEventListener('activate',e=>{{
  e.waitUntil(caches.keys()
    .then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
}});

self.addEventListener('fetch',e=>{{
  if(e.request.method!=='GET')return;
  e.respondWith(
    caches.match(e.request,{{ignoreSearch:true}}).then(hit=>hit||fetch(e.request).then(res=>{{
      // on ne met en cache que nos propres fichiers, et seulement s'ils sont bons
      if(res&&res.ok&&res.type==='basic'){{
        const copie=res.clone();
        caches.open(CACHE).then(c=>c.put(e.request,copie));
      }}
      return res;
    }}).catch(()=>caches.match('./index.html')))
  );
}});
"""
    (OUT / "sw.js").write_text(sw, encoding="utf-8")

    # --- configuration de l'hebergeur ---
    # _headers et _redirects doivent se trouver A LA RACINE du dossier publie
    # pour que Cloudflare Pages les lise. Comme dist/ est reconstruit a chaque
    # build (et n'est pas versionne), la source vit dans deploy/cloudflare/ et
    # on la recopie ici. Fichiers absents = build quand meme valide : ils ne
    # concernent que la mise en ligne, pas le jeu.
    conf = ROOT / "deploy" / "cloudflare"
    copies = []
    for nom in ("_headers", "_redirects"):
        src_conf = conf / nom
        if src_conf.exists():
            (OUT / nom).write_text(src_conf.read_text(encoding="utf-8"), encoding="utf-8")
            copies.append(nom)
        else:
            print(f"   note : {src_conf.relative_to(ROOT)} absent — non copie")

    ko = lambda p: p.stat().st_size // 1024
    total = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) // 1024
    print(f"OK -> dist/web/  (version {version})")
    print(f"   index.html          {ko(OUT/'index.html'):>6} Ko   (page + moteur + questions)")
    print(f"   assets/music.{ext}    {ko(OUT/f'assets/music.{ext}'):>6} Ko   (charge apres, mis en cache)")
    print(f"   icones + manifeste  {ko(OUT/'icons/icon-512.png')+ko(OUT/'icons/icon-192.png'):>6} Ko")
    print(f"   total               {total:>6} Ko")
    if copies:
        print(f"   config hebergeur    {' + '.join(copies)}")


if __name__ == "__main__":
    main()
