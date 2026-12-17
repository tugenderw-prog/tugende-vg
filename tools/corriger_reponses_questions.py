#!/usr/bin/env python3
"""Applique assets/questions/corrections_reponses.json a la base de questions.

Le jeu tire chaque option comme un triplet en/fr/rw de meme indice, avec un
seul indice de bonne reponse `c`. Dans le livre officiel, l'ordre des options
change parfois d'une langue a l'autre : la bonne reponse du jeu etait alors
fausse dans cette langue (ex. « 100 m » en anglais au lieu de « 50 m »).

Ce script :
  - « reordonner » : remet les options de la langue fautive dans l'ordre des
    deux autres langues. Les textes ne changent pas, seul leur ordre change ;
  - « bonne_reponse » : change l'indice `c` quand le livre marque une autre
    option dans les trois langues ;
  - « textes » : corrections de texte validees une a une par l'utilisateur
    (restes d'extraction du PDF, traduction contraire aux deux autres
    langues). L'anglais entre dans l'identifiant de la question : une
    correction anglaise exige « garder_id », qui fige l'ancien identifiant
    dans le champ idStable (lu par qidOf).

Les questions sont reperees par leur identifiant (meme calcul que qidOf du
jeu), jamais par leur position dans la liste. L'identifiant ne depend ni de
l'ordre des options (triees) ni de `c` : le carnet d'erreurs reste valable.

Idempotent : une correction deja appliquee est ignoree ; un etat inattendu
arrete le script sans rien ecrire.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CORR = ROOT / "assets/questions/corrections_reponses.json"
DB_FILE = ROOT / "frontend/data/questions_db.js"


def utf16(s):
    """Unites UTF-16, comme les chaines JavaScript."""
    b = s.encode("utf-16-le")
    return [int.from_bytes(b[i:i + 2], "little") for i in range(0, len(b), 2)]


def qid(q):
    """Meme calcul que qidOf() dans dutware_game.js (FNV-1a 32 bits, base 36)."""
    if q.get("idStable"):
        return q["idStable"]
    t = q["q"].get("en") or q["q"].get("fr") or ""
    opts = "\u0001".join(sorted(q["a"]["en"], key=utf16))
    cle = t + "\u0000" + (q.get("img") or "") + "\u0000" + opts
    h = 2166136261
    for u in utf16(cle):
        h = ((h ^ u) * 16777619) & 0xFFFFFFFF
    chiffres = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while True:
        h, r = divmod(h, 36)
        s = chiffres[r] + s
        if not h:
            return s


def appliquer():
    corr = json.loads(CORR.read_text(encoding="utf-8"))
    text = DB_FILE.read_text(encoding="utf-8")
    db = json.loads(text[text.index("["):text.rindex("]") + 1])
    par_id = {}
    for q in db:
        par_id.setdefault(qid(q), []).append(q)

    def trouver(i):
        cibles = par_id.get(i)
        if not cibles or len(cibles) != 1:
            raise SystemExit("identifiant introuvable ou ambigu : " + i)
        return cibles[0]

    faits = deja = 0
    for r in corr["reordonner"]:
        q = trouver(r["id"])
        opts = q["a"][r["langue"]]
        if opts == r["apres"]:
            deja += 1
            continue
        if opts != r["avant"] or sorted(r["avant"]) != sorted(r["apres"]):
            raise SystemExit("etat inattendu : " + r["id"] + " " + r["langue"])
        q["a"][r["langue"]] = list(r["apres"])
        if q["a"][r["langue"]][q["c"]] != r["bonne"]:
            raise SystemExit("bonne reponse inattendue : " + r["id"])
        faits += 1
    for r in corr["bonne_reponse"]:
        q = trouver(r["id"])
        if q["c"] == r["apres"]:
            deja += 1
            continue
        if q["c"] != r["avant"] or q["a"]["en"][r["apres"]] != r["bonne_en"]:
            raise SystemExit("etat inattendu : " + r["id"])
        q["c"] = r["apres"]
        faits += 1

    for r in corr.get("textes", []):
        q = trouver(r["id"])
        if r["langue"] == "en":
            # l'anglais entre dans l'identifiant : on le fige d'abord (idStable)
            if not r.get("garder_id"):
                raise SystemExit("texte anglais sans garder_id : " + r["id"])
            q.setdefault("idStable", r["id"])
        if r["champ"] == "q":
            conteneur, cle = q["q"], r["langue"]
        else:
            conteneur, cle = q["a"][r["langue"]], r["indice"]
        if conteneur[cle] == r["apres"]:
            deja += 1
            continue
        if conteneur[cle] != r["avant"]:
            raise SystemExit("etat inattendu : " + r["id"] + " " + r["langue"])
        conteneur[cle] = r["apres"]
        faits += 1

    if faits:
        DB_FILE.write_text(
            "const QUESTIONS_DB=" + json.dumps(db, ensure_ascii=False, separators=(",", ":")) + ";\n",
            encoding="utf-8")
    print(f"{faits} correction(s) appliquee(s), {deja} deja en place")


if __name__ == "__main__":
    appliquer()
