/* =====================================================================
   DUTWARE! — Worker d'entree (Cloudflare)

   Un seul role : refuser le HTTP en clair. workers.dev servait le jeu sur
   http:// avec un 200, que quelqu'un sur un Wi-Fi public pouvait modifier
   au passage ; l'en-tete HSTS ne protege que les visiteurs deja venus en
   https. Toute requete http:// recoit donc une redirection permanente vers
   la meme adresse en https://.

   Tout le reste est servi tel quel par les fichiers statiques (dist/web),
   avec les en-tetes de _headers.
   ===================================================================== */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
