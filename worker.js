/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run "npm run dev" in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run "npm run deploy" to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

export default {
  async fetch(request, env) {
    const ALLOWED_ORIGIN = "https://bartastro.github.io"
    // CORS-headers zodat je browserpagina vanaf bijv. GitHub Pages mag posten
    const corsHeaders = {
      "Access-Control-Allow-Origin": "https://bartastro.github.io",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Debug-Token",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
    }

    // Hier controleer je de Origin-header voor POST-verzoeken:
    const origin = request.headers.get("origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden origin", { status: 403, headers: corsHeaders });
    }

    const token = request.headers.get("x-debug-token") || "";
    if (!env.DEBUG_TOKEN || token !== env.DEBUG_TOKEN) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }

    // 4. Rate-limiting (voorkomt flooding naar Discord)
    if (env.MY_RATE_LIMITER) {
      const clientIp = request.headers.get("cf-connecting-ip") || "unknown";
      const { success } = await env.MY_RATE_LIMITER.limit({ key: clientIp });

      if (!success) {
        return new Response("Too Many Requests", { status: 429, headers: corsHeaders });
      }
    }

    if (!env.DISCORD_WEBHOOK_URL) {
      return new Response("Webhook niet geconfigureerd", { status: 500, headers: corsHeaders });
    }

    let data = {};
    try {
      data = await request.json();
    } catch {
      return new Response("Ongeldige JSON", { status: 400, headers: corsHeaders });
    }
    
    const lokaleTijd = new Intl.DateTimeFormat("nl-BE", {
      timeZone: "Europe/Brussels",
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date());
    const cf = request.cf || {};
    const locatie = [cf.city, cf.region, cf.country].filter(Boolean).join(", ");
    const ua = request.headers.get("user-agent") || "";
    const isWaarschijnlijkeScanner =
      /bot|crawler|spider|preview|headless|slurp|facebookexternalhit|whatsapp|telegram|discordbot|curl|python-requests/i.test(ua) ||
      /Council Bluffs/i.test(locatie);
    const taalRegel =
      data.urlLng || data.browserLang || data.browserLanguages
        ? `**Taal:** URL \`${String(data.urlLng || "-").slice(0, 15)}\` | Browser \`${String(data.browserLang || "-").slice(0, 25)}\`${
            data.browserLanguages ? ` (${String(data.browserLanguages).slice(0, 80)})` : ""
          }`
        : null;
  
    // Alleen schone technische debug-velden overnemen
    const regels = [
      `**Tijd:** ${lokaleTijd}`,
      data.version ? `**Versie:** \`${String(data.version).slice(0, 30)}\`` : null,
      locatie ? `**Locatie (bij benadering):** ${String(locatie).slice(0, 120)}` : null,
      isWaarschijnlijkeScanner ? "**Bron-indicatie:** Mogelijke scanner / preview" : null,
      taalRegel,
      data.browserTimeZone ? `**Tijdzone browser:** \`${String(data.browserTimeZone).slice(0, 60)}\`` : null,
      data.os ? `**OS:** ${String(data.os).slice(0, 50)}` : null,
      data.isPhone !== undefined ? `**Telefoon:** ${data.isPhone ? "ja" : "nee"}` : null,
      data.innerWidth !== undefined && data.innerHeight !== undefined
        ? `**Venster:** ${String(data.innerWidth).slice(0, 20)} x ${String(data.innerHeight).slice(0, 20)}`
        : null,
      data.screenWidth !== undefined && data.screenHeight !== undefined
        ? `**Scherm:** ${String(data.screenWidth).slice(0, 20)} x ${String(data.screenHeight).slice(0, 20)}`
        : null,
      data.dpr !== undefined ? `**DPR:** ${String(data.dpr).slice(0, 20)}` : null,
      data.calculatedZoom !== undefined ? `**Zoom:** ${String(data.calculatedZoom).slice(0, 50)}` : null,
      data.pointCount !== undefined ? `**Punten:** ${String(data.pointCount).slice(0, 50)}` : null,
      data.profile ? `**Profiel:** \`${String(data.profile).slice(0, 80)}\`` : null,
      data.error ? `**Fout:** ${String(data.error).slice(0, 300)}` : null,
      data.referrer ? `**Referrer:** \`${String(data.referrer).slice(0, 300)}\`` : null,
      data.targetUrl ? `**Doel:** \`${String(data.targetUrl).slice(0, 400)}\`` : null,
    ].filter(Boolean);

    const content = (regels.join("\n") || "Lege debug-payload").slice(0, 1900);

    try {
      const discordRes = await fetch(env.DISCORD_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });

      if (!discordRes.ok) {
        return new Response("Discord-fout", { status: 502, headers: corsHeaders });
      }
    } catch {
      return new Response("Kon Discord niet bereiken", { status: 502, headers: corsHeaders });
    }

    return new Response(null, { status: 204, headers: corsHeaders });
  },
};