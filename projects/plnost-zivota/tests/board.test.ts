import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  addArea, addGauge, areaScore, boardScore, current, editArea, editGauge, fmt, history, merge, nextUp, parseBoard,
  putBack, rate, removeArea, removeGauge, type Board, type Gauge, type Rating,
} from "../src/board.ts";
import { starter } from "../src/starter.ts";

const g = (id: string, ...log: Rating[]): Gauge => ({ id, name: id, ten: "", step: "", log });
const board = (areas: Record<string, Gauge[]>, updated = 1): Board => ({
  v: 1, updated, areas: Object.entries(areas).map(([id, gauges]) => ({ id, name: id, gauges })),
});
const find = (b: Board, id: string) => b.areas.flatMap((a) => a.gauges).find((x) => x.id === id);

describe("rating", () => {
  test("adds a rating to one gauge and leaves the rest alone", () => {
    const b = board({ A: [g("a"), g("b", ["2026-01-01", 4])] });
    const after = rate(b, "a", 7, "2026-01-02");
    assert.equal(current(find(after, "a")!), 7);
    assert.deepEqual(find(after, "b"), find(b, "b"));
    assert.deepEqual(find(b, "a")!.log, [], "the original board must not change");
  });

  test("a second rating on the same day replaces the first", () => {
    const b = rate(rate(board({ A: [g("a")] }), "a", 3, "2026-01-02"), "a", 5, "2026-01-02");
    assert.deepEqual(find(b, "a")!.log, [["2026-01-02", 5]]);
  });

  test("keeps the log in date order", () => {
    const b = rate(board({ A: [g("a", ["2026-02-01", 6])] }), "a", 2, "2026-01-01");
    assert.deepEqual(find(b, "a")!.log, [["2026-01-01", 2], ["2026-02-01", 6]]);
    assert.equal(current(find(b, "a")!), 6);
  });
});

describe("scores", () => {
  test("an area is the average of its rated gauges", () => {
    const b = board({ A: [g("a", ["2026-01-01", 4]), g("b", ["2026-01-01", 7]), g("c")] });
    assert.equal(areaScore(b.areas[0]), 5.5);
  });

  test("an area without ratings has no score", () => {
    assert.equal(areaScore(board({ A: [g("a")] }).areas[0]), null);
    assert.equal(boardScore(board({ A: [g("a")] })), null);
  });

  test("every area weighs the same, however many gauges it has", () => {
    const b = board({ A: [g("a", ["2026-01-01", 2])], B: [g("b", ["2026-01-01", 8]), g("c", ["2026-01-01", 8]), g("d", ["2026-01-01", 8])], C: [g("e")] });
    assert.equal(boardScore(b), 5);
  });
});

describe("where to go next", () => {
  test("lowest first, and in a tie the gauge from the weaker area", () => {
    const b = board({
      Strong: [g("s1", ["2026-01-01", 3]), g("s2", ["2026-01-01", 9])],
      Weak: [g("w1", ["2026-01-01", 3]), g("w2", ["2026-01-01", 4])],
    });
    assert.deepEqual(nextUp(b, 3).map((n) => n.gauge.id), ["w1", "s1", "w2"]);
  });

  test("skips what is not rated and what is already at ten", () => {
    const b = board({ A: [g("a"), g("b", ["2026-01-01", 10]), g("c", ["2026-01-01", 9])] });
    assert.deepEqual(nextUp(b, 5).map((n) => n.gauge.id), ["c"]);
  });
});

describe("history", () => {
  test("has a point for every day something was rated and carries older ratings forward", () => {
    const b = board({ A: [g("a", ["2026-01-01", 4], ["2026-03-01", 8]), g("b", ["2026-01-01", 6], ["2026-02-01", 8])] });
    assert.deepEqual(history(b.areas), [
      { date: "2026-01-01", score: 5 },
      { date: "2026-02-01", score: 6 },
      { date: "2026-03-01", score: 8 },
    ]);
  });

  test("a gauge rated for the first time later does not make the line jump", () => {
    const b = board({ A: [g("a", ["2026-01-01", 8])], B: [g("b", ["2026-02-01", 2])] });
    assert.deepEqual(history(b.areas).map((p) => p.score), [5, 5]);
  });

  test("is empty when nothing is rated", () => {
    assert.deepEqual(history(board({ A: [g("a")] }).areas), []);
  });
});

