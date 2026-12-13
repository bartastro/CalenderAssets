export default {
  async fetch(request, env) {
    // CORS-headers zodat je browserpagina vanaf bijv. GitHub Pages mag posten
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*", // Of vervang door je exacte domein, bijv. "https://bartastro.github.io"
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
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

    // Alleen schone technische debug-velden overnemen
    const regels = [
      `**Tijd:** ${new Date().toISOString()}`,
      data.calculatedZoom !== undefined ? `**Zoom:** ${String(data.calculatedZoom).slice(0, 50)}` : null,
      data.pointCount !== undefined ? `**Punten:** ${String(data.pointCount).slice(0, 50)}` : null,
      data.error ? `**Fout:** ${String(data.error).slice(0, 300)}` : null,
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