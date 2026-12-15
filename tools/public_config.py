"""Configuration publique de DUTWARE! (config/public.json).

Les builds remplacent ces marqueurs dans le code du jeu et dans les
en-tetes Cloudflare, pour qu'aucune adresse ne soit ecrite en dur :

    __DW_SUPABASE_URL__   __DW_SUPABASE_KEY__   __DW_TURNSTILE_SITEKEY__

Refuse toute valeur qui ressemble a une cle secrete.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FICHIER = ROOT / "config" / "public.json"


def charger():
    c = json.loads(FICHIER.read_text(encoding="utf-8"))
    for k, v in c.items():
        if isinstance(v, str) and re.search(r"sb_secret_|service_role|^re_[A-Za-z0-9]|0x4AAA.{20,}AAAA_", v):
            sys.exit(f"config/public.json : {k} ressemble a une cle SECRETE — refuse")
    if not c.get("supabasePublishableKey", "").startswith("sb_publishable_"):
        sys.exit("config/public.json : supabasePublishableKey doit etre la cle publique sb_publishable_…")
    return c


def injecter(texte, c=None):
    c = c or charger()
    return (texte.replace("__DW_SUPABASE_URL__", c["supabaseUrl"])
                 .replace("__DW_SUPABASE_KEY__", c["supabasePublishableKey"])
                 .replace("__DW_TURNSTILE_SITEKEY__", c.get("turnstileSiteKey", "")))
