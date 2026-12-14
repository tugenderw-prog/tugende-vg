#!/usr/bin/env python3
"""Serveur de developpement local pour DUTWARE.

IMPORTANT : le jeu n'a PAS besoin de ce serveur pour fonctionner. dist/DUTWARE.html
est autonome et se lance par double-clic, hors ligne. Ce serveur sert uniquement
au developpement :

  - rechargement propre sans cache (evite de devoir faire Cmd+Shift+R),
  - console et outils reseau du navigateur dans des conditions normales (http://),
  - point de depart si un vrai backend devient necessaire un jour
    (synchronisation des scores, comptes joueurs, statistiques...).

Usage :  python3 backend/server.py  [port]        (ou PORT=xxxx python3 backend/server.py)
"""
import functools
import http.server
import os
import pathlib
import socketserver
import sys
import webbrowser

import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Port : argument explicite > variable PORT (fournie par le lanceur) > 8000.
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", 8000))
# SECURITE : ecoute sur la boucle locale uniquement. Auparavant "" = toutes les
# interfaces : n'importe quel appareil du meme Wi-Fi pouvait telecharger les
# fichiers du projet. Pour tester sur un telephone du reseau local, lancer
# explicitement avec HOST=0.0.0.0 (les fichiers sensibles restent refuses).
HOST = os.environ.get("HOST", "127.0.0.1")

# Dossiers du projet qui n'ont rien a faire dans un navigateur.
DOSSIERS_INTERDITS = {"backend", "tools", "docs", "deploy"}


def chemin_interdit(url_path):
    """True si l'URL vise un fichier sensible : tout element commencant par
    un point (.env, .git/, .claude/, .vscode/, .DS_Store...), un dossier
    d'outillage, ou un lanceur .command. Le decodage %xx est fait AVANT le
    test, sinon /%2Eenv contournerait le filtre."""
    chemin = urllib.parse.unquote(urllib.parse.urlsplit(url_path).path)
    parties = [p for p in chemin.replace("\\", "/").split("/") if p]
    if any(p.startswith(".") for p in parties):
        return True
    if parties and parties[0] in DOSSIERS_INTERDITS:
        return True
    return bool(parties) and parties[-1].endswith((".command", ".py", ".env"))


class Handler(http.server.SimpleHTTPRequestHandler):
    """Sert le projet, sans cache, avec / qui pointe sur le jeu."""

    def list_directory(self, path):
        # Pas d'index de dossier : il revelait l'arborescence du projet.
        self.send_error(404)
        return None

    def end_headers(self):
        # Sans cela le navigateur garde l'ancien build en cache.
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def send_head(self):
        # Point de passage commun a GET et HEAD : le filtre couvre les deux.
        if chemin_interdit(self.path):
            self.send_error(404)
            return None
        return super().send_head()

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.path = "/dist/DUTWARE.html"
        if self.path == "/favicon.ico":          # evite un 404 a chaque chargement
            self.send_response(204)
            self.end_headers()
            return
        return super().do_GET()

    def log_message(self, fmt, *args):
        # Journal allege : on ne veut pas une ligne par asset.
        if "200" not in (args[1] if len(args) > 1 else ""):
            super().log_message(fmt, *args)


def main():
    handler = functools.partial(Handler, directory=str(ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer((HOST, PORT), handler) as httpd:
        url = f"http://localhost:{PORT}/"
        if HOST not in ("127.0.0.1", "localhost", "::1"):
            print(f"ATTENTION : serveur visible sur le reseau local ({HOST})", flush=True)
        # flush explicite : VS Code detecte que la tache de fond est prete en
        # lisant cette banniere. Sans flush, stdout est bufferise quand la
        # sortie n'est pas un terminal et la tache parait bloquee.
        print(f"DUTWARE sert depuis {ROOT}", flush=True)
        print(f"  jeu      : {url}", flush=True)
        print(f"  arreter  : Ctrl+C", flush=True)
        try:
            webbrowser.open(url)
        except Exception:
            pass
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nserveur arrete")


if __name__ == "__main__":
    main()
