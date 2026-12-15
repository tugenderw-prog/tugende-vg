// =====================================================================
//  DUTWARE! — e-mail de bienvenue (Phase 5)
//
//  Appelee par la base (trigger on_auth_email_confirmed, via pg_net) quand
//  un joueur confirme son adresse. Envoie UNE fois un e-mail de bienvenue
//  par Resend, dans la langue du joueur.
//
//  Securite :
//  - Aucune cle dans le code. Secrets de la fonction (tableau de bord
//    Supabase → Edge Functions → Secrets), poses par le proprietaire :
//      RESEND_API_KEY   cle API Resend (envoi seulement)
//      EMAIL_FROM       ex. "DUTWARE! <onboarding@resend.dev>", plus tard
//                       "DUTWARE! <auth@mail.mondomaine.rw>"
//      SITE_URL         adresse du jeu (bouton « Jouer »)
//      EMAIL_REPLY_TO   (facultatif) adresse surveillee pour les reponses
//    SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
//  - Pas de JWT (l'appel vient de la base), donc chaque appel est sans
//    risque par construction : public.claim_welcome_email() ne renvoie un
//    destinataire QUE pour un compte confirme qui n'a jamais recu de
//    bienvenue, et le marque aussitot. Rejouer l'appel n'envoie rien.
//  - Rien de personnel n'est ecrit dans les journaux (ni e-mail, ni cle).
// =====================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";
import { WELCOME } from "./template.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function echapper(t: string): string {
  return t.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function reponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reponse(405, "method not allowed");

  let userId = "";
  try {
    userId = String((await req.json())?.user_id ?? "");
  } catch {
    return reponse(400, "bad request");
  }
  if (!UUID.test(userId)) return reponse(400, "bad request");

  const cle = Deno.env.get("RESEND_API_KEY");
  const expediteur = Deno.env.get("EMAIL_FROM");
  const site = Deno.env.get("SITE_URL");
  const repondreA = Deno.env.get("EMAIL_REPLY_TO");
  if (!cle || !expediteur || !site) {
    console.error("welcome-email: secrets manquants (RESEND_API_KEY, EMAIL_FROM ou SITE_URL)");
    return reponse(500, "not configured");
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  // Reserve l'envoi (une seule fois par compte confirme).
  const { data, error } = await admin.rpc("claim_welcome_email", { p_user: userId });
  if (error) {
    console.error("welcome-email: claim a echoue", error.code);
    return reponse(500, "claim failed");
  }
  const dest = Array.isArray(data) ? data[0] : null;
  if (!dest?.email) return reponse(200, "nothing to send");

  const langue = dest.language === "fr" ? "fr" : "en"   // e-mails : anglais ou francais seulement;
  const modele = WELCOME[langue];
  const nom = echapper(String(dest.username || "DUTWARE!").slice(0, 24));
  const html = modele.html.replaceAll("{{name}}", nom).replaceAll("{{site}}", echapper(site));

  const envoi = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: expediteur,
      to: [dest.email],
      subject: modele.subject,
      html,
      ...(repondreA ? { reply_to: repondreA } : {}),
    }),
  });

  if (!envoi.ok) {
    // On libere la reservation pour qu'un nouvel essai reste possible.
    await admin.rpc("release_welcome_email", { p_user: userId });
    console.error("welcome-email: Resend a refuse l'envoi", envoi.status);
    return reponse(502, "send failed");
  }
  return reponse(200, "sent");
});
