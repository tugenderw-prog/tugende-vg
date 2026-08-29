#!/usr/bin/env python3
"""Embarque les sons du moteur dans le jeu (fichier unique, hors ligne).

Source  : assets/audio/car/*.mp3
Produit : frontend/generated/car_audio_b64.js

Chaque fichier present est reencode en AAC mono (leger) puis converti en base64.
Les fichiers absents sont simplement omis : le jeu se rabat sur son moteur de
synthese pour ces sons-la, sans jamais planter.
"""
import base64
import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets/audio/car"
OUT = ROOT / "frontend/generated/car_audio_b64.js"
NAMES = ["engine_start", "engine_idle", "engine_low", "engine_medium",
         "engine_high", "engine_stop", "gear_shift", "brake", "horn"]
BITRATE = 64000


def encode(src, dst):
    """AAC mono via afconvert (macOS). Sinon on garde le fichier tel quel."""
    if not shutil.which("afconvert"):
        return None
    cmd = ["afconvert", "-f", "m4af", "-d", "aac", "-b", str(BITRATE), "-c", "1",
           str(src), str(dst)]
    if subprocess.run(cmd, capture_output=True).returncode != 0 or not dst.exists():
        return None
    return dst


def main():
    SRC.mkdir(parents=True, exist_ok=True)
    entries, total, found = [], 0, 0
    with tempfile.TemporaryDirectory() as tmp:
        for name in NAMES:
            path = next((SRC / f"{name}{e}" for e in (".mp3", ".wav", ".m4a", ".ogg")
                         if (SRC / f"{name}{e}").exists()), None)
            if not path:
                print(f"  absent  : {name}")
                continue
            found += 1
            enc = encode(path, pathlib.Path(tmp) / f"{name}.m4a")
            data = enc.read_bytes() if enc else path.read_bytes()
            mime = "audio/mp4" if enc else "audio/mpeg"
            b64 = base64.b64encode(data).decode("ascii")
            total += len(b64)
            entries.append(f'{name}:"data:{mime};base64,{b64}"')
            print(f"  OK      : {name}  ({len(data)//1024} KB)")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("/* sons du moteur embarques (vide = moteur de synthese) */\n"
                   "const CAR_AUDIO={" + ",\n".join(entries) + "};\n", encoding="utf-8")
    print(f"\n{found}/{len(NAMES)} son(s) embarque(s) — {total//1024} KB en base64")
    if not found:
        print("Aucun fichier : deposez-les dans assets/audio/car/ "
              "(voir LISEZMOI.txt), puis relancez.")


if __name__ == "__main__":
    main()
