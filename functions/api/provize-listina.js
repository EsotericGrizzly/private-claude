// Private commission sheet ("provizní listina") for /provize-dashboard/.
//
// The repo is public, so it holds no commission rates. The real sheet lives in Cloudflare KV
// (binding LOGIN_KV, key KEY below) and is only served to signed-in visitors: the login gate in
// functions/_middleware.js runs before this function and sets ctx.data.who / ctx.data.owner.
//
//   GET  /api/provize-listina  → { listina, updated, canSave, storage }
//   PUT  /api/provize-listina  ← { listina }   only for the owner (Google account on ALLOWED_EMAILS)
//
// Deals (client names and amounts) never come here: they stay in the visitor's browser.

const KEY = "provize-dashboard:listina";
const MAX_BYTES = 200_000;

export async function onRequestGet({ env, data }) {
  const kv = env.LOGIN_KV;
  if (!kv) return json({ listina: null, updated: 0, canSave: false, storage: false });
  let rec = null;
  try {
    rec = await kv.get(KEY, { type: "json" });
  } catch (e) {
    console.warn("provize-listina: KV read failed", e);
  }
  return json({ listina: rec?.listina ?? null, updated: rec?.updated ?? 0, canSave: !!data.owner, storage: true });
}

export async function onRequestPut({ request, env, data }) {
  const kv = env.LOGIN_KV;
  if (!kv) return json({ error: "Úložiště na webu není zapojené (chybí KV binding LOGIN_KV)." }, 503);
  if (!data.owner) return json({ error: "Listinu na webu může měnit jen vlastník přihlášený přes Google." }, 403);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Špatný původ požadavku." }, 403);

  const text = await request.text();
  if (text.length > MAX_BYTES) return json({ error: "Listina je moc velká." }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Neplatný JSON." }, 400);
  }
  const l = body && body.listina;
  if (!l || typeof l !== "object" || !Array.isArray(l.positions) || !Array.isArray(l.products) || !l.positions.length) {
    return json({ error: "Neplatná listina: chybí pozice nebo produkty." }, 400);
  }
  const rec = { listina: l, updated: Date.now() };
  await kv.put(KEY, JSON.stringify(rec));
  return json({ ok: true, updated: rec.updated });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
