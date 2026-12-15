#!/usr/bin/env python3
"""Assemble dist/web/ : la version installable de DUTWARE!

Le fichier unique dist/DUTWARE.html reste la reference hors ligne (double-clic).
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

sys_path_tools = pathlib.Path(__file__).resolve().parent
import sys as _sys; _sys.path.insert(0, str(sys_path_tools))
import public_config  # noqa: E402  (valeurs publiques : config/public.json)
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FE   = ROOT / "frontend"
OUT  = ROOT / "dist" / "web"

PARTS = {
    "/*__CSS__*/":        FE / "css/dutware.css",
    "/*__THREE__*/":      FE / "vendor/three.min.js",
    "/*__GLTFLOADER__*/": FE / "vendor/GLTFLoader.js",
    "/*__ASSETS__*/":     FE / "generated/assets_b64.js",
    "/*__CARSOUNDS__*/":  FE / "generated/car_audio_b64.js",
    "/*__CARAUDIO__*/":   FE / "js/car_audio.js",
    "/*__QIMAGES__*/":    FE / "generated/question_images_b64.js",
    "/*__QUESTIONS__*/":  FE / "data/questions_db.js",
    "/*__SUPABASE__*/":   FE / "js/supabase_client.js",
    "/*__GAME__*/":       FE / "js/dutware_game.js",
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
        out = out.replace(token, public_config.injecter(path.read_text(encoding="utf-8")))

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
        "name": "DUTWARE! — Code de la route du Rwanda",
        "short_name": "DUTWARE!",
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
        '<meta name="apple-mobile-web-app-title" content="DUTWARE!">\n'
        '<meta name="description" content="Apprends le code de la route rwandais en conduisant.">\n'
    )
    out = out.replace("</head>", tete + "</head>", 1)

    # --- enregistrement du service worker ---
    # Bloc injecte UNIQUEMENT dans la version web : service worker, banniere de
    # mise a jour, et le style de cette banniere. Rien de tout ceci n'existe
    # dans dist/DUTWARE.html, qui n'a ni reseau ni service worker.
    reg = """<style>
/* Banniere « nouvelle version ». HAUT-centre, et jamais pendant une partie
   (voir le garde plus bas) : c'est la seule zone qui ne recouvre aucun
   controle. En bas elle masquait la rangee Garage/Routes/Compte/Reglages et
   interceptait leurs clics ; en haut pendant une partie elle masquerait le
   ruban de question — d'ou les deux precautions ensemble.
   Le « [hidden] » explicite est indispensable : sans lui le display:flex
   ci-dessous l'emporterait et la banniere resterait visible en permanence. */
#majbandeau{position:fixed;left:50%;transform:translateX(-50%);
  top:calc(env(safe-area-inset-top,0px) + 16px);z-index:60;
  display:flex;align-items:center;gap:10px;
  padding:9px 10px 9px 16px;border-radius:var(--r-pill,999px);
  background:var(--paper,#FAF7EF);color:var(--ink,#22303A);
  border:1px solid rgba(34,48,58,.14);
  box-shadow:0 8px 28px rgba(16,10,2,.32);
  font:600 14px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  max-width:calc(100vw - 32px)}
#majbandeau[hidden]{display:none}
#majbtn{border:0;cursor:pointer;border-radius:var(--r-pill,999px);
  padding:8px 14px;background:var(--green,#3A7D44);color:var(--paper,#FAF7EF);
  font:700 14px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  white-space:nowrap}
#majbtn:hover{background:var(--green-hi,#4C9A58)}
#majtard{border:0;background:none;cursor:pointer;color:var(--muted,#8B7A5E);
  font-size:20px;line-height:1;padding:4px 9px}
</style>
<div id="majbandeau" hidden role="status">
  <span id="majtexte"></span>
  <button type="button" id="majbtn"></button>
  <button type="button" id="majtard" aria-label="">&times;</button>
</div>
<script>
/* Service worker : la page et ses fichiers sont mis en cache a la premiere
   visite, le jeu s'ouvre ensuite sans reseau.

   Mise a jour : le nouveau worker s'installe en attente et NE prend PAS la
   main tout seul. On previent le joueur, il choisit le moment. C'est ce qui
   evite qu'une publication remplace le jeu au milieu d'une partie — et ce
   qui evite aussi qu'il reste bloque deux visites sur l'ancienne version. */
