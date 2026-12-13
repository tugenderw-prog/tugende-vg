#!/usr/bin/env python3
"""Genere TUGENDE_src/assets_b64.js : les .glb optimises, gzippes puis en base64."""
import gzip, base64, pathlib, json, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from quantize_glb import quantifier_octets

ROOT = pathlib.Path(__file__).resolve().parent.parent
MOD  = ROOT / "assets/models"
OPT  = MOD / "opt"
CITY = MOD / "kenney_city"
CARS = MOD / "kenney_cars"
SUB  = MOD / "kenney_suburban"
NAT  = MOD / "kenney_nature"
OUT  = ROOT / "frontend/generated/assets_b64.js"

# Seuls les modeles reellement affiches par le jeu sont embarques. Les
# anciennes voitures (berline, sports_car, racing, suv) ont ete remplacees par
# le kit Kenney : elles ne servaient plus qu'a alourdir la page.
# Les arbres et l'herbe viennent TOUS du kit nature Kenney (prefixe nt_).
# Les anciens tree_pine / tree_round / tree_palm / grass ont ete retires le
# 28 novembre 2026 : chacun portait sa propre texture, si bien qu'ils ne
# s'accordaient ni entre eux ni avec le reste du decor, et tree_round pesait
# a lui seul 562 Ko compresses — dix fois tout le kit nature.
# Les fichiers sources restent dans assets/models/opt/ : seule leur inclusion
# dans le jeu est supprimee.
FILES = {
    "cow":        "cow.glb",
    "zebra":      "zebra.glb",
    "sheep":      "sheep.glb",
}

# Kenney city-kit-commercial : 14 immeubles + 5 tours, importes par
# tools/import_city_kit.py. Ils partagent tous l'atlas city_atlas.
CITY_FILES = {("city_" + c): f"building-{c}.glb" for c in "abcdefghijklmn"}
CITY_FILES.update({("city_tower_" + c): f"building-skyscraper-{c}.glb"
                   for c in "abcde"})

parts, total = [], 0


ignores = []


