#!/usr/bin/env python3
"""Injecte les questions illustrees du livre officiel dans la base du jeu.

Source  : assets/questions/questions.json + assets/questions/images/*.png
          (produits par le pipeline d'extraction du PDF officiel)
Produit : frontend/generated/question_images_b64.js  (images optimisees, base64)
          frontend/data/questions_db.js              (base enrichie, en place)

Les images sont reduites puis converties en WebP : elles s'affichent au plus
a ~64 px dans le bandeau de question, donc 160 px suffit meme en ecran retina.
Sans cela les 144 PNG d'origine pesent 10 Mo, ce qui doublerait le fichier livre.

Le script est idempotent : relance = aucune duplication (comparaison sur
l'enonce anglais).
"""
import base64
import io
import json
import pathlib
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow requis :  pip3 install Pillow")

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_JSON = ROOT / "assets/questions/questions.json"
SRC_IMGS = ROOT / "assets/questions/images"
OUT_IMGS = ROOT / "frontend/generated/question_images_b64.js"
DB_FILE = ROOT / "frontend/data/questions_db.js"

MAX_PX = 160          # taille d'affichage max (retina inclus)
WEBP_QUALITY = 82


def complete(q):
    """Une question n'entre dans le jeu que si les 3 langues sont exploitables."""
    if not all(q["question"].get(l) for l in ("en", "fr", "rw")):
        return False
    for lang in ("en", "fr", "rw"):
        answers = q["answers"].get(lang) or []
        if len(answers) != 4 or any(a is None or not str(a).strip() for a in answers):
            return False
    return isinstance(q.get("correctAnswer"), int) and 0 <= q["correctAnswer"] <= 3


def load_db():
    text = DB_FILE.read_text(encoding="utf-8")
    start, end = text.index("["), text.rindex("]") + 1
    return json.loads(text[start:end])


def optimise(path):
    im = Image.open(path).convert("RGBA")
    im.thumbnail((MAX_PX, MAX_PX), Image.LANCZOS)
    flat = Image.new("RGB", im.size, (255, 255, 255))     # les signes ont un fond blanc
    flat.paste(im, mask=im.split()[3])
    buf = io.BytesIO()
    flat.save(buf, "WEBP", quality=WEBP_QUALITY, method=6)
    return buf.getvalue()


def main():
    if not SRC_JSON.exists():
        sys.exit(f"source absente : {SRC_JSON.relative_to(ROOT)}")
    source = json.loads(SRC_JSON.read_text(encoding="utf-8"))
    db = load_db()
    # cle d'identite = enonce + image : "What does this sign mean?" revient 41
    # fois dans le livre avec 41 panneaux differents, ce sont bien 41 questions.
    known = {(q["q"]["en"].strip(), q.get("img")) for q in db}

    added, images, skipped_missing = [], {}, 0
    for q in source:
        stem = q.get("image") or (q.get("images") or [None])[0]
        # les 5 questions dont les REPONSES sont des images demandent des panneaux
        # illustres sur le portique : hors perimetre ici.
        if not stem or q.get("answerType") == "image":
            continue
        if not complete(q):
            continue
        path = SRC_IMGS / stem
        if not path.exists():
            skipped_missing += 1
            continue
        key = pathlib.Path(stem).stem
        if (q["question"]["en"].strip(), key) in known:
            continue
        added.append({
            "q": {l: q["question"][l] for l in ("en", "fr", "rw")},
            "a": {l: q["answers"][l] for l in ("en", "fr", "rw")},
            "c": q["correctAnswer"],
            "img": key,
        })
        known.add((q["question"]["en"].strip(), key))

    merged = db + added
    # On reencode TOUTES les images referencees par la base finale : sinon une
    # relance partielle laisserait des questions sans illustration.
    for entry in merged:
        key = entry.get("img")
        if not key or key in images:
            continue
        path = SRC_IMGS / (key + ".png")
        if path.exists():
            images[key] = base64.b64encode(optimise(path)).decode("ascii")
        else:
            skipped_missing += 1

    OUT_IMGS.parent.mkdir(parents=True, exist_ok=True)
    payload = ",\n".join('%s:"data:image/webp;base64,%s"' % (k, v) for k, v in sorted(images.items()))
    OUT_IMGS.write_text(
        "/* images des questions du livre officiel (WebP %dpx, base64) */\n"
        "const QUESTION_IMAGES={\n%s\n};\n" % (MAX_PX, payload),
        encoding="utf-8")

    DB_FILE.write_text(
        "const QUESTIONS_DB=" + json.dumps(merged, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")

    print("questions illustrees ajoutees : %d" % len(added))
    print("images embarquees            : %d  (%d KB en base64)"
          % (len(images), sum(len(v) for v in images.values()) // 1024))
    if skipped_missing:
        print("images introuvables ignorees : %d" % skipped_missing)
    print("base de questions            : %d -> %d" % (len(db), len(merged)))

    # corrections manuelles des images (decoupage du PDF imparfait) : sans
    # cette relance, un nouvel import les effacerait
    import corriger_images_questions
    corriger_images_questions.appliquer()


if __name__ == "__main__":
    main()
