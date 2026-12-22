const APP_NAME = "EARNDAILYX";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders()
    }
  });
}

async function serveAsset(request, env) {
  if (!env.ASSETS) return null;
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (url.pathname === "/api/health") {
      return json({ success: true, app: APP_NAME, status: "online" });
    }

    if (url.pathname === "/api") {
      return json({ success: true, app: APP_NAME, message: "EARNDAILYX API is running." });
    }

    const asset = await serveAsset(request, env);
    if (asset) return asset;

    return json({ success: false, error: "Not found." }, 404);
  }
};
