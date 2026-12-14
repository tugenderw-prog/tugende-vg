#!/usr/bin/env python3
"""Embarque la musique de fond dans le jeu (fichier unique, hors ligne).

Source  : assets/audio/dutware_drive.mp3
Produit : frontend/generated/music_b64.js

Le MP3 d'origine (stereo 186 kbps, 6 Mo) est reencode en AAC mono 64 kbps :
c'est une nappe d'ambiance jouee en boucle a faible volume, la stereo et le
haut debit n'y apportent rien d'audible, et cela evite d'alourdir le fichier
livre de 8 Mo en base64.
"""
import base64
import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/audio/dutware_drive.mp3"
OUT = ROOT / "frontend/generated/music_b64.js"
BITRATE = 64000            # mono : suffisant pour une musique de fond
CHANNELS = 1


def encode(src, dst):
    """AAC via afconvert (fourni avec macOS) ; a defaut on garde le MP3 tel quel."""
    if not shutil.which("afconvert"):
        return None
    cmd = ["afconvert", "-f", "m4af", "-d", "aac",
           "-b", str(BITRATE), "-c", str(CHANNELS), str(src), str(dst)]
    if subprocess.run(cmd, capture_output=True).returncode != 0 or not dst.exists():
        return None
    return dst


def main():
    if not SRC.exists():
        sys.exit(f"source absente : {SRC.relative_to(ROOT)}")
    with tempfile.TemporaryDirectory() as tmp:
        enc = encode(SRC, pathlib.Path(tmp) / "music.m4a")
        if enc:
            data, mime, note = enc.read_bytes(), "audio/mp4", f"AAC {BITRATE // 1000}kbps mono"
        else:
            data, mime, note = SRC.read_bytes(), "audio/mpeg", "MP3 d'origine (afconvert indisponible)"
        b64 = base64.b64encode(data).decode("ascii")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        f"/* musique de fond — {note} */\n"
        f'const MUSIC_SRC="data:{mime};base64,{b64}";\n', encoding="utf-8")
    print(f"musique embarquee : {note}")
    print(f"  source {SRC.stat().st_size // 1024} KB -> {len(data) // 1024} KB "
          f"-> {len(b64) // 1024} KB en base64")


if __name__ == "__main__":
    main()
