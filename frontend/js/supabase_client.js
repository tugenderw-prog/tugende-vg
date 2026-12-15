/* =====================================================================
   DUTWARE! — connexion a Supabase (Phases 3 et 4)

   Seules l'adresse du projet et la cle PUBLIQUE (publishable) figurent
   ici : elles sont faites pour etre vues par le navigateur. La securite
   repose sur les regles RLS de la base (voir supabase/migrations/), pas
   sur le secret de cette cle. Aucune cle secrete / service_role ici,
   jamais.

   Pas de bibliotheque externe : de simples requetes fetch vers l'API
   d'authentification (GoTrue) et l'API REST, pour que la version hors
   ligne (un seul fichier HTML) reste autonome.

   Vie privee : un INVITE n'envoie rien. Le module ne contacte Supabase que
   pour un joueur qui cree un compte ou s'y connecte, ou au retour d'un lien
   recu par e-mail. La notice legale du jeu le dit.

   Session : jetons d'acces et de renouvellement gardes dans le localStorage
   (comme le fait la bibliotheque officielle). Le jeton d'acces dure 1 h et
   est renouvele sans bruit. Les comptes en ligne n'existent pas dans la
   version fichier (file://) : un lien e-mail ne peut pas y revenir.
   ===================================================================== */
const DutwareCloud = (function () {
  'use strict';

  // Valeurs remplies au build depuis config/public.json (tools/public_config.py)
  const URL_PROJET = '__DW_SUPABASE_URL__';
  const CLE_PUBLIQUE = '__DW_SUPABASE_KEY__';
  const CLE_TURNSTILE = '__DW_TURNSTILE_SITEKEY__';   // vide = pas de verification anti-robot
  const DELAI_MS = 12000;
  const CLE_SESSION = 'dw_session';

  /* Comptes en ligne : seulement depuis une vraie adresse web. */
  const actif = typeof location !== 'undefined' &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');

  function disponible() {
    return actif && typeof fetch === 'function' && (typeof navigator === 'undefined' || navigator.onLine !== false);
  }

  /* Erreur normalisee : code court que le jeu traduit (voir I18N). */
  function erreur(code, status) { const e = new Error(code); e.code = code; e.status = status || 0; return e; }

  async function requete(chemin, options) {
    options = options || {};
    if (!disponible()) throw erreur('offline');
    const entetes = Object.assign({ apikey: CLE_PUBLIQUE }, options.headers || {});
    if (options.jeton) entetes.Authorization = 'Bearer ' + options.jeton;
    if (options.body !== undefined) entetes['Content-Type'] = 'application/json';

    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const minuterie = ctrl ? setTimeout(function () { ctrl.abort(); }, DELAI_MS) : null;
    let rep;
    try {
      rep = await fetch(URL_PROJET + chemin, {
        method: options.method || 'GET',
        headers: entetes,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: ctrl ? ctrl.signal : undefined,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    } catch (e) {
      throw erreur('offline');
    } finally {
      if (minuterie) clearTimeout(minuterie);
    }
    const texte = await rep.text();
    let donnees = null;
    try { donnees = texte ? JSON.parse(texte) : null; } catch (e) { donnees = texte; }
    return { ok: rep.ok, status: rep.status, data: donnees };
  }

  /* Traduit une reponse d'erreur de Supabase en code court. */
  function codeErreur(r) {
    const d = (r && r.data) || {};
    const c = d.error_code || d.code || d.error || '';
    if (r.status === 429 || c === 'over_request_rate_limit' || c === 'over_email_send_rate_limit') return 'too_many';
    if (c === 'email_not_confirmed') return 'not_confirmed';
    // service e-mail integre de Supabase : n'ecrit qu'aux membres de l'equipe
    // tant qu'aucun serveur d'envoi n'est configure (Phase 5)
    if (c === 'email_address_not_authorized') return 'not_open';
    if (c === 'captcha_failed') return 'captcha';
    if (c === 'otp_expired' || c === 'otp_disabled' || c === 'flow_state_expired') return 'link_expired';
    if (c === 'invalid_credentials' || c === 'invalid_grant') return 'bad_login';
    if (c === 'weak_password') return 'weak_password';
    if (c === 'same_password') return 'same_password';
    if (c === 'email_address_invalid' || c === 'validation_failed') return 'bad_email';
    if (c === 'user_already_exists' || c === 'email_exists') return 'exists';
    if (r.status === 401 || r.status === 403 || c === 'refresh_token_not_found' || c === 'session_not_found') return 'session';
    return 'server';
  }

  /* -------------------------------------------------------- session */
  function lireSession() {
    try { const s = JSON.parse(localStorage.getItem(CLE_SESSION)); return s && s.refresh_token ? s : null; }
    catch (e) { return null; }
  }
  function ecrireSession(d) {
    if (!d || !d.access_token) return null;
    const s = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at ? d.expires_at * 1000 : Date.now() + (Number(d.expires_in) || 3600) * 1000,
      user: d.user ? { id: d.user.id, email: d.user.email, username: (d.user.user_metadata || {}).username || '' } : null,
    };
    localStorage.setItem(CLE_SESSION, JSON.stringify(s));
    return s;
  }
  function oublierSession() { localStorage.removeItem(CLE_SESSION); }

  let renouvellement = null;
  async function renouveler() {
    const s = lireSession();
    if (!s) throw erreur('session');
    if (!renouvellement) {
      renouvellement = (async function () {
        const r = await requete('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: s.refresh_token },
        });
        if (!r.ok) {
          const c = codeErreur(r);
          // jeton refuse par le serveur : la session est finie pour de bon
          if (c === 'session' || c === 'bad_login') oublierSession();
          throw erreur(c === 'bad_login' ? 'session' : c, r.status);
        }
        return ecrireSession(r.data);
      })().finally(function () { renouvellement = null; });
    }
    return renouvellement;
  }

  /* Jeton d'acces valide, renouvele s'il expire dans la minute. */
  async function jeton() {
    let s = lireSession();
    if (!s) throw erreur('session');
    if (!s.expires_at || s.expires_at - Date.now() < 60000) s = await renouveler();
    return s.access_token;
  }

  /* Appel authentifie ; un 401 provoque un renouvellement puis un essai. */
  async function appel(chemin, options) {
    let r = await requete(chemin, Object.assign({}, options, { jeton: await jeton() }));
    if (r.status === 401) {
      await renouveler();
      r = await requete(chemin, Object.assign({}, options, { jeton: lireSession().access_token }));
    }
    return r;
  }

  function adresseRetour() { return location.origin + location.pathname; }

  /* ------------------------------------------------------- comptes */
  /* Jeton Turnstile (anti-robot) : Supabase le verifie lui-meme quand la
     protection CAPTCHA est activee dans Authentication → Attack Protection. */
  function avecCaptcha(corps, captcha) {
    if (captcha) corps.gotrue_meta_security = { captcha_token: captcha };
    return corps;
  }

  async function inscrire(email, motDePasse, pseudo, langue, captcha) {
    const r = await requete('/auth/v1/signup?redirect_to=' + encodeURIComponent(adresseRetour()), {
      method: 'POST',
      body: avecCaptcha({ email: email, password: motDePasse, data: { username: pseudo, language: langue } }, captcha),
    });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    // Confirmation obligatoire : pas de session ici. (Supabase repond de la
    // meme facon si l'adresse a deja un compte, pour ne pas reveler qui est
    // inscrit : le jeu affiche donc le meme message dans les deux cas.)
    if (r.data && r.data.access_token) ecrireSession(r.data);
    return true;
  }

  async function connecter(email, motDePasse, captcha) {
    const r = await requete('/auth/v1/token?grant_type=password', {
      method: 'POST', body: avecCaptcha({ email: email, password: motDePasse }, captcha),
    });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return ecrireSession(r.data);
  }

  async function deconnecter() {
    const s = lireSession();
    oublierSession();                       // localement, toujours
    if (!s) return;
    try {                                   // cote serveur, si possible
      await requete('/auth/v1/logout?scope=local', { method: 'POST', jeton: s.access_token });
    } catch (e) { /* hors ligne : le jeton expirera seul */ }
  }

  async function demanderReinitialisation(email, captcha) {
    const r = await requete('/auth/v1/recover?redirect_to=' + encodeURIComponent(adresseRetour()), {
      method: 'POST', body: avecCaptcha({ email: email }, captcha),
    });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return true;
  }

  async function changerMotDePasse(motDePasse) {
    const r = await appel('/auth/v1/user', { method: 'PUT', body: { password: motDePasse } });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return true;
  }

  async function renvoyerConfirmation(email, captcha) {
    const r = await requete('/auth/v1/resend?redirect_to=' + encodeURIComponent(adresseRetour()), {
      method: 'POST', body: avecCaptcha({ type: 'signup', email: email }, captcha),
    });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return true;
  }

  /* ------------------------------------------------------- profil */
  async function profil() {
    const s = lireSession();
    if (!s || !s.user) throw erreur('session');
    const r = await appel('/rest/v1/profiles?select=*&id=eq.' + encodeURIComponent(s.user.id), {});
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return Array.isArray(r.data) ? r.data[0] || null : null;
  }

  /* Envoie la progression ; le serveur garde le maximum de chaque compteur
     et renvoie le profil fusionne. */
  async function synchroniser(p) {
    const n = function (v) { v = Math.floor(Number(v) || 0); return v > 0 ? Math.min(v, 2000000000) : 0; };
    const r = await appel('/rest/v1/rpc/sync_my_progress', {
      method: 'POST',
      headers: { Accept: 'application/vnd.pgrst.object+json' },
      body: {
        p_xp: n(p.xp), p_games_played: n(p.games_played), p_best_score: n(p.best_score),
        p_correct_answers: n(p.correct_answers), p_wrong_answers: n(p.wrong_answers),
      },
    });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    return r.data;
  }

  async function supprimerCompte() {
    const r = await appel('/rest/v1/rpc/delete_my_account', { method: 'POST', body: {} });
    if (!r.ok) throw erreur(codeErreur(r), r.status);
    oublierSession();
    return true;
  }

  /* ----------------------------- lien e-mail a code (token_hash) -------
     Les e-mails pointent vers le jeu avec ?token_hash=…&type=… . On lit et
     on efface ces parametres au chargement, SANS rien verifier : le code
     n'est echange contre une session qu'apres un geste du joueur
     (verifierCode). Un antivirus qui ouvre le lien ne le consomme donc pas. */
  const TYPES = { signup: 'email', email: 'email', recovery: 'recovery', invite: 'invite',
                  magiclink: 'magiclink', email_change: 'email_change' };
  function lireLienCode() {
    if (!actif || !location.search) return null;
    const q = new URLSearchParams(location.search);
    const th = q.get('token_hash'), type = q.get('type');
    if (!th) return null;
    q.delete('token_hash'); q.delete('type');
    const reste = q.toString();
    try { history.replaceState(null, '', location.pathname + (reste ? '?' + reste : '') + location.hash); } catch (e) {}
    if (!TYPES[type] || !/^[A-Za-z0-9_-]{8,128}$/.test(th)) return { type: type || '', error: 'link_bad' };
    return { type: type, token_hash: th };
  }
  async function verifierCode(lien) {
    const r = await requete('/auth/v1/verify', {
      method: 'POST', body: { type: TYPES[lien.type], token_hash: lien.token_hash },
    });
    if (!r.ok) throw erreur(codeErreur(r) === 'server' ? 'link_expired' : codeErreur(r), r.status);
    // changement d'e-mail securise : la premiere adresse confirme sans session
    if (!r.data || !r.data.access_token) return { partiel: true };
    const s = ecrireSession(r.data);
    return { user: s.user };
  }
  async function deconnecterAutres() {
    try { await appel('/auth/v1/logout?scope=others', { method: 'POST' }); } catch (e) { /* sans gravite */ }
  }

  /* --------------------------------------- retour d'un lien e-mail ----
     Supabase renvoie le joueur sur le jeu avec, dans le fragment (#), soit
     une session (confirmation d'inscription, reinitialisation), soit une
     erreur (lien expire ou deja utilise). On lit le fragment, puis on
     l'efface aussitot de la barre d'adresse : les jetons n'y restent pas. */
  async function lireRetour() {
    if (!actif || !location.hash || location.hash.length < 2) return null;
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.has('access_token') && !h.has('error') && !h.has('error_code')) return null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }

    if (h.has('error') || h.has('error_code')) {
      return { type: h.get('type') || '', error: h.get('error_code') === 'otp_expired' ? 'link_expired' : 'link_bad' };
    }
    const brut = {
      access_token: h.get('access_token'), refresh_token: h.get('refresh_token'),
      expires_at: Number(h.get('expires_at')) || 0, expires_in: Number(h.get('expires_in')) || 3600,
    };
    // Qui est-ce ? On le demande au serveur avec le jeton recu : un jeton
    // invente ou modifie est refuse ici.
    const r = await requete('/auth/v1/user', { jeton: brut.access_token });
    if (!r.ok) return { type: h.get('type') || '', error: 'link_bad' };
    brut.user = r.data;
    ecrireSession(brut);
    return { type: h.get('type') || '', user: lireSession().user };
  }

  return Object.freeze({
    url: URL_PROJET, actif: actif, disponible: disponible, requete: requete,
    ping: async function () { try { return (await requete('/auth/v1/health')).ok; } catch (e) { return false; } },
    session: lireSession, oublierSession: oublierSession, renouveler: renouveler,
    inscrire: inscrire, connecter: connecter, deconnecter: deconnecter,
    demanderReinitialisation: demanderReinitialisation, changerMotDePasse: changerMotDePasse,
    renvoyerConfirmation: renvoyerConfirmation,
    profil: profil, synchroniser: synchroniser, supprimerCompte: supprimerCompte,
    lireRetour: lireRetour, lireLienCode: lireLienCode, verifierCode: verifierCode,
    deconnecterAutres: deconnecterAutres,
    turnstile: CLE_TURNSTILE,
  });
})();
