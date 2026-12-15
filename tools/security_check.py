#!/usr/bin/env python3
"""Controle de securite automatise de DUTWARE!

    python3 tools/security_check.py            # tout
    python3 tools/security_check.py --offline  # sans reseau (scan des secrets)

Echoue (code 1) des qu'un controle echoue. A lancer avant chaque mise en
ligne, et apres toute modification de la base Supabase.

1. Secrets : aucune cle secrete dans les fichiers suivis par git ni dans
   le site construit (dist/web).
2. Supabase, avec la SEULE cle publique (celle que tout le monde voit dans
   le navigateur) : chaque table, vue et fonction exposee doit refuser la
   lecture comme l'ecriture, ou ne renvoyer aucune ligne. Le stockage ne
   doit lister aucun bucket prive.
3. Site en ligne : en-tetes de securite presents, http:// redirige vers
   https://, fichiers sensibles introuvables (404).

La cle publique ci-dessous est publique PAR CONCEPTION (elle finit dans le
navigateur de chaque joueur) : elle n'est pas un secret. La cle service_role
ne doit JAMAIS apparaitre ici ni nulle part dans le depot.
"""
import json
import pathlib
import re
import ssl
import subprocess
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent

sys.path.insert(0, str(ROOT / "tools"))
import public_config  # noqa: E402
_CONF = public_config.charger()
SITE = _CONF["siteUrl"]
SUPABASE_URL = _CONF["supabaseUrl"]
PUBLIC_KEY = _CONF["supabasePublishableKey"]

# Motifs de cles qui ne doivent jamais etre versionnees ni publiees.
SECRET_PATTERNS = [
    (r"sb_secret_[A-Za-z0-9_-]{10,}", "cle secrete Supabase"),
    (r"eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS", "cle service_role Supabase"),
    (r"sk_live_[A-Za-z0-9]{10,}", "cle Stripe live"),
    (r"FLWSECK[-_][A-Za-z0-9-]{10,}", "cle secrete Flutterwave"),
    (r"sk-ant-[A-Za-z0-9_-]{10,}", "cle Anthropic"),
    (r"sk-[A-Za-z0-9]{32,}", "cle OpenAI"),
    (r"sk_[a-f0-9]{40,}", "cle ElevenLabs"),
    (r"AKIA[0-9A-Z]{16}", "cle AWS"),
    (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "cle privee"),
]
REQUIRED_HEADERS = {
    "strict-transport-security": None,
    "content-security-policy": "frame-ancestors 'none'",
    "x-frame-options": "DENY",
    "x-content-type-options": "nosniff",
    "referrer-policy": None,
    "permissions-policy": None,
}
SENSITIVE_PATHS = ["/.env", "/.env.example", "/.git/config", "/.git/HEAD",
                   "/wrangler.jsonc", "/backend/server.py", "/tools/build_web.py",
                   "/index.html.bak", "/index.js.map", "/sw.js.map",
                   "/supabase/migrations/"]

failures = []
def ok(msg): print(f"  ok    {msg}")
def fail(msg): print(f"  ECHEC {msg}"); failures.append(msg)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None