(function(){
  if(!('serviceWorker' in navigator))return;
  var LIB={
    fr:['Nouvelle version disponible','Mettre a jour','Plus tard'],
    en:['New version available','Update','Later'],
    rw:['Hari verisiyo nshya','Kuvugurura','Nyuma']
  };
  // localStorage peut lever une exception (cookies bloques, mode prive) :
  // la banniere ne doit jamais empecher l'enregistrement du service worker.
  var lang=null;try{lang=localStorage.getItem('tugende_lang');}catch(e){}
  var t=(Object.prototype.hasOwnProperty.call(LIB,lang)&&LIB[lang])||LIB.en;
  var demande=false, recharge=false;

  var enAttente=null;
  function montrer(worker){ enAttente=worker; essayer(); }
  function essayer(){
    var worker=enAttente;
    if(!worker)return;
    // Jamais pendant une partie : la banniere se poserait sur le ruban de
    // question. On repasse plus tard, le retour au menu finit toujours par
    // arriver. Lecture seule de l'etat du jeu, rien n'est modifie.
    if(typeof G!=='undefined'&&G.state==='drive'){setTimeout(essayer,2000);return;}
    var b=document.getElementById('majbandeau');
    if(!b||!b.hidden)return;
    document.getElementById('majtexte').textContent=t[0];
    document.getElementById('majbtn').textContent=t[1];
    var tard=document.getElementById('majtard');
    tard.setAttribute('aria-label',t[2]);
    tard.onclick=function(){b.hidden=true;};
    document.getElementById('majbtn').onclick=function(){
      demande=true;b.hidden=true;worker.postMessage({type:'SKIP_WAITING'});
    };
    b.hidden=false;
  }

  // controllerchange se declenche AUSSI a la toute premiere installation
  // (clients.claim). Sans le drapeau « demande », la premiere visite se
  // rechargerait toute seule sous les yeux du joueur.
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(!demande||recharge)return;
    recharge=true;location.reload();
  });

  addEventListener('load',function(){
    navigator.serviceWorker.register('sw.js').then(function(reg){
      if(reg.waiting&&navigator.serviceWorker.controller)montrer(reg.waiting);
      reg.addEventListener('updatefound',function(){
        var w=reg.installing;
        if(!w)return;
        w.addEventListener('statechange',function(){
          if(w.state==='installed'&&navigator.serviceWorker.controller)montrer(w);
        });
      });
    }).catch(function(e){
      console.warn('[DUTWARE] service worker refuse :',e);
    });
  });
})();
</script>
"""
    out = out.replace("</body>", reg + "</body>", 1)
    (OUT / "index.html").write_text(out, encoding="utf-8")

    # Empreinte calculee sur la page FINALE, bloc de mise a jour compris.
    # La calculer plus tot serait un piege : une correction portant seulement
    # sur le service worker ou sur la banniere laisserait la version
    # inchangee, donc un sw.js identique au precedent — et les installations
    # existantes ne verraient jamais la mise a jour.
    version = hashlib.sha1(out.encode("utf-8")).hexdigest()[:10]

    # --- service worker ---
    sw = f"""/* DUTWARE! — cache hors ligne
   Strategie « cache d'abord » : le jeu est entierement statique, donc une fois
   les fichiers pris ils n'ont plus de raison de changer avant la version
   suivante. Le nom du cache porte l'empreinte du build : publier une nouvelle
   version purge automatiquement l'ancienne. */
const CACHE='dutware-{version}';
// './index.html' n'est PAS liste : il designe le meme document que './', et le
// cache en gardait donc deux copies — 3,1 Mo de place perdue sur l'appareil de
// chaque joueur. Une navigation directe vers /index.html hors ligne retombe sur
// le repli ci-dessous, qui sert './'.
const FICHIERS=['./','./manifest.webmanifest',
  './assets/music.{ext}',
  './icons/icon-192.png','./icons/icon-512.png',
  './icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];

self.addEventListener('install',e=>{{
  // Pas de skipWaiting automatique : la nouvelle version s'installe « en
  // attente » et c'est le joueur qui declenche la bascule via la banniere.
  // Sans cela on remplacerait le worker au milieu d'une partie.
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FICHIERS)));
}});

// La page demande la bascule quand le joueur accepte la mise a jour.
self.addEventListener('message',e=>{{
  if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting();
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
    }}).catch(()=>
      // Repli reserve aux NAVIGATIONS. Autrement une requete ratee vers un
      // media ou une image recevrait la page HTML en reponse : le decodeur
      // audio se retrouverait a analyser du markup.
      e.request.mode==='navigate'?caches.match('./'):Response.error()))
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
            (OUT / nom).write_text(public_config.injecter(src_conf.read_text(encoding="utf-8")), encoding="utf-8")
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
