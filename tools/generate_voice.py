#!/usr/bin/env python3
"""Genere les repliques de l'instructeur Kaze avec ElevenLabs.

Les textes sont ceux du jeu (une seule source de verite : ce fichier reprend
exactement les chaines de I18N). Chaque clip est produit une fois, mis en
cache dans assets/audio/voice/, puis embarque par tools/import_voice.py.

Usage :  python3 tools/generate_voice.py            (ne regenere que le manquant)
         python3 tools/generate_voice.py --force    (tout regenerer)
"""
import argparse
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/audio/voice"
VOICE = "antoni"

# cle_de_clip -> texte prononce
LINES = {
    "kazeIntro_en": "Let's go — stay in your lane, I'll tell you when it matters.",
    "kazeIntro_fr": "Allez, on y va — reste dans ta voie, je te dirai quand ça compte.",
    "kazeEnd_en":   "There is the dome! You drove beautifully.",
    "kazeEnd_fr":   "Voilà le dôme ! Tu as très bien conduit.",
    "kazeLane_en":  "The lane ends ahead — slide left.",
    "kazeLane_fr":  "La voie se termine — glisse à gauche.",
    "timeUp_en":    "Time's up!",
    "timeUp_fr":    "Temps écoulé !",
    "noLives_en":   "No lives left!",
    "noLives_fr":   "Plus de vies !",
    # Encouragements en kinyarwanda : identiques dans les trois langues du jeu.
    "bark_0": "Byiza!",
    "bark_1": "Ni byo!",
    "bark_2": "Komeza neza!",
    "bark_3": "Urashoboye!",
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="regenerer meme si le clip existe")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    made = skipped = 0
    for key, text in LINES.items():
        dst = OUT / f"{key}.mp3"
        if dst.exists() and not a.force:
            skipped += 1
            continue
        # On delegue a l'outil TTS : la cle n'est lue que la-bas.
        cmd = [sys.executable, str(ROOT / "tools/elevenlabs_tts.py"),
               "--text", text, "--voice", VOICE,
               "--out", str(dst.relative_to(ROOT))]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode != 0:
            print(f"  ECHEC {key} : {(r.stdout + r.stderr).strip()[:160]}")
            continue
        made += 1
        print(f"  {key:16} {dst.stat().st_size // 1024:3} KB")
    print(f"\n{made} clip(s) generes, {skipped} deja presents "
          f"({len(LINES)} au total)")


if __name__ == "__main__":
    main()
