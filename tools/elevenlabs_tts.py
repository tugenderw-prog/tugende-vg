#!/usr/bin/env python3
"""Genere une voix off avec ElevenLabs (instructeur Kaze).

La cle est lue depuis .env a l'execution : elle n'apparait ni dans le code, ni
dans les arguments de ligne de commande (donc pas dans la liste des processus),
ni dans les journaux. Le .env est deja ignore par git.

Usage :
    python3 tools/elevenlabs_tts.py --list
    python3 tools/elevenlabs_tts.py --text "Bonjour" --out assets/audio/voice/test.mp3
"""
import argparse
import json
import pathlib
import sys
import ssl
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://api.elevenlabs.io/v1"
# eleven_multilingual_v2 gere le francais (et l'anglais) avec le meme timbre.
MODEL = "eleven_multilingual_v2"
# Voix predefinies ElevenLabs : utilisables sans la permission voices_read
# (lister les voix du compte demande un droit que la cle n'a pas forcement).
PREMADE = {
    "rachel": "21m00Tcm4TlvDq8ikWAM",   # feminine, posee
    "antoni": "ErXwobaYiN019PkySvjV",   # masculine, chaleureuse
    "bella":  "EXAVITQu4vr4xnSDxMaL",   # feminine, douce
    "adam":   "pNInz6obpgDQGcFmaJgB",   # masculine, grave
}
DEFAULT_VOICE = PREMADE["antoni"]


def api_key():
    """Lit ELEVENLABS_API_KEY dans .env sans jamais l'afficher."""
    env = ROOT / ".env"
    if not env.exists():
        sys.exit("fichier .env introuvable a la racine du projet")
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith("ELEVENLABS_API_KEY="):
            key = line.split("=", 1)[1].strip().strip('"').strip("'")
            if not key:
                sys.exit("ELEVENLABS_API_KEY est vide dans .env")
            return key
    sys.exit("ELEVENLABS_API_KEY absente de .env")


def ssl_context():
    """Ce Python n'a pas de magasin de certificats systeme : on prend celui de
    certifi. La verification TLS reste active (aucun contournement)."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


def request(path, key, data=None, raw=False):
    req = urllib.request.Request(f"{API}{path}", data=data)
    req.add_header("xi-api-key", key)               # jamais journalise
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=90, context=ssl_context()) as r:
            return r.read() if raw else json.loads(r.read())
    except urllib.error.HTTPError as e:
        # On affiche le code et le message d'erreur, jamais l'en-tete envoye.
        detail = e.read().decode("utf-8", "replace")[:300]
        sys.exit(f"ElevenLabs a repondu {e.code} : {detail}")
    except urllib.error.URLError as e:
        sys.exit(f"connexion impossible : {e.reason}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", action="store_true", help="lister les voix du compte")
    ap.add_argument("--text", help="texte a synthetiser")
    ap.add_argument("--voice", default=None, help="identifiant de voix")
    ap.add_argument("--out", default="assets/audio/voice/test.mp3")
    a = ap.parse_args()
    key = api_key()

    if a.list:
        voices = request("/voices", key)["voices"]
        print(f"{len(voices)} voix disponibles :")
        for v in voices[:20]:
            labels = v.get("labels") or {}
            desc = ", ".join(f"{k}={x}" for k, x in list(labels.items())[:3])
            print(f"  {v['voice_id']}  {v['name']:<18} {desc}")
        return

    if not a.text:
        sys.exit("rien a dire : passez --text \"...\"")

    voice = PREMADE.get((a.voice or "").lower(), a.voice) or DEFAULT_VOICE

    body = json.dumps({
        "text": a.text,
        "model_id": MODEL,
        "voice_settings": {"stability": 0.45, "similarity_boost": 0.75,
                           "style": 0.15, "use_speaker_boost": True},
    }).encode("utf-8")
    audio = request(f"/text-to-speech/{voice}", key, data=body, raw=True)

    out = ROOT / a.out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(audio)
    print(f"OK  {out.relative_to(ROOT)}  ({len(audio)//1024} KB, voix {voice})")


if __name__ == "__main__":
    main()
