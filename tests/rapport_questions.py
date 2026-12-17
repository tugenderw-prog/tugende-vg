#!/usr/bin/env python3
"""Rapport du banc d'essai des questions.

Lit les CSV de tests/resultats/ (un par taille d'ecran x langue) et les
constats de la comparaison au livre (tests/livre/constats_livre.json), puis
ecrit dans tests/resultats/rapport/ :
  - rapport_questions.csv : route, question, langue, appareil, PASS/FAIL,
    probleme (une ligne par combinaison qui peut apparaitre dans le jeu) ;
  - reponses_a_verifier.csv : bonnes reponses du jeu contraires au livre ;
  - resume.txt : totaux testes / reussis / en echec / NON testes.
Les combinaisons attendues qui n'ont pas ete jouees sont ecrites
« NON TESTE », jamais comptees comme reussies.
"""
import csv
import collections
import json
import pathlib

ICI = pathlib.Path(__file__).resolve().parent
RES = ICI / "resultats"
OUT = RES / "rapport"
APPAREILS = {"telephone": "390x844", "paysage": "844x390", "ordinateur": "1440x900"}
LANGUES = ["rw", "fr", "en"]
ROUTES = 39


def lire_csv(f):
    with open(f, encoding="utf-8") as h:
        return list(csv.DictReader(h))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    constats = json.loads((ICI / "livre/constats_livre.json").read_text(encoding="utf-8"))
    par_id = collections.defaultdict(list)
    for c in constats:
        par_id[(c["id"], c["langue"])].append(c)

    lignes = []
    fins = []
    vues = set()
    for nom, dev in APPAREILS.items():
        for l in LANGUES:
            f = RES / ("%s_%s.csv" % (nom, l))
            if not f.exists():
                continue
            for r in lire_csv(f):
                if r["qid"] == "FIN":
                    fins.append(r)
                    continue
                cle = (r["route"], r["num"], r["lang"], r["device"], r["mode"])
                if cle in vues:            # route rejouee apres une reprise : on garde la premiere
                    continue
                vues.add(cle)
                pb = [p for p in r["probleme"].split(" | ") if p]
                # comparaison au livre : bonne reponse fausse dans cette langue
                for c in par_id.get((r["qid"], r["lang"]), []):
                    if c.get("statut") == "corrige":
                        continue
                    if c["type"].startswith("bonne reponse fausse"):
                        pb.append("[livre n°%s] bonne reponse du jeu « %s » ; le livre marque « %s »"
                                  % (c["livre_num"], c["jeu_bonne"], c["livre_bonne"]))
                    elif c["type"].startswith("texte"):
                        pb.append("[livre] " + c["type"])
                lignes.append({"route": r["route"], "question_id": r["qid"], "numero": r["num"],
                               "langue": r["lang"], "appareil": r["device"], "mode": r["mode"],
                               "resultat": "FAIL" if pb else "PASS", "probleme": " | ".join(pb),
                               "texte": r["texte"], "police_portique_px": r["portique_px"],
                               "police_bandeau_px": r.get("bandeau_px", "")})

    # combinaisons attendues jamais jouees
    jouees = {(x["route"], x["langue"], x["appareil"]) for x in lignes if x["mode"] in ("journey", "tutoriel")}
    for nom, dev in APPAREILS.items():
        for l in LANGUES:
            attendues = [("tutoriel", 2)] + [(str(n), 10) for n in range(1, ROUTES + 1)]
            for route, nq in attendues:
                if (route, l, dev) not in jouees:
                    for k in range(1, nq + 1):
                        lignes.append({"route": route, "question_id": "", "numero": k, "langue": l,
                                       "appareil": dev, "mode": "tutoriel" if route == "tutoriel" else "journey",
                                       "resultat": "NON TESTE", "probleme": "route non jouee", "texte": "",
                                       "police_portique_px": "", "police_bandeau_px": ""})

    def tri(x):
        r = x["route"]
        return (0 if r == "tutoriel" else 1 if r.isdigit() else 2, int(r) if r.isdigit() else 0, r,
                int(x["numero"] or 0), x["langue"], x["appareil"])
    lignes.sort(key=tri)
    champs = ["route", "question_id", "numero", "langue", "appareil", "mode", "resultat", "probleme", "texte",
              "police_portique_px", "police_bandeau_px"]
    with open(OUT / "rapport_questions.csv", "w", encoding="utf-8", newline="") as h:
        w = csv.DictWriter(h, fieldnames=champs)
        w.writeheader()
        w.writerows(lignes)
    with open(OUT / "fins_de_partie.csv", "w", encoding="utf-8", newline="") as h:
        w = csv.DictWriter(h, fieldnames=list(fins[0].keys()) if fins else ["route"])
        w.writeheader()
        w.writerows(fins)
    with open(OUT / "reponses_a_verifier.csv", "w", encoding="utf-8", newline="") as h:
        cs = ["id", "langue", "type", "statut", "livre_num", "livre_page", "enonce", "jeu_indice", "jeu_bonne",
              "livre_bonne", "option_du_jeu_conforme_au_livre", "note"]
        w = csv.DictWriter(h, fieldnames=cs, extrasaction="ignore")
        w.writeheader()
        w.writerows(constats)

    # resume
    jeu = [x for x in lignes if x["mode"] in ("journey", "tutoriel")]
    autres = [x for x in lignes if x["mode"] not in ("journey", "tutoriel")]
    c = collections.Counter(x["resultat"] for x in jeu)
    types = collections.Counter()
    for x in jeu:
        for p in x["probleme"].split(" | "):
            if p:
                types[p.split(" (")[0].split(" : ")[0].split(" « ")[0][:70]] += 1
    parapp = collections.defaultdict(collections.Counter)
    for x in jeu:
        parapp[x["appareil"]][x["resultat"]] += 1
    fins_ko = [f for f in fins if f["resultat"] != "PASS"]
    with open(OUT / "resume.txt", "w", encoding="utf-8") as h:
        h.write("Combinaisons route x question x langue x ecran (Voyage + tutoriel) : %d\n" % len(jeu))
        h.write("  testees : %d   reussies : %d   en echec : %d   NON testees : %d\n"
                % (c["PASS"] + c["FAIL"], c["PASS"], c["FAIL"], c["NON TESTE"]))
        for dev, k in parapp.items():
            h.write("  %s : %s\n" % (dev, dict(k)))
        h.write("Fins de partie jouees : %d (en echec : %d)\n" % (len(fins), len(fins_ko)))
        h.write("Autres modes (lignes) : %d\n" % len(autres))
        h.write("\nProblemes les plus frequents :\n")
        for t, n in types.most_common(25):
            h.write("  %5d  %s\n" % (n, t))
    print((OUT / "resume.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