def emit(key, raw):
    global total
    # Quantification des sommets AVANT compression : float32 -> entiers.
    # Les fichiers sources ne sont pas touches, la conversion vit ici. Un
    # modele articule ou anime revient inchange (voir quantize_glb.py).
    avant = len(raw)
    raw, note = quantifier_octets(raw)
    if note and note.startswith("non quantifiable"):
        ignores.append(key)
    # mtime=0 : sans cela gzip inscrit l'heure courante dans son en-tete et
    # deux builds du meme code produisent des fichiers differents.
    gz  = gzip.compress(raw, 9, mtime=0)
    b64 = base64.b64encode(gz).decode("ascii")
    total += len(b64)
    parts.append('%s:"%s"' % (key, b64))
    gain = "" if avant == len(raw) else "  -%d%%" % round((1 - len(raw) / avant) * 100)
    print("  %-16s %6d KB -> b64 %6d KB%s" % (key, avant // 1024, len(b64) // 1024, gain))


for key, fn in FILES.items():
    emit(key, (OPT / fn).read_bytes())
for key, fn in CITY_FILES.items():
    emit(key, (CITY / fn).read_bytes())

# Kit voitures : EXACTEMENT les categories autorisees (roues incluses dans chaque modele).
CAR_FILES = {
    "car_sedan": "sedan.glb", "car_sport": "sedan-sports.glb",
    "car_suv":   "suv.glb",   "car_van":   "van.glb",
    "car_race":  "race.glb",  "car_racefut": "race-future.glb",
}
# Decor de garage : cones, caisses et pieces detachees du meme kit (meme atlas).
PROP_FILES = {
    "prop_cone":   "cone.glb",        "prop_cone_flat": "cone-flat.glb",
    "prop_box":    "box.glb",         "prop_tire":      "debris-tire.glb",
    "prop_spoiler":"debris-spoiler-a.glb", "prop_bumper":"debris-bumper.glb",
    "prop_door":   "debris-door.glb", "prop_plate":     "debris-plate-a.glb",
    "prop_nut":    "debris-nut.glb",  "prop_bolt":      "debris-bolt.glb",
    "prop_drive":  "debris-drivetrain.glb", "prop_wheel_race":"wheel-racing.glb",
}
for key, fn in CAR_FILES.items():
    emit(key, (CARS / fn).read_bytes())
for key, fn in PROP_FILES.items():
    emit(key, (CARS / fn).read_bytes())

# Kit pavillonnaire : maisons, clotures, allees (zones residentielles/villages).
SUB_FILES = {
    "house_a":"building-type-a.glb","house_c":"building-type-c.glb",
    "house_e":"building-type-e.glb","house_g":"building-type-g.glb",
    "house_j":"building-type-j.glb","house_l":"building-type-l.glb",
    "house_n":"building-type-n.glb","house_q":"building-type-q.glb",
    "house_s":"building-type-s.glb","fence_yard":"fence.glb",
    "fence_yard_low":"fence-low.glb",
    "yard_tree_l":"tree-large.glb","yard_tree_s":"tree-small.glb",
}
# Kit nature : campagne, savane, collines. Materiaux colores, sans atlas.
NAT_FILES = {
    "nt_tree_def":"tree_default.glb","nt_tree_oak":"tree_oak.glb",
    "nt_tree_fat":"tree_fat.glb","nt_tree_thin":"tree_thin.glb",
    "nt_tree_tall":"tree_tall.glb","nt_tree_plateau":"tree_plateau.glb",
    "nt_palm":"tree_palmShort.glb","nt_bush":"plant_bush.glb",
    "nt_bush_l":"plant_bushLarge.glb","nt_grass":"grass_large.glb",
    "nt_grass_leaf":"grass_leafs.glb","nt_rock_l":"rock_largeA.glb",
    "nt_rock_s":"rock_smallA.glb","nt_rock_tall":"rock_tallA.glb",
    "nt_stone":"stone_largeB.glb","nt_corn":"crops_cornStageC.glb",
    "nt_wheat":"crops_wheatStageB.glb","nt_fence":"fence_simple.glb",
    "nt_log":"log.glb","nt_stump":"stump_round.glb",
}
for key, fn in SUB_FILES.items():
    emit(key, (SUB / fn).read_bytes())
for key, fn in NAT_FILES.items():
    emit(key, (NAT / fn).read_bytes())

# L'atlas est une PNG, pas un .glb : il sort dans une constante distincte pour
# ne pas etre soumis au GLTFLoader dans loadModels().
def atlas(d):
    return base64.b64encode((d / "colormap.png").read_bytes()).decode("ascii")

OUT.write_text("/* assets .glb : gzip + base64 (decompresses au runtime) */\n"
               "const ASSETS_GZ={\n" + ",\n".join(parts) + "\n};\n"
               "/* atlas des kits Kenney (PNG bruts en base64) */\n"
               "const ASSETS_TEX={\n"
               '  city_atlas:"data:image/png;base64,%s",\n'
               '  car_atlas:"data:image/png;base64,%s",\n'
               '  suburb_atlas:"data:image/png;base64,%s"\n};\n'
               % (atlas(CITY), atlas(CARS), atlas(SUB)),
               encoding="utf-8")
print("assets_b64.js : %d KB" % (OUT.stat().st_size // 1024))
if ignores:
    print("  non quantifies (articules ou animes) : " + ", ".join(ignores))

# La verification tourne ICI et pas a cote : un modele mal quantifie reste un
# fichier lisible, mais son chargement echoue en silence dans le navigateur et
# le jeu affiche des gabarits gris. Mieux vaut l'apprendre avant le build.
import subprocess
code = subprocess.call([sys.executable,
    str(pathlib.Path(__file__).resolve().parent / "verifier_quantification.py")])
if code != 0:
    print("  ATTENTION : la verification a signale des anomalies (voir ci-dessus).")
    raise SystemExit(code)
