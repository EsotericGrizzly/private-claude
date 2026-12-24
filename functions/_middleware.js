// Login gate for the whole site (Cloudflare Pages Function).
// Visitors sign in with Google (allow-listed emails) or the shared password.
//
// Environment variables (Cloudflare Pages → Settings → Variables and Secrets):
//   SESSION_SECRET        required  long random string used to sign login cookies
//   SITE_PASSWORD         optional  enables password login
//   GOOGLE_CLIENT_ID      optional  enables Google login (with the next two)
//   GOOGLE_CLIENT_SECRET
//   ALLOWED_EMAILS        Google emails allowed in, separated by commas (or spaces / new lines)
//   SESSION_DAYS          optional  how long a login lasts (default 30)
//
// KV binding (Cloudflare Pages → Settings → Bindings → KV namespace):
//   LOGIN_KV              recommended  stores wrong-password counters. After LOCK_MAX wrong
//                         passwords from one network, password sign-in is blocked for
//                         LOCK_SECONDS. Without this binding there is no lockout.

const COOKIE = "site_session";
const STATE_COOKIE = "site_oauth_state";
const enc = new TextEncoder();
const LOCK_MAX = 20;              // wrong passwords allowed…
const LOCK_SECONDS = 4 * 60 * 60; // …then password sign-in is blocked for 4 hours

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);

  // Temporary diagnostic, answered even on locked previews: status and type of a few paths, no content.
  if (url.pathname === "/__auth/status") return deploymentStatus(env, url);

  if (!env.SESSION_SECRET) {
    return new Response("Site is locked: SESSION_SECRET is not configured.", { status: 500 });
  }

  if (url.pathname.startsWith("/__auth/")) return handleAuth(request, env, url);

  const session = await readSession(request, env);
  if (session) return ctx.next();

  const next = url.pathname + url.search;
  return redirect(`/__auth/login?next=${encodeURIComponent(next)}`);
}

async function handleAuth(request, env, url) {
  const next = safeNext(url.searchParams.get("next"));
  const googleOn = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const passwordOn = Boolean(env.SITE_PASSWORD);

  switch (url.pathname) {
    case "/__auth/login":
      if (request.method === "POST") {
        const form = await request.formData();
        const pw = String(form.get("password") || "");
        const target = safeNext(String(form.get("next") || "/"));
        const who = clientKey(request);
        const rec = await readFails(env, who);
        if (rec && rec.until > Date.now()) {
          // Locked: do not even check the password, so guessing stays useless until the lock ends.
          return loginPage({ next: target, googleOn, passwordOn, error: lockedMessage(rec.until, googleOn) }, 429);
        }
        if (passwordOn && (await equal(pw, env.SITE_PASSWORD, env))) {
          if (rec) await clearFails(env, who);
          return loginAndRedirect(env, "password", target);
        }
        const next2 = await addFail(env, who, rec);
        await new Promise((r) => setTimeout(r, 500)); // slow down guessing
        if (next2 && next2.until) {
          return loginPage({ next: target, googleOn, passwordOn, error: lockedMessage(next2.until, googleOn) }, 429);
        }
        return loginPage({ next: target, googleOn, passwordOn, error: "Wrong password." }, 401);
      }
      return loginPage({ next, googleOn, passwordOn });

    case "/__auth/google": {
      if (!googleOn) return loginPage({ next, googleOn, passwordOn, error: "Google sign-in is not configured." }, 400);
      const state = randomHex(16);
      const params = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: `${url.origin}/__auth/callback`,
        response_type: "code",
        scope: "openid email",
        state,
        prompt: "select_account",
      });
      return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, {
        "Set-Cookie": cookie(STATE_COOKIE, `${state}|${next}`, 600),
      });
    }

    case "/__auth/callback": {
      const [savedState, savedNext] = (getCookie(request, STATE_COOKIE) || "").split("|");
      const code = url.searchParams.get("code");
      const fail = (msg) => loginPage({ next: "/", googleOn, passwordOn, error: msg }, 403);
      if (!googleOn || !code || !savedState || savedState !== url.searchParams.get("state")) {
        return fail("Google sign-in failed. Please try again.");
      }
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: `${url.origin}/__auth/callback`,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) return fail("Google sign-in failed. Please try again.");
      const { id_token } = await tokenRes.json();
      // The ID token came straight from Google's token endpoint over TLS, so its claims can be trusted.
      const claims = JSON.parse(b64urlDecode(id_token.split(".")[1]));
      const email = String(claims.email || "").toLowerCase();
      if (claims.aud !== env.GOOGLE_CLIENT_ID) {
        return fail("Google sign-in is misconfigured: the token was issued for a different client. Check GOOGLE_CLIENT_ID.");
      }
      if (claims.email_verified !== true && claims.email_verified !== "true") {
        return fail(`Google has not verified ${email || "this account's email"}, so it can't be used here.`);
      }
      const allowed = allowedEmails(env);
      if (allowed.length === 0) {
        return fail("No Google accounts are allowed yet: ALLOWED_EMAILS is empty or missing in this deployment. Add it in Cloudflare (Production), then redeploy.");
      }
      if (!email || !allowed.includes(normalizeEmail(email))) {
        return fail(`${email || "This account"} is not on the allowed list (ALLOWED_EMAILS).`);
      }
      const res = await loginAndRedirect(env, email, safeNext(savedNext));
      res.headers.append("Set-Cookie", cookie(STATE_COOKIE, "", 0));
      return res;
    }

    case "/__auth/logout":
      return redirect("/__auth/login", { "Set-Cookie": cookie(COOKIE, "", 0) });

    default:
      return new Response("Not found", { status: 404 });
  }
}

