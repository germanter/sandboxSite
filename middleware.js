import gate from "./gate.config.js";

const COOKIE = "gate_ok";
const PUBLIC = /^\/(assets\/|ads\.txt$|robots\.txt$|google[0-9a-f]+\.html$|privacy$|tos$|legal\/)/;
const BOTS = /Googlebot|Mediapartners-Google|AdsBot-Google|bingbot/i;
const enc = new TextEncoder();

export default async function middleware(req) {
  const url = new URL(req.url);
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // returning nothing = continue to the site
  if (!gate.enabled || !secret || !gate.hosts.includes(url.hostname)) return;
  if (url.pathname === "/__gate" && req.method === "POST") return verify(req, secret);
  if (PUBLIC.test(url.pathname)) return;
  if (gate.allowSearchBots && BOTS.test(req.headers.get("user-agent") || "")) return;
  if (await hasPass(req, secret)) return;
  return new Response(page(), {
    status: 403,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function hasPass(req, secret) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|; )gate_ok=(\d+)\.([0-9a-f]{64})/);
  if (!m || Number(m[1]) < Date.now()) return false;
  const sig = new Uint8Array(m[2].match(/../g).map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", await hmacKey(secret), sig, enc.encode(m[1]));
}

async function verify(req, secret) {
  const token = await req.text();
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token, remoteip: req.headers.get("x-real-ip") || "" }),
  });
  const data = await res.json();
  if (!data.success) return new Response("denied", { status: 403 });
  const exp = String(Date.now() + gate.hours * 3600000);
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(exp));
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const maxAge = gate.hours * 3600;
  return new Response("ok", {
    headers: { "set-cookie": COOKIE + "=" + exp + "." + hex + "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Lax" },
  });
}

function page() {
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex"><title>Checking your browser</title>',
    '<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:system-ui,sans-serif;background:#f1f5f9;color:#334155;text-align:center}</style>',
    '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script></head><body>',
    '<h1>Dumbux</h1><p id="msg">Checking that you are human...</p>',
    '<div class="cf-turnstile" data-sitekey="' + gate.sitekey + '" data-callback="passed"></div>',
    '<script>async function passed(token) {',
    'const r = await fetch("/__gate", { method: "POST", body: token });',
    'if (r.ok) location.reload(); else document.getElementById("msg").textContent = "Verification failed. Please refresh the page.";',
    '}</script></body></html>',
  ].join("\n");
}
