# DUTWARE! — Security checklist

Last full audit: **14 December 2026**. Re-run the automated check before
every release and after every Supabase change:

```bash
python3 tools/security_check.py            # secrets + Supabase + live site
python3 tools/security_check.py --offline  # secrets only, no network
```

It exits with code 1 as soon as one check fails.

---

## 1. Secrets

- [x] `.env` is in `.gitignore` and has never been committed (all history checked).
- [x] No secret key in any tracked file, in any past commit, or in the built site (`dist/`).
- [x] No source maps are published.
- [x] Only the Supabase **URL** and **publishable/anon key** may ever reach the browser.
      `service_role` / `sb_secret_…` keys stay server-side, never in `frontend/`, `dist/` or git.
- [ ] Keys to rotate: **none** (nothing was ever leaked).

## 2. Supabase database

Project `wunxkquqesziznphight` (eu-west-1).

- [x] New tables in `public` get **no** automatic access for `anon` / `authenticated`
      (migration `supabase/migrations/20261214170000_lock_public_defaults.sql`).
- [x] New tables in `public` get **RLS enabled automatically** (event trigger `rls_auto_enable`).
- [x] Verified: a test table was unreadable/unwritable with the public key (401), and
      returned `[]` even after granting SELECT (RLS layer).
- [x] Security Advisor: 0 warnings.
- [x] `profiles` (Phase 3): RLS owner-only, select + column-limited update for
      `authenticated`, no insert/delete from clients, nothing for `anon`. Created by a
      `security definer` trigger in the `private` schema (`search_path = ''`).
      15 attack tests passed with two throwaway accounts (deleted afterwards):
      public key refused, A cannot read/update/delete B, cannot change `id`/`created_at`,
      cannot insert, bad values rejected by CHECK constraints.

**Rules for every new table** (write them as a migration in `supabase/migrations/`):

- [ ] `grant` only the operations the app needs, to `authenticated` (rarely `anon`).
- [ ] Policies scoped to the owner: `using ((select auth.uid()) = user_id)`.
- [ ] `with check ((select auth.uid()) = user_id)` on INSERT and UPDATE.
- [ ] Never `using (true)` or `auth.role() = 'authenticated'` on private data.
- [ ] Users cannot update their own `role`, `is_admin`, `plan`/`premium` columns
      (column-level grants, or a trigger).
- [ ] Views: `with (security_invoker = true)`. Functions: `set search_path = ''`,
      avoid `security definer` in `public`.
- [ ] Premium is granted **only** by the server after a verified payment, never by the client.
- [ ] Run `get_advisors` (security) and `python3 tools/security_check.py` — both clean.
- [ ] Test as user A trying to read/write user B's rows: must return `[]` or an error.

## 3. Storage, Auth, Edge Functions

- [x] Storage: no buckets yet. New buckets private by default, policies on
      `storage.objects` scoped to the owner, file type and size limits set.
- [x] Edge Functions: none yet. When added: verify the JWT, validate input,
      never return a secret, CORS limited to the game's domain.
- [x] Email confirmation is ON.
- [ ] **By hand — Supabase → Authentication:**
  - [x] Site URL `https://dutware.dutware.workers.dev`; redirect allowlist
        `https://dutware.dutware.workers.dev/**` and `http://localhost:8000/**`.
  - [ ] **Remove `http://localhost:8000/**` before launch**; add the custom domain when there is one.
  - [x] Minimum password length 8 (verified: a 7-character password is rejected).
  - [ ] Character requirements (optional, not set).
  - [ ] Leaked password protection ON (needs the Pro plan).
  - [x] Email OTP / link expiry 3600 s.
  - [ ] Rate limits reviewed (sign-up, sign-in, password reset).

## 4. Game code

- [x] Every player-typed value is escaped with `esc()` before `innerHTML`; no `eval` / `new Function`.
- [x] No npm dependencies in the game. Python build needs only Pillow (build-time).
- [x] Local dev server (`backend/server.py`) listens on 127.0.0.1 only and refuses dotfiles and `.py`.
- [x] Online accounts (Phase 4): identity always comes from the server — a token
      arriving in an e-mail link is checked with `GET /auth/v1/user` before use, and
      every query is filtered by `auth.uid()` in the database, never by an ID from the game.
      Tokens are removed from the address bar immediately. A forged token was rejected (tested).
- [x] `sync_my_progress` (security invoker, RLS applies, max-merge, negatives ignored) and
      `delete_my_account` (no parameter; private security-definer helper reachable only through it).
      9 attack tests passed: anon refused, A cannot touch B, private helpers not exposed.
- [ ] Never trust prices, roles or Premium from the client (Phase 7).
- [ ] Sessions are stored in `localStorage` (like supabase-js): an XSS bug would expose them.
      Keep the strict CSP and `esc()` on every user value.

## 5. Cloudflare (Worker `dutware`, https://dutware.dutware.workers.dev)

- [x] `http://` → `https://` permanent redirect (`worker/index.js`).
- [x] Headers (`deploy/cloudflare/_headers`): CSP (own origin only), HSTS,
      `X-Frame-Options: DENY` + `frame-ancestors 'none'`, `nosniff`,
      `Referrer-Policy`, `Permissions-Policy`, COOP/CORP.
- [x] `/.env`, `/.git`, sources, source maps and backups return 404
      (only `dist/web` is published).
- [x] CSP `connect-src` allows `https://wunxkquqesziznphight.supabase.co` and nothing else
      (checked in a browser: Supabase reachable, any other site blocked).
- [ ] **With a custom domain** (not available on workers.dev): SSL/TLS "Full (strict)",
      Always Use HTTPS, minimum TLS 1.2, HSTS, WAF managed rules, Bot Fight Mode,
      rate limiting on sign-in / sign-up / password reset, Turnstile on public forms.

## 6. GitHub

- [ ] **By hand — GitHub → Settings → Emails:** "Keep my email addresses private" and
      "Block command line pushes that expose my email". The repository is public and
      past commits show the author's personal email.
