// Private life-fulfilment ratings for /plnost-zivota/.
//
// The repo is public, so the ratings live in Cloudflare KV (binding LOGIN_KV), one record per
// Google account: key "plnost-zivota:<email>". The login gate in functions/_middleware.js runs
// before this function and sets ctx.data.who / ctx.data.owner. The shared password is a guest:
// it cannot read or write anything here, its ratings stay in the browser.
//
//   GET  /api/plnost-zivota  → { board, rev, canSave, who?, why? }
//   PUT  /api/plnost-zivota  ← { board, base }   base = the rev this board was built on
//                            → { rev }, or 409 { board, rev } when another device saved in the meantime

const MAX_BYTES = 200_000;
const keyFor = (data) => `plnost-zivota:${data.who}`;

export async function onRequestGet({ env, data }) {
  if (!data.owner) return json({ board: null, rev: 0, canSave: false, why: "guest" });
  if (!env.LOGIN_KV) return json({ board: null, rev: 0, canSave: false, why: "storage" });
  try {
    const rec = await env.LOGIN_KV.get(keyFor(data), { type: "json" });
    return json({ board: rec?.board ?? null, rev: rec?.rev ?? 0, canSave: true, who: data.who });
  } catch (e) {
    return unavailable(e);
  }
}

export async function onRequestPut({ request, env, data }) {
  if (!data.owner) return json({ error: "Na web se ukládá jen po přihlášení přes Google." }, 403);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Špatný původ požadavku." }, 403);
  if (!env.LOGIN_KV) return json({ error: "Úložiště na webu není zapojené (chybí KV binding LOGIN_KV)." }, 503);

  const text = await request.text();
  if (text.length > MAX_BYTES) return json({ error: "Dat je moc." }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Neplatný JSON." }, 400);
  }
  if (!body?.board || !Array.isArray(body.board.areas)) return json({ error: "Chybí oblasti." }, 400);

  try {
    const now = await env.LOGIN_KV.get(keyFor(data), { type: "json" });
    if ((now?.rev ?? 0) !== body.base) return json({ board: now?.board ?? null, rev: now?.rev ?? 0 }, 409);
    const rev = Math.max(Date.now(), (now?.rev ?? 0) + 1);
    await env.LOGIN_KV.put(keyFor(data), JSON.stringify({ board: body.board, rev }));
    return json({ rev });
  } catch (e) {
    return unavailable(e);
  }
}

function unavailable(e) {
  console.warn("plnost-zivota: KV failed", e);
  return json({ error: "Úložiště teď neodpovídá." }, 503);
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
