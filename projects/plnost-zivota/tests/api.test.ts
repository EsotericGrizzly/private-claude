import assert from "node:assert/strict";
import { describe, test } from "node:test";
// The website's function lives outside this folder, because Cloudflare Pages looks for it there.
import { onRequestGet, onRequestPut } from "../../../functions/api/plnost-zivota.js";

const SITE = "https://site.test";
const BOARD = { v: 1, updated: 1, areas: [{ id: "a", name: "A", gauges: [] }] };
const kv = () => {
  const m = new Map<string, string>();
  return { m, get: async (k: string) => JSON.parse(m.get(k) ?? "null"), put: async (k: string, v: string) => void m.set(k, v) };
};
const me = { who: "me@site.test", owner: true };
const friend = { who: "friend@site.test", owner: true };
const guest = { who: "password", owner: false };
const get = async (LOGIN_KV: unknown, data: object) => {
  const r = await onRequestGet({ env: { LOGIN_KV }, data } as never);
  return { status: r.status, body: await r.json() };
};
const put = async (LOGIN_KV: unknown, data: object, body: unknown, origin = SITE) => {
  const request = new Request(`${SITE}/api/plnost-zivota`, { method: "PUT", headers: { Origin: origin }, body: typeof body === "string" ? body : JSON.stringify(body) });
  const r = await onRequestPut({ request, env: { LOGIN_KV }, data } as never);
  return { status: r.status, body: await r.json() };
};

describe("the private store", () => {
  test("an owner starts empty and gets back what they saved", async () => {
    const store = kv();
    assert.deepEqual((await get(store, me)).body, { board: null, rev: 0, canSave: true, who: "me@site.test" });
    const saved = await put(store, me, { board: BOARD, base: 0 });
    assert.equal(saved.status, 200);
    const back = await get(store, me);
    assert.deepEqual(back.body, { board: BOARD, rev: saved.body.rev, canSave: true, who: "me@site.test" });
  });

  test("every account has its own board", async () => {
    const store = kv();
    await put(store, me, { board: BOARD, base: 0 });
    assert.equal((await get(store, friend)).body.board, null);
  });

  test("the shared password neither reads nor writes anything", async () => {
    const store = kv();
    await put(store, me, { board: BOARD, base: 0 });
    assert.deepEqual((await get(store, guest)).body, { board: null, rev: 0, canSave: false, why: "guest" });
    assert.equal((await put(store, guest, { board: BOARD, base: 0 })).status, 403);
    assert.equal(store.m.size, 1);
  });

  test("a write based on an old version is refused and gets the current one", async () => {
    const store = kv();
    const first = await put(store, me, { board: BOARD, base: 0 });
    const late = await put(store, me, { board: { ...BOARD, updated: 9 }, base: 0 });
    assert.equal(late.status, 409);
    assert.deepEqual(late.body.board, BOARD);
    assert.equal(late.body.rev, first.body.rev);
    assert.equal((await put(store, me, { board: { ...BOARD, updated: 9 }, base: first.body.rev })).status, 200);
  });

  test("two saves in the same millisecond still get different versions", async () => {
    const store = kv();
    const a = await put(store, me, { board: BOARD, base: 0 });
    const b = await put(store, me, { board: BOARD, base: a.body.rev });
    assert.ok(b.body.rev > a.body.rev);
  });

  test("refuses other sites, broken data and huge data", async () => {
    const store = kv();
    assert.equal((await put(store, me, { board: BOARD, base: 0 }, "https://evil.test")).status, 403);
    assert.equal((await put(store, me, "{nope")).status, 400);
    assert.equal((await put(store, me, { board: { areas: "x" }, base: 0 })).status, 400);
    assert.equal((await put(store, me, { board: { ...BOARD, pad: "x".repeat(300_000) }, base: 0 })).status, 413);
    assert.equal(store.m.size, 0);
  });

  test("says so when the store is not connected or does not answer", async () => {
    assert.deepEqual((await get(undefined, me)).body, { board: null, rev: 0, canSave: false, why: "storage" });
    assert.equal((await put(undefined, me, { board: BOARD, base: 0 })).status, 503);
    const broken = { get: async () => { throw new Error("down"); }, put: async () => {} };
    assert.equal((await get(broken, me)).status, 503);
    assert.equal((await put(broken, me, { board: BOARD, base: 0 })).status, 503);
  });
});
