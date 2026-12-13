# Session summary — 2026-12-13: Tugende moved from Netlify to Cloudflare

## Context
- Tugende was hosted on Netlify: https://lighthearted-licorice-d4f91a.netlify.app (marked "private").
- The Netlify team ran out of credits: site still live, but deploys and the Netlify Agent are paused.
- A Netlify agent run "Build a dashboard" (admin analytics) was INTERRUPTED and never deployed.
- Decision: stop using Netlify's agent; build with Claude Code, host on Cloudflare.

## What was done
- Checked `TUGENDE/dist/web` (build from 2026-12-07, no source changed since):
  index.html (3.2 MB, inline game), assets/music.m4a, icons/ (4 PNG),
  manifest.webmanifest, sw.js, _headers, _redirects. Complete, no secrets in it.
- Copied it to `~/Desktop/TUGENDE-cloudflare` (upload folder, 10 files, 5.3 MB).
- Uploaded via Cloudflare dashboard (drag & drop) -> deployed as a Worker with static assets.
- LIVE URL: https://tiny-feather-7494.tugenderw.workers.dev
  (Cloudflare account "tugenderw"; static-asset requests are free.)

## Do NOT deploy
- `dist/TUGENDE.html` / "TUGENDE — jeu actuel.html" = offline single-file version
  (6.2 MB, no PWA/offline cache/headers). Web deploys use `dist/web` only.
- Never upload the repo root: it contains `.env` (ElevenLabs key), `.git`, sources.

## Next steps
1. Test the live URL (desktop + phone, 3D decor loads, music, Add to Home screen).
2. Rename the Worker `tiny-feather-7494` -> `tugende` (Settings) BEFORE sharing the link.
3. Update flow: rebuild (`python3 tools/build_web.py`) -> copy dist/web into the upload
   folder -> Cloudflare "New deployment". Optional later: connect Git so Cloudflare builds
   automatically (settings in docs/DEPLOY.md).
4. Optional: custom domain (e.g. tugende.rw) under Domains.
5. Admin analytics dashboard (players, sessions/day, scores, most-failed questions,
   drop-off per level) — to build with Claude Code + Supabase.
   WARNING: current CSP in deploy/cloudflare/_headers has `connect-src 'self' blob: data:`;
   it must allow the Supabase URL (https://<project>.supabase.co) or all requests are blocked.
   Use only the anon key in the client, never service_role.
6. Housekeeping: 3 loose `.env` files on the Desktop — move or delete them.
