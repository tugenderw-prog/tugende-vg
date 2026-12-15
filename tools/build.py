#!/usr/bin/env python3
"""Assemble dist/DUTWARE.html depuis les sources du frontend.

Le jeu livre est UN SEUL fichier HTML autonome : shell.html sert de gabarit et
chaque bloc /*__NOM__*/ y est remplace par le contenu du fichier source
correspondant. Aucune dependance externe, aucun fetch : le fichier produit se
lance par simple double-clic, hors ligne.
"""
import pathlib

sys_path_tools = pathlib.Path(__file__).resolve().parent
import sys as _sys; _sys.path.insert(0, str(sys_path_tools))
import public_config  # noqa: E402  (valeurs publiques : config/public.json)
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FE   = ROOT / "frontend"
OUT  = ROOT / "dist" / "DUTWARE.html"

# bloc du gabarit  ->  fichier source
PARTS = {
    "/*__CSS__*/":        FE / "css/dutware.css",
    "/*__THREE__*/":      FE / "vendor/three.min.js",
    "/*__GLTFLOADER__*/": FE / "vendor/GLTFLoader.js",
    "/*__ASSETS__*/":     FE / "generated/assets_b64.js",
    "/*__MUSIC__*/":      FE / "generated/music_b64.js",
    "/*__CARSOUNDS__*/":  FE / "generated/car_audio_b64.js",
    "/*__CARAUDIO__*/":   FE / "js/car_audio.js",
    "/*__QIMAGES__*/":    FE / "generated/question_images_b64.js",
    "/*__QUESTIONS__*/":  FE / "data/questions_db.js",
    "/*__SUPABASE__*/":   FE / "js/supabase_client.js",
    "/*__GAME__*/":       FE / "js/dutware_game.js",
}


def main():
    shell_path = FE / "shell.html"
    missing = [p for p in [shell_path, *PARTS.values()] if not p.exists()]
    if missing:
        for p in missing:
            print(f"  MANQUANT : {p.relative_to(ROOT)}", file=sys.stderr)
        sys.exit("build interrompu : sources manquantes")

    out = shell_path.read_text(encoding="utf-8")
    for token, path in PARTS.items():
        if token not in out:
            sys.exit(f"le gabarit shell.html ne contient pas {token}")
        out = out.replace(token, public_config.injecter(path.read_text(encoding="utf-8")))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(out, encoding="utf-8")
    print(f"OK -> {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
