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
sys.path.insert(0, str(ROOT / "tools"))
import public_config  # noqa: E402
CONF = public_config.charger()
OUT = ROOT / "supabase" / "templates"
PREVIEW = ROOT / "dist" / "emails"

C = dict(paper="#FAF7EF", cream="#F2E9DC", ink="#22303A", soft="#4A5560", muted="#8B7A5E",
         green="#3A7D44", green_deep="#27552F", gold="#F2A93B", line="#E6DCCB")
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

# --------------------------------------------------------------- textes
# Lien vers le JEU (adresse = Site URL de Supabase, jamais ecrite ici) avec
# un code a usage unique. Le jeu ne le verifie qu'apres un geste du joueur
# (bouton « Continuer ») : un antivirus de messagerie qui « ouvre » le lien
# pour l'analyser ne peut pas le consommer, et aucune session ne transite
# dans l'adresse.
LIEN = "{{{{ .SiteURL }}}}/?token_hash={{{{ .TokenHash }}}}&type={type}"

EMAILS = {
    "confirmation": {
        "subject": "DUTWARE! — Confirm your account · Confirme ton compte · Emeza konti yawe",
        "button_url": LIEN.format(type="signup"),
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
        "button_url": LIEN.format(type="recovery"),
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
EMAILS.update({
    "magic_link": {
        "subject": "DUTWARE! — Sign-in link · Lien de connexion · Ihuza ryo kwinjira",
        "button_url": LIEN.format(type="magiclink"),
        "en": dict(pre="Your DUTWARE! sign-in link.", title="Sign in to DUTWARE!", hello="Hello {name},",
                   body="Tap the button below to sign in to your DUTWARE! account.",
                   button="Sign in", expires="This link works once and expires in 1 hour.",
                   fallback="If the button does not work, copy this link into your browser:",
                   ignore="You did not ask to sign in? Ignore this e-mail: nobody can sign in without it."),
        "fr": dict(pre="Ton lien de connexion DUTWARE!.", title="Connexion à DUTWARE!", hello="Bonjour {name},",
                   body="Touche le bouton ci-dessous pour te connecter à ton compte DUTWARE!.",
                   button="Me connecter", expires="Ce lien ne sert qu’une fois et expire dans 1 heure.",
                   fallback="Si le bouton ne marche pas, copie ce lien dans ton navigateur :",
                   ignore="Tu n’as rien demandé ? Ignore cet e-mail : personne ne peut se connecter sans lui."),
        "rw": dict(pre="Ihuza ryawe ryo kwinjira muri DUTWARE!.", title="Injira muri DUTWARE!", hello="Muraho {name},",
                   body="Kanda kuri buto iri hasi kugira ngo winjire muri konti yawe ya DUTWARE!.",
                   button="Injira", expires="Iri huza rikoreshwa rimwe gusa, rikarangira mu isaha 1.",
                   fallback="Niba buto idakora, koporora iri huza uryandike muri mushakisha yawe:",
                   ignore="Ntacyo wasabye? Irengagize iyi meyili: nta wakwinjira atariyo."),
    },
    "invite": {
        "subject": "DUTWARE! — You are invited · Tu es invité · Uratumiwe",
        "button_url": LIEN.format(type="invite"),
        "en": dict(pre="You are invited to DUTWARE!.", title="You are invited to DUTWARE!", hello="Hello,",
                   body="You have been invited to create a DUTWARE! account, the Rwanda driving-theory "
                        "game. Tap the button below, then choose your password.",
                   button="Accept the invitation", expires="This link works once and expires in 1 hour.",
                   fallback="If the button does not work, copy this link into your browser:",
                   ignore="Not expecting this? Ignore this e-mail: no account will be created."),
        "fr": dict(pre="Tu es invité sur DUTWARE!.", title="Tu es invité sur DUTWARE!", hello="Bonjour,",
                   body="Tu es invité à créer un compte DUTWARE!, le jeu du code de la route rwandais. "
                        "Touche le bouton ci-dessous, puis choisis ton mot de passe.",
                   button="Accepter l’invitation", expires="Ce lien ne sert qu’une fois et expire dans 1 heure.",
                   fallback="Si le bouton ne marche pas, copie ce lien dans ton navigateur :",
                   ignore="Tu ne t’y attendais pas ? Ignore cet e-mail : aucun compte ne sera créé."),
        "rw": dict(pre="Uratumiwe kuri DUTWARE!.", title="Uratumiwe kuri DUTWARE!", hello="Muraho,",
                   body="Uratumiwe gufungura konti ya DUTWARE!, umukino w’amategeko y’umuhanda mu Rwanda. "
                        "Kanda kuri buto iri hasi, hanyuma uhitemo ijambobanga ryawe.",
                   button="Emera ubutumire", expires="Iri huza rikoreshwa rimwe gusa, rikarangira mu isaha 1.",
                   fallback="Niba buto idakora, koporora iri huza uryandike muri mushakisha yawe:",
                   ignore="Ntiwari ubyiteze? Irengagize iyi meyili: nta konti izafungurwa."),
    },
    "email_change": {
        "subject": "DUTWARE! — Confirm the e-mail change · Confirme le changement d’e-mail · Emeza ihinduka rya imeyili",
        "button_url": LIEN.format(type="email_change"),
        "en": dict(pre="Confirm the new e-mail address of your DUTWARE! account.", title="Confirm the e-mail change",
                   hello="Hello {name},",
                   body="A change of e-mail address was requested for your DUTWARE! account: from {email} "
                        "to {newemail}. Tap the button below to confirm it. For your safety, both "
                        "addresses must confirm.",
                   button="Confirm the change", expires="This link works once and expires in 1 hour.",
                   fallback="If the button does not work, copy this link into your browser:",
                   ignore="You did not ask for this? Do not tap the button, and change your password: "
                          "the address will stay the same."),
        "fr": dict(pre="Confirme la nouvelle adresse de ton compte DUTWARE!.", title="Confirme le changement d’e-mail",
                   hello="Bonjour {name},",
                   body="Un changement d’adresse e-mail a été demandé pour ton compte DUTWARE! : de {email} "
                        "vers {newemail}. Touche le bouton ci-dessous pour le confirmer. Par sécurité, "
                        "les deux adresses doivent confirmer.",
                   button="Confirmer le changement", expires="Ce lien ne sert qu’une fois et expire dans 1 heure.",
                   fallback="Si le bouton ne marche pas, copie ce lien dans ton navigateur :",
                   ignore="Tu n’as rien demandé ? Ne touche pas le bouton et change ton mot de passe : "
                          "l’adresse ne changera pas."),
        "rw": dict(pre="Emeza aderesi nshya ya konti yawe ya DUTWARE!.", title="Emeza ihinduka rya imeyili",
                   hello="Muraho {name},",
                   body="Hasabwe guhindura aderesi imeyili ya konti yawe ya DUTWARE!: kuva kuri {email} "
                        "ujya kuri {newemail}. Kanda kuri buto iri hasi kugira ngo ubyemeze. Ku bw’umutekano, "
                        "aderesi zombi zigomba kubyemeza.",
                   button="Emeza ihinduka", expires="Iri huza rikoreshwa rimwe gusa, rikarangira mu isaha 1.",
                   fallback="Niba buto idakora, koporora iri huza uryandike muri mushakisha yawe:",
                   ignore="Ntacyo wasabye? Ntukande kuri buto, uhindure ijambobanga ryawe: aderesi "
                          "ntizahinduka."),
    },
    "reauthentication": {
        "subject": "DUTWARE! — Your security code · Ton code de sécurité · Kode yawe y’umutekano",
        "button_url": None,          # pas de lien : un code a taper dans le jeu
        "en": dict(pre="Your DUTWARE! security code.", title="Your security code", hello="Hello {name},",
                   body="Enter this code in DUTWARE! to confirm it is really you:",
                   button="", expires="This code works once and expires in 1 hour.", fallback="",
                   ignore="You did not ask for a code? Ignore this e-mail and consider changing your password."),
        "fr": dict(pre="Ton code de sécurité DUTWARE!.", title="Ton code de sécurité", hello="Bonjour {name},",
                   body="Tape ce code dans DUTWARE! pour confirmer que c’est bien toi :",
                   button="", expires="Ce code ne sert qu’une fois et expire dans 1 heure.", fallback="",
                   ignore="Tu n’as pas demandé de code ? Ignore cet e-mail et pense à changer ton mot de passe."),
        "rw": dict(pre="Kode yawe y’umutekano ya DUTWARE!.", title="Kode yawe y’umutekano", hello="Muraho {name},",
                   body="Andika iyi kode muri DUTWARE! kugira ngo wemeze ko ari wowe koko:",
                   button="", expires="Iyi kode ikoreshwa rimwe gusa, ikarangira mu isaha 1.", fallback="",
                   ignore="Ntiwasabye kode? Irengagize iyi meyili kandi utekereze guhindura ijambobanga."),
    },
})

# E-mail de bienvenue : envoye par la fonction Edge welcome-email (pas par
# Supabase Auth), apres la confirmation du compte. Memes textes, mais les
# variables sont remplies par la fonction : {{name}} (echappe) et {{site}}.
WELCOME = {
    "subject": {"en": "Welcome to DUTWARE!", "fr": "Bienvenue sur DUTWARE !", "rw": "Murakaza neza kuri DUTWARE!"},
    "en": dict(pre="Your account is ready. Time to hit the road.", title="Welcome to DUTWARE!",
               hello="Hello {name},",
               body="Your account is confirmed. Your level, XP and scores are now saved online: sign in "
                    "on any phone or computer to pick up where you left off. Every route trains you on "
                    "real questions from the official Rwandan highway code book — drive, choose the "
                    "right lane, and get ready for the exam.",
               button="Play now", expires="", fallback="",
               ignore="Good luck on the road — and remember: on the real road, only the highway code applies."),
    "fr": dict(pre="Ton compte est prêt. En route !", title="Bienvenue sur DUTWARE !",
               hello="Bonjour {name},",
               body="Ton compte est confirmé. Ton niveau, ton XP et tes scores sont maintenant "
                    "sauvegardés en ligne : connecte-toi sur n’importe quel téléphone ou ordinateur "
                    "pour reprendre où tu en étais. Chaque route t’entraîne sur de vraies questions du "
                    "livre officiel du code de la route rwandais — conduis, choisis la bonne voie, et "
                    "prépare-toi pour l’examen.",
               button="Jouer maintenant", expires="", fallback="",
               ignore="Bonne route — et rappelle-toi : sur la vraie route, seul le code s’applique."),
    "rw": dict(pre="Konti yawe yiteguye. Tujye mu muhanda!", title="Murakaza neza kuri DUTWARE!",
               hello="Muraho {name},",
               body="Konti yawe yemejwe. Urwego rwawe, XP n’amanota yawe ubu bibitswe kuri interineti: "
                    "injira kuri telefoni cyangwa mudasobwa iyo ari yo yose ukomereze aho wari ugeze. "
                    "Buri muhanda ugutoza ku bibazo nyabyo by’igitabo cyemewe cy’amategeko y’umuhanda "
                    "mu Rwanda — twara, hitamo inzira nyayo, witegure ikizamini.",
               button="Kina ubu", expires="", fallback="",
               ignore="Urugendo ruhire — kandi wibuke: ku muhanda nyawo, amategeko y’umuhanda ni yo akurikizwa."),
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
    sub = lambda t: (esc(t).replace("{name}", name).replace("{email}", "{{ .Email }}")
                           .replace("{newemail}", "{{ .NewEmail }}"))
    p = f"margin:0 0 16px;font:16px/1.55 {FONT};color:{C['soft']}"
    out = [
        f'<div lang="{LANG_ATTR[lang]}">',
        f'<div style="display:none;max-height:0;overflow:hidden;opacity:0">{esc(d["pre"])}</div>',
        f'<h1 style="margin:0 0 18px;font:800 24px/1.25 {FONT};color:{C["ink"]}">{esc(d["title"])}</h1>',
        f'<p style="{p}">{sub(d["hello"])}</p>',
        f'<p style="{p}">{sub(d["body"])}</p>',
    ]
    if url:
        out.append('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 22px">'
                   f'<tr><td style="border-radius:12px;background:{C["green"]};border-bottom:4px solid {C["green_deep"]}">'
                   f'<a href="{url}" style="display:inline-block;padding:15px 28px;font:800 17px/1 {FONT};'
                   f'color:#ffffff;text-decoration:none;border-radius:12px">{esc(d["button"])}</a>'
                   '</td></tr></table>')
    else:   # code de securite a recopier
        out.append(f'<p class="dw-code" style="margin:22px 0;padding:16px 0;text-align:center;border-radius:12px;'
                   f'background:{C["cream"]};font:800 32px/1 ui-monospace,Menlo,Consolas,monospace;'
                   f'letter-spacing:.3em;color:{C["ink"]}">{{{{ .Token }}}}</p>')
    if d["expires"]:
        out.append(f'<p class="dw-muted" style="margin:0 0 16px;font:14px/1.5 {FONT};color:{C["muted"]}">{esc(d["expires"])}</p>')
    if d["fallback"] and url:
        out.append(f'<p style="margin:0 0 6px;font:13px/1.5 {FONT};color:{C["muted"]}">{esc(d["fallback"])}</p>'
                   f'<p style="margin:0 0 16px;font:13px/1.5 {FONT};word-break:break-all">'
                   f'<a href="{url}" style="color:{C["green"]}">{url}</a></p>')
    out.append(f'<p style="margin:22px 0 0;padding-top:18px;border-top:1px solid {C["line"]};'
               f'font:14px/1.5 {FONT};color:{C["soft"]}">{sub(d["ignore"])}</p>')
    out.append("</div>")
    return "\n".join(out)


def footer(lang):
    adresse = CONF.get("emailPostalAddress", "").strip()
    return (f'<p lang="{lang}" class="dw-muted" style="margin:0;font:12px/1.5 {FONT};color:{C["muted"]}">'
            f'{esc(FOOTER[lang])}' + (f'<br>{esc(adresse)}' if adresse else '') + '</p>')


def page(inner, foot):
    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>DUTWARE!</title>
<style>
  /* Mode sombre (Apple Mail, iOS, Outlook recent) : memes contrastes, fond fonce.
     Gmail applique sa propre inversion : les couleurs choisies restent lisibles. */
  @media (prefers-color-scheme: dark) {{
    .dw-bg {{ background:#15191C !important; }}
    .dw-card {{ background:#1F2529 !important; border-color:#2F373C !important; }}
    .dw-card h1, .dw-ink, .dw-code {{ color:#F2E9DC !important; }}
    .dw-card p {{ color:#D5CCBE !important; }}
    .dw-muted, .dw-card p.dw-muted {{ color:#A89A80 !important; }}
    .dw-code {{ background:#2A3237 !important; }}
  }}
</style>
</head>
<body class="dw-bg" style="margin:0;padding:0;background:{C['cream']}">
<table role="presentation" class="dw-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{C['cream']}">
<tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
<tr><td style="padding:0 6px 16px">
<span style="display:inline-block;padding:6px 10px;border-radius:6px;background:{C['ink']};font:800 13px/1 {FONT};letter-spacing:.06em;color:{C['gold']}">RW</span>
<span class="dw-ink" style="font:900 22px/1 {FONT};letter-spacing:.02em;color:{C['ink']};vertical-align:middle;padding-left:8px">DUTWARE!</span>
</td></tr>
<tr><td class="dw-card" style="background:{C['paper']};border:1px solid {C['line']};border-radius:18px;padding:30px 28px">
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


# Langues des e-mails : anglais et francais SEULEMENT (decision du
# proprietaire, 15/12/2026). Un joueur en kinyarwanda recoit l'anglais.
# Les textes « rw » ci-dessus sont gardes mais ne sont plus utilises.
LANGUES = ("en", "fr")


def choix(par_langue):
    """Francais si le joueur l'a choisi, sinon anglais (conditions Go)."""
    cond = 'eq (printf "%v" .Data.language) "{}"'
    return ("{{ if " + cond.format("fr") + " }}\n" + par_langue["fr"] +
            "\n{{ else }}\n" + par_langue["en"] + "\n{{ end }}")


def sujet(s):
    """Sujet sans la partie kinyarwanda (« EN · FR · RW » -> « EN · FR »)."""
    return " · ".join(s.split(" · ")[:2])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    preview = "--preview" in sys.argv
    if preview:
        PREVIEW.mkdir(parents=True, exist_ok=True)
    for nom, e in EMAILS.items():
        corps = {l: bloc(l, e[l], e["button_url"]) for l in LANGUES}
        pieds = {l: footer(l) for l in LANGUES}
        (OUT / f"{nom}.html").write_text(page(choix(corps), choix(pieds)), encoding="utf-8")
        print(f"  supabase/templates/{nom}.html")
        if preview:
            for l in LANGUES:
                demo = page(corps[l], pieds[l])
                demo = (demo.replace("{{ if .Data.username }}{{ .Data.username }}{{ else }}DUTWARE!{{ end }}", "Kalisa")
                            .replace("{{ .ConfirmationURL }}", "https://dutware.dutware.workers.dev/#exemple")
                            .replace("{{ .SiteURL }}", "https://dutware.dutware.workers.dev")
                            .replace("{{ .Email }}", "kalisa@exemple.rw")
                            .replace("{{ .NewEmail }}", "kalisa.nouveau@exemple.rw")
                            .replace("{{ .Token }}", "482913")
                            .replace("{{ .TokenHash }}", "exemple"))
                (PREVIEW / f"{nom}_{l}.html").write_text(demo, encoding="utf-8")
    # --- bienvenue : module TypeScript pour la fonction Edge
    fn = ROOT / "supabase" / "functions" / "welcome-email"
    fn.mkdir(parents=True, exist_ok=True)
    import json as _json
    pages = {}
    for l in LANGUES:
        h = page(bloc(l, WELCOME[l], "{{site}}"), footer(l))
        h = h.replace("{{ if .Data.username }}{{ .Data.username }}{{ else }}DUTWARE!{{ end }}", "{{name}}")
        assert "{{ ." not in h, "variable Supabase restee dans le modele de bienvenue"
        pages[l] = {"subject": WELCOME["subject"][l], "html": h}
    (fn / "template.ts").write_text(
        "// GENERE par tools/build_emails.py — ne pas modifier a la main.\n"
        "// {{name}} est remplace par le pseudo ECHAPPE, {{site}} par SITE_URL.\n"
        "export const WELCOME: Record<string, { subject: string; html: string }> = " +
        _json.dumps(pages, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print("  supabase/functions/welcome-email/template.ts")
    if preview:
        for l in LANGUES:
            (PREVIEW / f"welcome_{l}.html").write_text(
                pages[l]["html"].replace("{{name}}", "Kalisa").replace("{{site}}", CONF["siteUrl"]),
                encoding="utf-8")
    (OUT / "SUBJECTS.md").write_text(
        "# Sujets des e-mails (a coller dans Supabase → Authentication → Emails)\n\n" +
        "\n".join(f"- **{n}** : `{sujet(e['subject'])}`" for n, e in EMAILS.items()) + "\n",
        encoding="utf-8")
    print("  supabase/templates/SUBJECTS.md")


if __name__ == "__main__":
    main()
