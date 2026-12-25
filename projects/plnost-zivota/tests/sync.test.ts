import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { current, editGauge, rate, type Board } from "../src/board.ts";
import { starter } from "../src/starter.ts";
import { Sync } from "../src/sync.ts";

const URL_ = "/api/plnost-zivota";
const FIRST = "fin-rezerva";
const SECOND = "cas-odpocinek";
const value = (b: Board, id: string) => current(b.areas.flatMap((a) => a.gauges).find((g) => g.id === id)!);
const settle = () => new Promise((r) => setTimeout(r, 15));

/** A tiny web with the same rules as functions/api/plnost-zivota.js. */
function web(opts: { canSave?: boolean } = {}) {
  const w = {
    who: "me@site.test", canSave: opts.canSave ?? true, board: null as Board | null, rev: 0, down: false, puts: 0,
    fetch: (async (_url: string, init?: RequestInit) => {
      if (w.down) throw new TypeError("offline");
      const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
      if ((init?.method ?? "GET") === "GET") return json(w.canSave ? { board: w.board, rev: w.rev, canSave: true, who: w.who } : { board: null, rev: 0, canSave: false, why: "guest" });
      w.puts++;
      const body = JSON.parse(String(init!.body));
      if (body.base !== w.rev) return json({ board: w.board, rev: w.rev }, 409);
      w.board = body.board;
      w.rev += 1;
      return json({ rev: w.rev });
    }) as unknown as typeof fetch,
  };
  return w;
}
let clock = 1000;
function device(w: { fetch: typeof fetch }, store = new Map<string, string>()) {
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const s = new Sync({ fetch: w.fetch, storage, url: URL_, delay: 1, now: () => ++clock }, starter());
  return { s, store };
}

