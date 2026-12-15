#!/usr/bin/env python3
"""Applique assets/questions/corrections_images.json a la base de questions.

Le decoupage automatique du PDF officiel a produit des images fausses :
image de la question voisine, bloc de texte (reponses en kinyarwanda) a la
place du panneau, ou bonne photo avec du texte colle dessous.

Ce script :
  - pose `imgv` (image AFFICHEE) sur les questions corrigees. Le champ `img`
    n'est jamais modifie : il entre dans l'identite de la question (qidOf),
    le carnet d'erreurs des joueurs resterait sinon orphelin ;
  - pose `masque: true` sur les questions inutilisables sans image correcte
    (retirees du jeu, conservees dans la base) ;
  - recadre les images a partir des PNG d'origine (WebP 160 px, comme
    import_question_images.py) et retire du fichier d'images celles que plus
    aucune question n'affiche.

Idempotent : chaque relance repart des champs d'origine.
"""
import base64
import io
import json
import pathlib
import re

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
CORR = ROOT / "assets/questions/corrections_images.json"
SRC_IMGS = ROOT / "assets/questions/images"
OUT_IMGS = ROOT / "frontend/generated/question_images_b64.js"
DB_FILE = ROOT / "frontend/data/questions_db.js"

MAX_PX = 160
WEBP_QUALITY = 82


def optimise(im):
    """Meme traitement que import_question_images.optimise, depuis une image."""
    im = im.convert("RGBA")
    im.thumbnail((MAX_PX, MAX_PX), Image.LANCZOS)
    flat = Image.new("RGB", im.size, (255, 255, 255))
    flat.paste(im, mask=im.split()[3])
    buf = io.BytesIO()
    flat.save(buf, "WEBP", quality=WEBP_QUALITY, method=6)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def charger_base():
    text = DB_FILE.read_text(encoding="utf-8")
    return json.loads(text[text.index("["):text.rindex("]") + 1])


def charger_images():
    text = OUT_IMGS.read_text(encoding="utf-8")
    return dict(re.findall(r'^(q\w+):"data:image/webp;base64,([^"]+)"', text, re.M))


def appliquer():
    corr = json.loads(CORR.read_text(encoding="utf-8"))
    db = charger_base()
    images = charger_images()
    boites = corr["recadrage"]["boites"]

    def cle(spec):
        # "q209#" = version recadree de q209
        return spec[:-1] + "c" if spec.endswith("#") else spec

    par_img = {}
    for q in db:
        q.pop("imgv", None)
        q.pop("masque", None)
        if q.get("img"):
            par_img.setdefault(q["img"], []).append(q)

    def poser(img, **champs):
        cibles = par_img.get(img)
        if not cibles:
            raise SystemExit("question introuvable : " + img)
        for q in cibles:
            q.update(champs)

    for k in boites:
        poser(k, imgv=k + "c")
    for k in corr["sans_image"]["questions"]:
        poser(k, imgv=None)
    for k, spec in corr["image_deplacee"]["questions"].items():
        poser(k, imgv=cle(spec))
    for k in corr["masquees"]["questions"]:
        poser(k, masque=True)

    # images reellement affichees
    affichees = set()
    for q in db:
        if q.get("masque"):
            continue
        k = q["imgv"] if "imgv" in q else q.get("img")
        if k:
            affichees.add(k)

    sortie = {}
    for k in sorted(affichees):
        if k.endswith("c") and k[:-1] in boites:
            src = Image.open(SRC_IMGS / (k[:-1] + ".png")).crop(tuple(boites[k[:-1]]))
            sortie[k] = optimise(src)
        elif k in images:
            sortie[k] = images[k]
        else:
            sortie[k] = optimise(Image.open(SRC_IMGS / (k + ".png")))

    payload = ",\n".join('%s:"data:image/webp;base64,%s"' % (k, v) for k, v in sorted(sortie.items()))
    OUT_IMGS.write_text(
        "/* images des questions du livre officiel (WebP %dpx, base64) */\n"
        "const QUESTION_IMAGES={\n%s\n};\n" % (MAX_PX, payload),
        encoding="utf-8")
    DB_FILE.write_text(
        "const QUESTIONS_DB=" + json.dumps(db, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")

    masquees = sum(1 for q in db if q.get("masque"))
    print("questions masquees : %d / %d" % (masquees, len(db)))
    print("images affichees   : %d (etaient %d)" % (len(sortie), len(images)))


if __name__ == "__main__":
    appliquer()