describe("numbers in Czech", () => {
  test("one decimal with a comma", () => {
    assert.equal(fmt(6.5), "6,5");
    assert.equal(fmt(7), "7,0");
    assert.equal(fmt(10 / 3), "3,3");
  });
  test("shows ten only when it really is ten", () => {
    assert.equal(fmt(9.97), "9,9");
    assert.equal(fmt(10), "10");
  });
  test("a dash when there is no score", () => assert.equal(fmt(null), "–"));
});

describe("editing", () => {
  test("areas and gauges can be added and renamed", () => {
    let b = addArea(board({}), "x", "Zdraví");
    b = addGauge(b, "x", "y", "Spánek");
    b = editGauge(editArea(b, "x", "Zdraví a energie"), "y", { ten: "Budím se odpočatý.", step: "Zhasnout v jedenáct" });
    assert.deepEqual(b.areas, [{ id: "x", name: "Zdraví a energie", gauges: [{ id: "y", name: "Spánek", ten: "Budím se odpočatý.", step: "Zhasnout v jedenáct", log: [] }] }]);
  });

  test("areas and gauges can be removed", () => {
    const b = board({ A: [g("a"), g("b")], B: [g("c")] });
    assert.deepEqual(removeArea(removeGauge(b, "a"), "B").areas.map((a) => a.gauges.map((x) => x.id)), [["b"]]);
  });
});

describe("taking a removal back", () => {
  const before = board({ A: [g("a", ["2026-01-01", 4]), g("b")], B: [g("c")], C: [] });

  test("returns a gauge to its place and keeps what was rated meanwhile", () => {
    const now = rate(removeGauge(before, "a"), "b", 9, "2026-01-02");
    assert.deepEqual(putBack(now, before, "a").areas[0].gauges.map((x) => [x.id, current(x)]), [["a", 4], ["b", 9]]);
  });

  test("returns an area to its place", () => {
    const back = putBack(removeArea(before, "B"), before, "B");
    assert.deepEqual(back.areas.map((a) => [a.id, a.gauges.length]), [["A", 2], ["B", 1], ["C", 0]]);
  });
});

