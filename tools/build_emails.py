#!/usr/bin/env python3
"""Genere les modeles d'e-mails Supabase de DUTWARE!  (Phase 5)

    python3 tools/build_emails.py            # ecrit supabase/templates/*.html
    python3 tools/build_emails.py --preview  # + dist/emails/*.html (une page par langue)

Un seul modele par e-mail, en trois langues : Supabase passe a chaque modele
les metadonnees du joueur ({{ .Data }}), dont la langue choisie a
l'inscription. Le modele choisit le texte avec des conditions Go :

    {{ if eq (printf "%v" .Data.language) "fr" }} … {{ else if … "rw" }} … {{ else }} … {{ end }}

(printf "%v" : un compte sans langue enregistree ne fait pas echouer
l'envoi, il recoit l'anglais.)

Mise en page : tableaux et styles en ligne, sans image ni police distante,
pour s'afficher pareil dans Gmail, Outlook et les applis mobiles, et pour
ne rien charger depuis un serveur tiers a l'ouverture.

Le kinyarwanda est ecrit dans le registre simple du jeu ; il doit passer par
le meme relecteur natif que le reste avant l'ouverture au public.
"""
import html
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "supabase" / "templates"
PREVIEW = ROOT / "dist" / "emails"

C = dict(paper="#FAF7EF", cream="#F2E9DC", ink="#22303A", soft="#4A5560", muted="#8B7A5E",
         green="#3A7D44", green_deep="#27552F", gold="#F2A93B", line="#E6DCCB")
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

