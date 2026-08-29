#!/usr/bin/env python3
"""Embarque les repliques de Kaze dans le jeu (fichier unique, hors ligne).

Source  : assets/audio/voice/*.mp3   (produits par tools/generate_voice.py)
Produit : frontend/generated/voice_b64.js

Les MP3 d'ElevenLabs sont en 128 kbps stereo ; une voix parlee mono a 48 kbps
est indiscernable a l'oreille et divise le poids par pres de trois.
"""
import base64
import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/audio/voice"
OUT = ROOT / "frontend/generated/voice_b64.js"
BITRATE = 48000


def encode(src, dst):
    if not shutil.which("afconvert"):
        return None
    cmd = ["afconvert", "-f", "m4af", "-d", "aac", "-b", str(BITRATE), "-c", "1",
           str(src), str(dst)]
    if subprocess.run(cmd, capture_output=True).returncode != 0 or not dst.exists():
        return None
    return dst


def main():
    if not SRC.exists():
        sys.exit("aucun clip : lancez d'abord tools/generate_voice.py")
    clips = sorted(p for p in SRC.glob("*.mp3") if not p.name.startswith("test_"))
    if not clips:
        sys.exit("aucun clip a embarquer")
    entries, total_in, total_out = [], 0, 0
    with tempfile.TemporaryDirectory() as tmp:
        for p in clips:
            enc = encode(p, pathlib.Path(tmp) / (p.stem + ".m4a"))
            data = enc.read_bytes() if enc else p.read_bytes()
            mime = "audio/mp4" if enc else "audio/mpeg"
            b64 = base64.b64encode(data).decode("ascii")
            total_in += p.stat().st_size
            total_out += len(b64)
            entries.append(f'{p.stem}:"data:{mime};base64,{b64}"')
            print(f"  {p.stem:16} {p.stat().st_size//1024:3} KB -> {len(data)//1024:3} KB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("/* repliques de Kaze (ElevenLabs, AAC mono, base64) */\n"
                   "const VOICE_CLIPS={" + ",\n".join(entries) + "};\n", encoding="utf-8")
    print(f"\n{len(clips)} clips : {total_in//1024} KB -> {total_out//1024} KB en base64")


if __name__ == "__main__":
    main()
