/**
 * api/productboard.js — Vercel Serverless Proxy
 *
 * Forwards requests to the ProductBoard API v2 using the token
 * stored in Vercel environment variables.
 *
 * Usage: GET /api/productboard?path=%2Fv2%2Fentities%3Ftype%5B%5D%3Dfeature
 * The path param must be fully encoded — we extract it from the raw URL
 * to avoid Vercel splitting on nested ? characters.
 */

const https = require("https");
const PB_API_HOST = "api.productboard.com";

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "GET") { res.status(405).json({ error: "Method not allowed" }); return; }

  const apiToken = process.env.PRODUCTBOARD_API_TOKEN;
  if (!apiToken) { res.status(500).json({ error: "PRODUCTBOARD_API_TOKEN is not configured." }); return; }

  // Extract the path param from the raw URL to preserve encoded ? and & chars
  // req.url looks like: /api/productboard?path=%2Ffeatures%3Flimit%3D100
  const rawUrl = req.url || "";
  const pathMatch = rawUrl.match(/[?&]path=([^&]*)/);
  if (!pathMatch) {
    res.status(400).json({ error: "Missing required query param: path" });
    return;
  }

  // Decode once — this gives us the PB path with its own ? and & intact
  const pbPath = decodeURIComponent(pathMatch[1]);

  if (!pbPath) {
    res.status(400).json({ error: "Empty path param" });
    return;
  }

  // Allow ?xv=1 on the proxy URL to downgrade to v1 (for debugging only — v1 sunsets 2026-07-08)
  const xvMatch = rawUrl.match(/[?&]xv=(\d+)/);
  const pbVersion = xvMatch ? xvMatch[1] : "2";

  console.log(`Proxying: GET https://${PB_API_HOST}${pbPath} (X-Version: ${pbVersion})`);

  await new Promise((resolve) => {
    const options = {
      hostname: PB_API_HOST,
      path: pbPath,
      method: "GET",
      headers: {
        "Authorization": `Bearer ${apiToken}`,
        "X-Version": pbVersion,
        "Accept": "application/json",
      },
    };

    const proxyReq = https.request(options, (proxyRes) => {
      console.log(`ProductBoard response: ${proxyRes.statusCode} for ${pbPath}`);
      res.status(proxyRes.statusCode);
      res.setHeader("Content-Type", "application/json");
      proxyRes.pipe(res);
      proxyRes.on("end", resolve);
    });

    proxyReq.on("error", (err) => {
      console.error(`Proxy error: ${err.message}`);
      res.status(502).json({ error: err.message });
      resolve();
    });

    proxyReq.end();
  });
};