# --------------------------------------------------------------- textes
EMAILS = {
    "confirmation": {
        "subject": "DUTWARE! — Confirm your account · Confirme ton compte · Emeza konti yawe",
        "button_url": "{{ .ConfirmationURL }}",
        "en": dict(
            pre="One tap to activate your DUTWARE! account.",
            title="Confirm your e-mail",
            hello="Hello {name},",
            body="Thanks for creating a DUTWARE! account. Tap the button below to confirm "
                 "your e-mail address — you will come back to the game, signed in, with your "
                 "progress saved online.",
            button="Confirm my account",
            expires="This link works once and expires in 1 hour.",
            fallback="If the button does not work, copy this link into your browser:",
            ignore="You did not create an account? Ignore this e-mail: nothing will happen."),
        "fr": dict(
            pre="Un geste pour activer ton compte DUTWARE!.",
            title="Confirme ton e-mail",
            hello="Bonjour {name},",
            body="Merci d’avoir créé un compte DUTWARE!. Touche le bouton ci-dessous pour "
                 "confirmer ton adresse e-mail : tu reviendras dans le jeu, connecté, avec ta "
                 "progression sauvegardée en ligne.",
            button="Confirmer mon compte",
            expires="Ce lien ne sert qu’une fois et expire dans 1 heure.",
            fallback="Si le bouton ne marche pas, copie ce lien dans ton navigateur :",
            ignore="Tu n’as pas créé de compte ? Ignore cet e-mail : il ne se passera rien."),
        "rw": dict(
            pre="Kanda rimwe ukoreshe konti yawe ya DUTWARE!.",
            title="Emeza imeyili yawe",
            hello="Muraho {name},",
            body="Urakoze gufungura konti ya DUTWARE!. Kanda kuri buto iri hasi kugira ngo "
                 "wemeze aderesi imeyili yawe: uzasubira mu mukino winjiye, iterambere ryawe "
                 "ribitswe kuri interineti.",
            button="Emeza konti yanjye",
            expires="Iri huza rikoreshwa rimwe gusa, rikarangira mu isaha 1.",
            fallback="Niba buto idakora, koporora iri huza uryandike muri mushakisha yawe:",
            ignore="Ntabwo wafunguye konti? Irengagize iyi meyili: nta kizaba."),
    },
    "recovery": {
        "subject": "DUTWARE! — New password · Nouveau mot de passe · Ijambobanga rishya",
        "button_url": "{{ .ConfirmationURL }}",
        "en": dict(
            pre="Choose a new password for your DUTWARE! account.",
            title="Choose a new password",
            hello="Hello {name},",
            body="Someone (hopefully you) asked to reset the password of your DUTWARE! account. "
                 "Tap the button below: the game will open and ask you for a new password.",
            button="Choose a new password",
            expires="This link works once and expires in 1 hour.",
            fallback="If the button does not work, copy this link into your browser:",
            ignore="You did not ask for this? Ignore this e-mail: your password stays the same."),
        "fr": dict(
            pre="Choisis un nouveau mot de passe pour ton compte DUTWARE!.",
            title="Choisis un nouveau mot de passe",
            hello="Bonjour {name},",
            body="Quelqu’un (toi, normalement) a demandé à réinitialiser le mot de passe de ton "
                 "compte DUTWARE!. Touche le bouton ci-dessous : le jeu s’ouvrira et te "
                 "demandera un nouveau mot de passe.",
            button="Choisir un nouveau mot de passe",
            expires="Ce lien ne sert qu’une fois et expire dans 1 heure.",
            fallback="Si le bouton ne marche pas, copie ce lien dans ton navigateur :",
            ignore="Tu n’as rien demandé ? Ignore cet e-mail : ton mot de passe ne change pas."),
        "rw": dict(
            pre="Hitamo ijambobanga rishya rya konti yawe ya DUTWARE!.",
            title="Hitamo ijambobanga rishya",
            hello="Muraho {name},",
            body="Hari umuntu (wowe, birashoboka) wasabye guhindura ijambobanga rya konti yawe "
                 "ya DUTWARE!. Kanda kuri buto iri hasi: umukino urafunguka ugusabe ijambobanga "
                 "rishya.",
            button="Hitamo ijambobanga rishya",
            expires="Iri huza rikoreshwa rimwe gusa, rikarangira mu isaha 1.",
            fallback="Niba buto idakora, koporora iri huza uryandike muri mushakisha yawe:",
            ignore="Ntacyo wasabye? Irengagize iyi meyili: ijambobanga ryawe ntirihinduka."),
    },
    "password_changed": {
        "subject": "DUTWARE! — Password changed · Mot de passe modifié · Ijambobanga ryahinduwe",
        "button_url": "{{ .SiteURL }}",
        "en": dict(
            pre="The password of your DUTWARE! account was just changed.",
            title="Your password was changed",
            hello="Hello {name},",
            body="The password of your DUTWARE! account ({email}) was just changed. If it was "
                 "you, there is nothing to do.",
            button="Open DUTWARE!",
            expires="",
            fallback="",
            ignore="It was not you? Open the game, tap Account → Sign in → Forgot the password? "
                   "to choose a new one right away."),
        "fr": dict(
            pre="Le mot de passe de ton compte DUTWARE! vient d’être modifié.",
            title="Ton mot de passe a été modifié",
            hello="Bonjour {name},",
            body="Le mot de passe de ton compte DUTWARE! ({email}) vient d’être modifié. Si c’est "
                 "toi, il n’y a rien à faire.",
            button="Ouvrir DUTWARE!",
            expires="",
            fallback="",
            ignore="Ce n’était pas toi ? Ouvre le jeu, touche Compte → Se connecter → Mot de passe "
                   "oublié ? pour en choisir un nouveau tout de suite."),
        "rw": dict(
            pre="Ijambobanga rya konti yawe ya DUTWARE! rimaze guhindurwa.",
            title="Ijambobanga ryawe ryahinduwe",
            hello="Muraho {name},",
            body="Ijambobanga rya konti yawe ya DUTWARE! ({email}) rimaze guhindurwa. Niba ari "
                 "wowe, nta cyo ugomba gukora.",
            button="Fungura DUTWARE!",
            expires="",
            fallback="",
            ignore="Si wowe? Fungura umukino, ukande Konti → Injira → Wibagiwe ijambobanga? "
                   "uhite uhitamo irindi."),
    },
}
FOOTER = {
    "en": "DUTWARE! — Rwanda driving-theory training game. Not an official document of the "
          "Rwanda National Police. This automatic e-mail was sent because of an action on your "
          "account; please do not reply.",
    "fr": "DUTWARE! — jeu d’entraînement au code de la route rwandais. Pas un document officiel "
          "de la Police nationale rwandaise. Cet e-mail automatique fait suite à une action sur "
          "ton compte ; merci de ne pas y répondre.",
    "rw": "DUTWARE! — umukino wo kwitoza amategeko y’umuhanda mu Rwanda. Si inyandiko yemewe "
          "ya Polisi y’u Rwanda. Iyi meyili yoherejwe kubera igikorwa cyakozwe kuri konti yawe; "
          "ntuyisubize.",
}
LANG_ATTR = {"en": "en", "fr": "fr", "rw": "rw"}


# ------------------------------------------------------------ mise en page
def esc(t):
    return html.escape(t, quote=False)


