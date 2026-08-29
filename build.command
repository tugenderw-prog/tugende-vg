#!/bin/bash
# Double-clic : reconstruit les deux livrables.
#   dist/TUGENDE.html  -> fichier unique, hors ligne, par double-clic
#   dist/web/          -> version installable a publier sur le web
cd "$(dirname "$0")" || exit 1
echo "== TUGENDE : reconstruction =="
python3 tools/build.py     || { echo; echo "ECHEC (fichier unique). Fenetre laissee ouverte."; read -n 1 -s; exit 1; }
python3 tools/build_web.py || { echo; echo "ECHEC (version web). Fenetre laissee ouverte.";   read -n 1 -s; exit 1; }
echo
echo "Termine."
echo "  hors ligne : dist/TUGENDE.html"
echo "  a publier  : dist/web/"
sleep 3
