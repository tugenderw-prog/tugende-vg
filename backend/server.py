#!/usr/bin/env python3
"""Serveur de developpement local pour TUGENDE.

IMPORTANT : le jeu n'a PAS besoin de ce serveur pour fonctionner. dist/TUGENDE.html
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

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Port : argument explicite > variable PORT (fournie par le lanceur) > 8000.
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", 8000))


class Handler(http.server.SimpleHTTPRequestHandler):
    """Sert le projet, sans cache, avec / qui pointe sur le jeu."""

    def end_headers(self):
        # Sans cela le navigateur garde l'ancien build en cache.
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        super().end_headers()

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.path = "/dist/TUGENDE.html"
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
    with socketserver.TCPServer(("", PORT), handler) as httpd:
        url = f"http://localhost:{PORT}/"
        # flush explicite : VS Code detecte que la tache de fond est prete en
        # lisant cette banniere. Sans flush, stdout est bufferise quand la
        # sortie n'est pas un terminal et la tache parait bloquee.
        print(f"TUGENDE sert depuis {ROOT}", flush=True)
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