def bloc(lang, d, url):
    """Corps d'une langue. {name} et {email} deviennent des variables Go."""
    name = "{{ if .Data.username }}{{ .Data.username }}{{ else }}DUTWARE!{{ end }}"
    sub = lambda t: esc(t).replace("{name}", name).replace("{email}", "{{ .Email }}")
    p = f"margin:0 0 16px;font:16px/1.55 {FONT};color:{C['soft']}"
    out = [
        f'<div lang="{LANG_ATTR[lang]}">',
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0">{esc(d["pre"])}</div>',
        f'<h1 style="margin:0 0 18px;font:800 24px/1.25 {FONT};color:{C["ink"]}">{esc(d["title"])}</h1>',
        f'<p style="{p}">{sub(d["hello"])}</p>',
        f'<p style="{p}">{sub(d["body"])}</p>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 22px">'
        f'<tr><td style="border-radius:12px;background:{C["green"]};border-bottom:4px solid {C["green_deep"]}">'
        f'<a href="{url}" style="display:inline-block;padding:15px 28px;font:800 17px/1 {FONT};'
        f'color:#ffffff;text-decoration:none;border-radius:12px">{esc(d["button"])}</a>'
        '</td></tr></table>',
    ]
    if d["expires"]:
        out.append(f'<p style="margin:0 0 16px;font:14px/1.5 {FONT};color:{C["muted"]}">{esc(d["expires"])}</p>')
    if d["fallback"]:
        out.append(f'<p style="margin:0 0 6px;font:13px/1.5 {FONT};color:{C["muted"]}">{esc(d["fallback"])}</p>'
                   f'<p style="margin:0 0 16px;font:13px/1.5 {FONT};word-break:break-all">'
                   f'<a href="{url}" style="color:{C["green"]}">{url}</a></p>')
    out.append(f'<p style="margin:22px 0 0;padding-top:18px;border-top:1px solid {C["line"]};'
               f'font:14px/1.5 {FONT};color:{C["soft"]}">{sub(d["ignore"])}</p>')
    out.append("</div>")
    return "\n".join(out)


def footer(lang):
    return (f'<p lang="{lang}" style="margin:0;font:12px/1.5 {FONT};color:{C["muted"]}">'
            f'{esc(FOOTER[lang])}</p>')


def page(inner, foot):
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>DUTWARE!</title>
</head>
<body style="margin:0;padding:0;background:{C['cream']}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{C['cream']}">
<tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td style="padding:0 6px 16px">
<span style="display:inline-block;padding:6px 10px;border-radius:6px;background:{C['ink']};font:800 13px/1 {FONT};letter-spacing:.06em;color:{C['gold']}">RW</span>
<span style="font:900 22px/1 {FONT};letter-spacing:.02em;color:{C['ink']};vertical-align:middle;padding-left:8px">DUTWARE!</span>
</td></tr>
<tr><td style="background:{C['paper']};border:1px solid {C['line']};border-radius:18px;padding:30px 28px">
{inner}
</td></tr>
<tr><td style="padding:18px 10px 0">
{foot}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


def choix(par_langue):
    """Assemble les trois langues avec les conditions Go."""
    cond = 'eq (printf "%v" .Data.language) "{}"'
    return ("{{ if " + cond.format("fr") + " }}\n" + par_langue["fr"] +
            "\n{{ else if " + cond.format("rw") + " }}\n" + par_langue["rw"] +
            "\n{{ else }}\n" + par_langue["en"] + "\n{{ end }}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    preview = "--preview" in sys.argv
    if preview:
        PREVIEW.mkdir(parents=True, exist_ok=True)
    for nom, e in EMAILS.items():
        corps = {l: bloc(l, e[l], e["button_url"]) for l in ("en", "fr", "rw")}
        pieds = {l: footer(l) for l in ("en", "fr", "rw")}
        (OUT / f"{nom}.html").write_text(page(choix(corps), choix(pieds)), encoding="utf-8")
        print(f"  supabase/templates/{nom}.html")
        if preview:
            for l in ("en", "fr", "rw"):
                demo = page(corps[l], pieds[l])
                demo = (demo.replace("{{ if .Data.username }}{{ .Data.username }}{{ else }}DUTWARE!{{ end }}", "Kalisa")
                            .replace("{{ .ConfirmationURL }}", "https://dutware.dutware.workers.dev/#exemple")
                            .replace("{{ .SiteURL }}", "https://dutware.dutware.workers.dev")
                            .replace("{{ .Email }}", "kalisa@exemple.rw"))
                (PREVIEW / f"{nom}_{l}.html").write_text(demo, encoding="utf-8")
    (OUT / "SUBJECTS.md").write_text(
        "# Sujets des e-mails (a coller dans Supabase → Authentication → Emails)\n\n" +
        "\n".join(f"- **{n}** : `{e['subject']}`" for n, e in EMAILS.items()) + "\n",
        encoding="utf-8")
    print("  supabase/templates/SUBJECTS.md")


if __name__ == "__main__":
    main()
