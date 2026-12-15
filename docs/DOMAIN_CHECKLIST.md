# DUTWARE! — le jour où le domaine est acheté

Exemple ci-dessous : `dutware.rw`. Remplacer par le vrai domaine.

## Cloudflare (DNS du domaine)
- [ ] Ajouter le domaine à Cloudflare (ou l'y acheter).
- [ ] Worker `dutware` → Settings → Domains & Routes → ajouter `dutware.rw`.
- [ ] Records Resend (copiés depuis Resend → Domains → `mail.dutware.rw`), **tous en « DNS only » (nuage gris)** :
  - MX `send.mail` (retour des rebonds)
  - TXT `send.mail` — SPF `v=spf1 include:amazonses.com ~all`
  - TXT `resend._domainkey.mail` — DKIM
- [ ] DMARC : TXT `_dmarc` → `v=DMARC1; p=none; rua=mailto:<adresse lue>` (passer à `p=quarantine` après 2–4 semaines sans échec).

## Resend
- [ ] Domains → Add `mail.dutware.rw` → attendre « Verified ».
- [ ] Nouvelle clé API « Sending access » limitée à ce domaine ; supprimer la clé de test.

## Supabase
- [ ] Auth → URL Configuration → Site URL = `https://dutware.rw`.
- [ ] Redirect URLs : `https://dutware.rw/` exactement (sans `/**`) ; retirer `localhost` et l'ancienne adresse workers.dev.
- [ ] Auth → SMTP : sender `auth@mail.dutware.rw`, nom `DUTWARE!`, password = nouvelle clé Resend.
- [ ] Edge Functions → Secrets : `EMAIL_FROM=DUTWARE! <auth@mail.dutware.rw>`, `SITE_URL=https://dutware.rw`, `RESEND_API_KEY` = nouvelle clé.

## Cloudflare Turnstile
- [ ] Widget → Hostnames : ajouter `dutware.rw` (garder workers.dev le temps de la bascule, puis le retirer).

## Code (moi)
- [ ] `config/public.json` → `siteUrl`, puis build + push.
- [ ] `private.settings` : rien à changer (adresse Supabase inchangée).
- [ ] Renvoyer chaque modèle à Gmail + Outlook ; vérifier `spf=pass dkim=pass dmarc=pass` dans « Afficher l'original ».