describe("joining two devices", () => {
  // Both devices last agreed on this.
  const base = board({ A: [g("a", ["2026-01-01", 4]), g("b", ["2026-01-01", 5])], B: [g("c", ["2026-01-01", 6])] }, 10);
  const at = (b: Board, updated: number): Board => ({ ...b, updated });

  test("keeps ratings from both", () => {
    const phone = at(rate(base, "a", 6, "2026-02-01"), 20);
    const laptop = at(rate(base, "b", 9, "2026-02-02"), 30);
    for (const m of [merge(base, phone, laptop), merge(base, laptop, phone)]) {
      assert.deepEqual(find(m, "a")!.log, [["2026-01-01", 4], ["2026-02-01", 6]]);
      assert.deepEqual(find(m, "b")!.log, [["2026-01-01", 5], ["2026-02-02", 9]]);
      assert.equal(m.updated, 30);
    }
  });

  test("an old tab that changes something else does not undo a corrected rating or a note", () => {
    const phone = at(editGauge(rate(base, "a", 10, "2026-01-01"), "a", { step: "Zavolat" }), 20);
    const oldTab = at(rate(base, "c", 2, "2026-01-01"), 30);
    for (const m of [merge(base, phone, oldTab), merge(base, oldTab, phone)]) {
      assert.equal(current(find(m, "a")!), 10);
      assert.equal(find(m, "a")!.step, "Zavolat");
      assert.equal(current(find(m, "c")!), 2);
    }
  });

  test("when both changed the same thing, the later change wins", () => {
    const early = at(editGauge(rate(base, "a", 2, "2026-01-01"), "a", { step: "staré" }), 20);
    const late = at(editGauge(rate(base, "a", 8, "2026-01-01"), "a", { step: "nové" }), 30);
    for (const m of [merge(base, early, late), merge(base, late, early)]) {
      assert.equal(current(find(m, "a")!), 8);
      assert.equal(find(m, "a")!.step, "nové");
    }
  });

  test("keeps what was added on either one", () => {
    const m = merge(base, at(addGauge(base, "A", "n", "N"), 20), at(addArea(base, "Z", "Zdraví"), 30));
    assert.deepEqual(m.areas.map((a) => a.id), ["A", "B", "Z"]);
    assert.deepEqual(m.areas[0].gauges.map((x) => x.id), ["a", "b", "n"]);
  });

  test("what was removed on one does not come back from the other", () => {
    const trimmed = at(removeArea(removeGauge(base, "a"), "B"), 20);
    const other = at(rate(base, "b", 7, "2026-03-01"), 30);
    for (const m of [merge(base, trimmed, other), merge(base, other, trimmed)]) {
      assert.deepEqual(m.areas.map((x) => [x.id, x.gauges.map((y) => y.id)]), [["A", ["b"]]]);
      assert.equal(current(find(m, "b")!), 7);
    }
  });

  test("a removal taken back after it was saved stays", () => {
    const removed = removeArea(base, "B");
    const m = merge(removed, at(putBack(removed, base, "B"), 30), at(rate(removed, "a", 9, "2026-03-01"), 20));
    assert.deepEqual(m.areas.map((a) => a.id), ["A", "B"]);
  });

  test("without a common past nothing is lost and the newer one decides", () => {
    const one = at(board({ A: [g("a", ["2026-01-01", 2], ["2026-01-05", 3])] }), 20);
    const two = at(board({ A: [g("a", ["2026-01-01", 8])], B: [g("c", ["2026-01-01", 6])] }), 30);
    const m = merge(null, one, two);
    assert.deepEqual(find(m, "a")!.log, [["2026-01-01", 8], ["2026-01-05", 3]]);
    assert.equal(current(find(m, "c")!), 6);
  });
});

describe("reading saved data", () => {
  test("a saved board comes back as it was", () => {
    const b = rate(board({ A: [g("a")] }), "a", 7, "2026-01-01");
    assert.deepEqual(parseBoard(JSON.parse(JSON.stringify(b))), b);
  });
  test("refuses something that is not a board", () => {
    for (const x of [null, 3, "x", [], {}, { areas: "no" }, { v: 1, areas: [{ name: "no id" }] }]) assert.equal(parseBoard(x), null);
  });
  test("drops ratings that make no sense", () => {
    const b = parseBoard({ v: 1, updated: 1, areas: [{ id: "A", name: "A", gauges: [{ id: "a", name: "a", log: [["2026-01-01", 4], ["2026-01-02", 11], ["včera", 5], ["2026-01-03", 2.5], "x"] }] }] });
    assert.deepEqual(find(b!, "a"), { id: "a", name: "a", ten: "", step: "", log: [["2026-01-01", 4]] });
  });
});

describe("what a new board starts with", () => {
  test("the five areas, each with gauges, nothing rated, every id once", () => {
    const b = starter();
    assert.deepEqual(b.areas.map((a) => a.name), ["Finanční hojnost", "Časová svoboda", "Rodina", "Přátelé", "Volnočasové aktivity"]);
    const ids = b.areas.flatMap((a) => [a.id, ...a.gauges.map((x) => x.id)]);
    assert.equal(new Set(ids).size, ids.length);
    for (const a of b.areas) {
      assert.ok(a.gauges.length >= 3);
      for (const x of a.gauges) assert.ok(x.ten.length > 0 && x.log.length === 0);
    }
    assert.equal(b.updated, 0);
  });
});