// ---------- sessions ----------
async function loginAndRedirect(env, who, target) {
  const days = Number(env.SESSION_DAYS) || 30;
  const exp = Date.now() + days * 86400_000;
  const payload = `${encodeURIComponent(who)}|${exp}`;
  const sig = await hmac(env.SESSION_SECRET, payload);
  return redirect(target, { "Set-Cookie": cookie(COOKIE, `${payload}|${sig}`, days * 86400) });
}

async function readSession(request, env) {
  const raw = getCookie(request, COOKIE);
  if (!raw) return null;
  const [who, exp, sig] = raw.split("|");
  if (!who || !exp || !sig || Number(exp) < Date.now()) return null;
  const expected = await hmac(env.SESSION_SECRET, `${who}|${exp}`);
  return timingSafeEqual(sig, expected) ? decodeURIComponent(who) : null;
}

// ---------- wrong-password lockout ----------
// One counter per network: the client's IPv4 address, or the /64 prefix of its IPv6
// address (one home or phone connection gets a whole /64, so per-address would be easy to dodge).
// The counter lives for LOCK_SECONDS after the last wrong password; a correct password clears it.
// KV is eventually consistent, so a burst of parallel guesses can get a few past LOCK_MAX
// before the lock is seen everywhere. Once locked, no more KV writes happen for that network.
function clientKey(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return ip.includes(":") ? ipv6Prefix64(ip) : ip;
}
function ipv6Prefix64(ip) {
  const [head, tail = ""] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = ip.includes("::") && tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}
async function readFails(env, who) {
  if (!env.LOGIN_KV) return null;
  try { return await env.LOGIN_KV.get(`fail:${who}`, { type: "json" }); } catch (e) { console.warn("LOGIN_KV read failed", e); return null; }
}
async function addFail(env, who, rec) {
  if (!env.LOGIN_KV) { console.warn("LOGIN_KV is not bound: no wrong-password lockout."); return null; }
  const n = ((rec && rec.n) || 0) + 1;
  const next = { n, until: n >= LOCK_MAX ? Date.now() + LOCK_SECONDS * 1000 : 0 };
  try { await env.LOGIN_KV.put(`fail:${who}`, JSON.stringify(next), { expirationTtl: LOCK_SECONDS }); } catch (e) { console.warn("LOGIN_KV write failed", e); }
  return next;
}
async function clearFails(env, who) {
  try { await env.LOGIN_KV.delete(`fail:${who}`); } catch (e) { console.warn("LOGIN_KV delete failed", e); }
}
function lockedMessage(until, googleOn) {
  const min = Math.max(1, Math.ceil((until - Date.now()) / 60000));
  const left = min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
  return `Too many wrong passwords. Password sign-in is blocked for your network for ${left}.` +
    (googleOn ? " You can still sign in with Google." : "");
}

