#!/usr/bin/env python3
"""Sert dist/test en local, avec les memes en-tetes que la production
(deploy/cloudflare/_headers, dont la politique de securite du contenu).

Usage :  python3 tests/serveur_test.py [port]     (8801 par defaut)
"""
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "dist/test"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8801

entetes = []
bloc = None
for ligne in (ROOT / "_headers").read_text().splitlines():
    if not ligne.strip() or ligne.lstrip().startswith("#"):
        continue
    if not ligne.startswith((" ", "\t")):
        bloc = ligne.strip()
        continue
    if bloc == "/*" and ":" in ligne:
        k, v = ligne.strip().split(":", 1)
        if k.lower() not in ("strict-transport-security", "cache-control"):
            entetes.append((k, v.strip()))


class Gestion(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def end_headers(self):
        for k, v in entetes:
            self.send_header(k, v)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Gestion).serve_forever()