def _ssl_context():
    """Verification TLS toujours active. Le Python de python.org sur macOS
    n'a pas de certificats racine tant qu'on n'a pas lance « Install
    Certificates.command » : on prend certifi s'il est la, sinon le fichier
    de certificats du systeme."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        pass
    for cafile in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt"):
        if pathlib.Path(cafile).exists():
            return ssl.create_default_context(cafile=cafile)
    return ssl.create_default_context()

_opener = urllib.request.build_opener(NoRedirect,
                                      urllib.request.HTTPSHandler(context=_ssl_context()))

def http(method, url, headers=None, body=None):
    headers = {"User-Agent": "dutware-security-check/1.0", **(headers or {})}
    req = urllib.request.Request(url, method=method, headers=headers,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with _opener.open(req, timeout=20) as r:
            return r.status, dict((k.lower(), v) for k, v in r.headers.items()), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict((k.lower(), v) for k, v in e.headers.items()), e.read()


# --------------------------------------------------------------- 1. secrets
def check_secrets():
    print("1. Secrets")
    files = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True,
                           text=True).stdout.split()
    built = [str(p.relative_to(ROOT)) for p in (ROOT / "dist").rglob("*") if p.is_file()] \
        if (ROOT / "dist").exists() else []
    hits = 0
    for rel in files + built:
        p = ROOT / rel
        if not p.is_file() or p.stat().st_size > 20_000_000:
            continue
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        # Les blocs base64 (musique, images, modeles 3D integres) contiennent
        # forcement des suites qui ressemblent a des cles : on les ignore.
        text = re.sub(r"[A-Za-z0-9+/=]{300,}", " ", text)
        for pat, label in SECRET_PATTERNS:
            if re.search(pat, text):
                fail(f"{label} dans {rel}")
                hits += 1
    if not hits:
        ok(f"aucune cle secrete dans {len(files)} fichiers suivis et {len(built)} fichiers construits")
    if ".env" in files:
        fail(".env est suivi par git")
    else:
        ok(".env n'est pas suivi par git")


# --------------------------------------------------------------- 2. supabase
def check_supabase():
    print("2. Supabase avec la seule cle publique")
    h = {"apikey": PUBLIC_KEY, "Authorization": f"Bearer {PUBLIC_KEY}"}
    # Liste des objets exposes : via l'OpenAPI si la cle publique y a acces,
    # sinon (cas normal, refuse) via la liste versionnee ci-dessous.
    st, _, body = http("GET", f"{SUPABASE_URL}/rest/v1/", h)
    names = []
    if st == 200:
        spec = json.loads(body or b"{}")
        names = sorted({p.strip("/").split("?")[0] for p in spec.get("paths", {}) if p != "/"})
        fail(f"le schema de l'API est lisible avec la cle publique ({len(names)} objets)")
    else:
        ok(f"schema de l'API non lisible avec la cle publique ({st})")
    names = sorted(set(names) | set(known_tables()))
    if not names:
        ok("aucune table connue a tester (base vide)")
    for name in names:
        if name.startswith("rpc/"):
            st, _, body = http("POST", f"{SUPABASE_URL}/rest/v1/{name}",
                               {**h, "Content-Type": "application/json"}, {})
            if st < 300 and body.strip() not in (b"", b"null", b"[]"):
                fail(f"fonction {name} repond des donnees a la cle publique")
            else:
                ok(f"{name} : {st}")
            continue
        st, _, body = http("GET", f"{SUPABASE_URL}/rest/v1/{name}?select=*&limit=1", h)
        if st == 200 and body.strip() != b"[]":
            fail(f"table {name} LISIBLE avec la cle publique")
        else:
            ok(f"lecture {name} : {st} {body[:2].decode(errors='ignore')}")
        st, _, body = http("POST", f"{SUPABASE_URL}/rest/v1/{name}",
                           {**h, "Content-Type": "application/json", "Prefer": "return=minimal"},
                           {})
        if st in (200, 201, 204):
            fail(f"table {name} ACCEPTE une ecriture avec la cle publique")
        else:
            ok(f"ecriture {name} refusee : {st}")
    st, _, body = http("GET", f"{SUPABASE_URL}/storage/v1/bucket", h)
    buckets = json.loads(body or b"[]") if st == 200 else []
    private = [b["id"] for b in buckets if not b.get("public")]
    if private:
        fail(f"buckets prives visibles avec la cle publique : {private}")
    else:
        ok(f"stockage : {len(buckets)} bucket(s) visible(s), aucun prive")


def known_tables():
    """Tables declarees dans les migrations : on les teste meme si l'API
    refuse (a raison) de lister son schema."""
    names = set()
    for f in (ROOT / "supabase" / "migrations").glob("*.sql"):
        sql = f.read_text(encoding="utf-8")
        # sans commentaires ni textes entre apostrophes ('CREATE TABLE AS'…)
        sql = re.sub(r"--[^\n]*", " ", sql)
        sql = re.sub(r"'(?:[^']|'')*'", "''", sql)
        for m in re.finditer(r"create\s+(?:table|view)\s+(?:if\s+not\s+exists\s+)?(?:public\.)?\"?([a-z_][a-z0-9_]*)",
                             sql, re.I):
            names.add(m.group(1))
        for m in re.finditer(r"create\s+(?:or\s+replace\s+)?function\s+(?:public\.)([a-z_][a-z0-9_]*)",
                             sql, re.I):
            names.add("rpc/" + m.group(1))
        for m in re.finditer(r"drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)", sql, re.I):
            names.discard(m.group(1))
    return names


# --------------------------------------------------------------- 3. site
def check_site():
    print(f"3. Site en ligne ({SITE})")
    st, hd, _ = http("GET", SITE + "/")
    if st != 200:
        fail(f"page d'accueil : {st}")
    for name, must in REQUIRED_HEADERS.items():
        v = hd.get(name)
        if not v:
            fail(f"en-tete manquant : {name}")
        elif must and must not in v:
            fail(f"en-tete {name} sans « {must} »")
        else:
            ok(f"{name}")
    insecure = SITE.replace("https://", "http://", 1)
    st, hd, _ = http("GET", insecure + "/")
    if st in (301, 308) and hd.get("location", "").startswith("https://"):
        ok(f"http:// redirige vers https:// ({st})")
    else:
        fail(f"http:// ne redirige pas vers https:// ({st})")
    for p in SENSITIVE_PATHS:
        st, _, _ = http("GET", SITE + p)
        if st == 200:
            fail(f"{p} est accessible")
        else:
            ok(f"{p} : {st}")


if __name__ == "__main__":
    check_secrets()
    if "--offline" not in sys.argv:
        check_supabase()
        check_site()
    print()
    if failures:
        print(f"{len(failures)} controle(s) en echec.")
        sys.exit(1)
    print("Tous les controles sont passes.")