// ---------- helpers ----------
async function deploymentStatus(env, url) {
  const out = {};
  for (const path of ["/", "/index.html", "/README.md", "/_site/index.html", "/tools/build-site.sh"]) {
    const r = env.ASSETS ? await env.ASSETS.fetch(new Request(new URL(path, url.origin))) : null;
    out[path] = r ? `${r.status} ${r.headers.get("Content-Type") || ""}`.trim() : "no ASSETS binding";
  }
  return new Response(JSON.stringify(out, null, 2), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
// ALLOWED_EMAILS may be separated by commas, semicolons, spaces or new lines, with or without quotes.
function allowedEmails(env) {
  return String(env.ALLOWED_EMAILS || "")
    .split(/[\s,;]+/)
    .map((s) => normalizeEmail(s.replace(/^["'<]+|["'>]+$/g, "")))
    .filter((s) => s.includes("@"));
}
// Gmail ignores dots and "+tags" in the name part, so jane.doe@gmail.com and janedoe@gmail.com are one account.
function normalizeEmail(e) {
  e = e.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0].replace(/\./g, "");
  return `${local}@${domain}`;
}
function safeNext(n) {
  return n && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/__auth/") ? n : "/";
}
function redirect(location, headers = {}) {
  const h = new Headers({ Location: location, "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(headers)) h.append(k, v);
  return new Response(null, { status: 302, headers: h });
}
function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
function getCookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? m[1] : null;
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function equal(a, b, env) {
  return timingSafeEqual(await hmac(env.SESSION_SECRET, a), await hmac(env.SESSION_SECRET, b));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function b64urlDecode(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  return new TextDecoder().decode(Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)));
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function loginPage({ next, googleOn, passwordOn, error }, status = 200) {
  const google = googleOn
    ? `<a class="btn google" href="/__auth/google?next=${encodeURIComponent(next)}">
         <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
         Sign in with Google</a>`
    : "";
  const divider = googleOn && passwordOn ? `<div class="or"><span>or</span></div>` : "";
  const password = passwordOn
    ? `<form method="post" action="/__auth/login">
         <input type="hidden" name="next" value="${esc(next)}">
         <input type="password" name="password" placeholder="Password" autocomplete="current-password" required autofocus>
         <button class="btn primary" type="submit">Unlock</button>
       </form>`
    : "";
  const none = !googleOn && !passwordOn ? `<p class="err">No sign-in method is configured.</p>` : "";
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Sign in</title>
<style>
  :root { color-scheme: light dark; --fg:#111827; --bg:#f3f4f6; --card:#fff; --line:#e5e7eb; }
  @media (prefers-color-scheme: dark) { :root { --fg:#f3f4f6; --bg:#0b0f17; --card:#151b26; --line:#2a3342; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:var(--bg); color:var(--fg);
         font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; padding:20px; }
  .card { width:100%; max-width:360px; background:var(--card); border:1px solid var(--line); border-radius:14px; padding:32px 28px; }
  h1 { font-size:22px; margin:0 0 4px; } p.sub { margin:0 0 24px; opacity:.65; font-size:14px; }
  .btn { display:flex; align-items:center; justify-content:center; gap:10px; width:100%; padding:11px 14px; border-radius:9px;
         font:600 15px/1 inherit; cursor:pointer; text-decoration:none; border:1px solid var(--line); }
  .google { background:var(--card); color:var(--fg); } .google:hover { border-color:currentColor; }
  .primary { background:var(--fg); color:var(--card); border-color:var(--fg); margin-top:10px; }
  input { width:100%; padding:11px 12px; border-radius:9px; border:1px solid var(--line); background:transparent; color:inherit; font:inherit; }
  input:focus { outline:2px solid var(--fg); outline-offset:1px; }
  .or { display:flex; align-items:center; gap:12px; margin:20px 0; font-size:13px; opacity:.55; }
  .or::before, .or::after { content:""; flex:1; height:1px; background:currentColor; opacity:.4; }
  .err { color:#dc2626; font-size:14px; margin:0 0 16px; }
</style></head>
<body><main class="card">
  <h1>Private projects</h1><p class="sub">Sign in to continue.</p>
  ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
  ${google}${divider}${password}${none}
</main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
