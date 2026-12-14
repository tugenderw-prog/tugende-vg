/* =====================================================================
   DUTWARE! — connexion a Supabase (Phase 3)

   Seules l'adresse du projet et la cle PUBLIQUE (publishable) figurent
   ici : elles sont faites pour etre vues par le navigateur. La securite
   repose sur les regles RLS de la base (voir supabase/migrations/), pas
   sur le secret de cette cle. Aucune cle secrete / service_role ici,
   jamais.

   Pas de bibliotheque externe : de simples requetes fetch, pour que la
   version hors ligne (un seul fichier HTML) reste autonome.

   IMPORTANT : ce module ne contacte Supabase QUE si on l'appelle. Rien
   n'est envoye au chargement du jeu — la notice legale promet que le jeu
   n'envoie rien. Les comptes (Phase 4) devront mettre cette notice a jour
   avant le premier appel automatique.
   ===================================================================== */
const DutwareCloud = (function () {
  'use strict';

  const URL_PROJET = 'https://wunxkquqesziznphight.supabase.co';
  const CLE_PUBLIQUE = 'sb_publishable_GI6yVHPfHraEE_kGCP6O-A_3wQtroc5';
  const DELAI_MS = 10000;

  function disponible() {
    return typeof fetch === 'function' && typeof navigator !== 'undefined' && navigator.onLine !== false;
  }

  /* Requete vers Supabase. jeton = jeton de session de l'utilisateur
     connecte (Phase 4) ; sans jeton, seule la cle publique est envoyee. */
  async function requete(chemin, options) {
    options = options || {};
    if (!disponible()) throw new Error('hors ligne');
    const entetes = Object.assign({ apikey: CLE_PUBLIQUE }, options.headers || {});
    if (options.jeton) entetes.Authorization = 'Bearer ' + options.jeton;
    if (options.body !== undefined) entetes['Content-Type'] = 'application/json';

    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const minuterie = ctrl ? setTimeout(function () { ctrl.abort(); }, DELAI_MS) : null;
    try {
      const rep = await fetch(URL_PROJET + chemin, {
        method: options.method || 'GET',
        headers: entetes,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: ctrl ? ctrl.signal : undefined,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      const texte = await rep.text();
      let donnees = null;
      try { donnees = texte ? JSON.parse(texte) : null; } catch (e) { donnees = texte; }
      return { ok: rep.ok, status: rep.status, data: donnees };
    } finally {
      if (minuterie) clearTimeout(minuterie);
    }
  }

  /* Verifie que Supabase repond. Renvoie true / false, ne leve jamais. */
  async function ping() {
    try {
      const r = await requete('/auth/v1/health');
      return r.ok;
    } catch (e) {
      return false;
    }
  }

  return Object.freeze({ url: URL_PROJET, disponible: disponible, requete: requete, ping: ping });
})();
