#!/usr/bin/env python3
"""Copie de TEST du jeu : dist/test = dist/web + banc d'essai des questions.

N'est jamais publiee : Cloudflare ne construit que dist/web (tools/build_web.py),
et dist/ n'est pas versionne. Le banc (tests/test_questions.js) n'entre donc
jamais dans la version en ligne.

Usage :  python3 tools/build_web.py && python3 tools/build_test.py
"""
import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB = ROOT / "dist/web"
TEST = ROOT / "dist/test"
FICHIERS = ["test_questions.js", "audit_images.json"]


def main():
    if not (WEB / "index.html").exists():
        sys.exit("dist/web absent : lancer d'abord tools/build_web.py")
    if TEST.exists():
        shutil.rmtree(TEST)
    shutil.copytree(WEB, TEST)
    for nom in FICHIERS:
        src = ROOT / "tests" / nom
        if src.exists():
            shutil.copy(src, TEST / nom)
    index = TEST / "index.html"
    html = index.read_text(encoding="utf-8")
    balise = '<script src="test_questions.js"></script>'
    if "</body>" not in html:
        sys.exit("index.html sans </body>")
    html = html.replace("</body>", balise + "\n</body>", 1)
    index.write_text(html, encoding="utf-8")
    # le service worker mettrait en cache une ancienne copie entre deux essais
    (TEST / "sw.js").write_text("self.addEventListener('install',()=>self.skipWaiting());\n", encoding="utf-8")
    print("copie de test : %s" % TEST.relative_to(ROOT))


if __name__ == "__main__":
    main()