describe("saving to the web", () => {
  test("starts with what this browser remembers", () => {
    const w = web();
    const { s, store } = device(w);
    s.change((b) => rate(b, FIRST, 4, "2026-01-01"));
    assert.equal(value(device(w, store).s.board, FIRST), 4);
  });

  test("a rating is saved in the browser at once and on the web shortly after", async () => {
    const w = web();
    const { s, store } = device(w);
    await s.pull();
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    assert.equal(value(device(w, store).s.board, FIRST), 6);
    await settle();
    assert.equal(value(w.board!, FIRST), 6);
    assert.equal(s.status, "saved");
  });

  test("another device sees it", async () => {
    const w = web();
    const phone = device(w);
    await phone.s.pull();
    phone.s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    const laptop = device(w);
    await laptop.s.pull();
    assert.equal(value(laptop.s.board, FIRST), 6);
  });

  test("an old open tab does not overwrite newer ratings", async () => {
    const w = web();
    const phone = device(w);
    const laptop = device(w);
    await phone.s.pull();
    await laptop.s.pull();
    phone.s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    laptop.s.change((b) => rate(b, SECOND, 3, "2026-01-02"));
    await settle();
    for (const b of [w.board!, laptop.s.board]) {
      assert.equal(value(b, FIRST), 6);
      assert.equal(value(b, SECOND), 3);
    }
    assert.equal(laptop.s.status, "saved");
  });

  test("an old open tab does not undo a corrected rating or a note either", async () => {
    const w = web();
    const phone = device(w);
    await phone.s.pull();
    phone.s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    const laptop = device(w);
    await laptop.s.pull();
    phone.s.change((b) => editGauge(rate(b, FIRST, 10, "2026-01-01"), FIRST, { step: "Zvýšit trvalý příkaz" }));
    await settle();
    laptop.s.change((b) => rate(b, SECOND, 3, "2026-01-01"));
    await settle();
    const gauge = w.board!.areas[0].gauges.find((g) => g.id === FIRST)!;
    assert.equal(current(gauge), 10);
    assert.equal(gauge.step, "Zvýšit trvalý příkaz");
    assert.equal(value(w.board!, SECOND), 3);
  });

  test("what changed offline is still known after the page is closed and opened again", async () => {
    const w = web();
    const phone = device(w);
    await phone.s.pull();
    phone.s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    const laptop = device(w);
    await laptop.s.pull();
    const offline = { fetch: (async () => { throw new TypeError("offline"); }) as unknown as typeof fetch };
    device(offline, laptop.store).s.change((b) => rate(b, SECOND, 3, "2026-01-01"));
    phone.s.change((b) => rate(b, FIRST, 10, "2026-01-01"));
    await settle();
    await device(w, laptop.store).s.pull();
    await settle();
    assert.equal(value(w.board!, FIRST), 10);
    assert.equal(value(w.board!, SECOND), 3);
  });

  test("ratings made offline reach the web later", async () => {
    const w = web();
    const { s } = device(w);
    await s.pull();
    w.down = true;
    s.change((b) => rate(b, FIRST, 8, "2026-01-01"));
    await settle();
    assert.equal(s.status, "offline");
    w.down = false;
    await s.pull();
    await settle();
    assert.equal(value(w.board!, FIRST), 8);
    assert.equal(s.status, "saved");
  });

  test("someone signed in with the shared password keeps ratings only in the browser", async () => {
    const w = web({ canSave: false });
    const { s, store } = device(w);
    await s.pull();
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    assert.equal(w.puts, 0);
    assert.equal(s.status, "guest");
    assert.equal(value(device(w, store).s.board, FIRST), 6);
  });

  test("a guest who then signs in with Google brings the ratings along", async () => {
    const guest = web({ canSave: false });
    const { s, store } = device(guest);
    await s.pull();
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    const w = web();
    await device(w, store).s.pull();
    await settle();
    assert.equal(value(w.board!, FIRST), 6);
  });

  test("another account in the same browser never gets the first one's ratings", async () => {
    const mine = web();
    const { s, store } = device(mine);
    await s.pull();
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();

    const theirs = web();
    theirs.who = "friend@site.test";
    const friend = device(theirs, store);
    await friend.s.pull();
    assert.equal(value(friend.s.board, FIRST), null);
    friend.s.change((b) => rate(b, SECOND, 2, "2026-01-01"));
    await settle();
    assert.equal(value(theirs.board!, FIRST), null);

    const guest = device(web({ canSave: false }), store);
    await guest.s.pull();
    assert.equal(value(guest.s.board, SECOND), null, "nor does someone with the shared password");

    const again = device(mine, store);
    await again.s.pull();
    assert.equal(value(again.s.board, FIRST), 6);
    assert.equal(value(again.s.board, SECOND), null);
  });

  test("just looking around writes nothing", async () => {
    const w = web();
    const { s } = device(w);
    await s.pull();
    await settle();
    assert.equal(w.puts, 0);
    assert.equal(s.status, "saved");
  });

  test("an expired login is reported and the rating stays in the browser", async () => {
    const w = web();
    const { s, store } = device(w);
    await s.pull();
    w.fetch = s["deps"].fetch = (async () => new Response("<!doctype html>Sign in", { status: 200 })) as unknown as typeof fetch;
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    assert.equal(s.status, "signedout");
    assert.equal(value(device(w, store).s.board, FIRST), 6);
  });

  test("tries again by itself when the web did not answer", async () => {
    const w = web();
    const { s } = device(w);
    await s.pull();
    w.down = true;
    s.change((b) => rate(b, FIRST, 8, "2026-01-01"));
    await settle();
    w.down = false;
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(value(w.board!, FIRST), 8);
  });

  test("works without the web at all", async () => {
    const w = web();
    w.fetch = (async () => new Response("<!doctype html>", { status: 404 })) as unknown as typeof fetch;
    const { s } = device(w);
    await s.pull();
    assert.equal(s.status, "local");
    s.change((b) => rate(b, FIRST, 6, "2026-01-01"));
    await settle();
    assert.equal(s.status, "local");
    assert.equal(value(s.board, FIRST), 6);
  });
});
