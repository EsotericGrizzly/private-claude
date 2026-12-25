import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { cellPath, fitLabel, lit, plan, slices, TAU, type Drawn } from "../src/dial.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
/** Corner points of a cell: outer start, outer end, inner end, inner start. */
const corners = (d: string) => [...d.matchAll(/(?:M|L|[01] )(-?[\d.]+) (-?[\d.]+)(?=[ALZ])/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe("dividing the circle", () => {
  test("the first slice sits centred at the top and the slices close the circle", () => {
    const s = slices(5);
    near((s[0].a0 + s[0].a1) / 2, 0);
    near(s[4].a1 - s[0].a0, TAU);
    for (let i = 1; i < 5; i++) near(s[i].a0, s[i - 1].a1);
  });
  test("a part of the circle can be divided too", () => {
    const s = slices(4, 1, 2);
    near(s[0].a0, 1);
    near(s[1].a0, 1.25);
    near(s[3].a1, 2);
  });
});

describe("how much of a ring is lit", () => {
  test("full rings below the value, a part of the next one, nothing above", () => {
    near(lit(6.4, 5), 1);
    near(lit(6.4, 6), 0.4);
    near(lit(6.4, 7), 0);
    near(lit(10, 9), 1);
    near(lit(0, 0), 0);
  });
});

describe("one cell of the wheel", () => {
  test("lies between its two radii", () => {
    const c = corners(cellPath(50, 60, 0.2, 1.2, 4));
    assert.equal(c.length, 4);
    near(Math.hypot(...(c[0] as [number, number])), 60, 0.02);
    near(Math.hypot(...(c[1] as [number, number])), 60, 0.02);
    near(Math.hypot(...(c[2] as [number, number])), 50, 0.02);
    near(Math.hypot(...(c[3] as [number, number])), 50, 0.02);
  });
  test("leaves the same gap to its neighbour near the hub and at the rim", () => {
    const a = 0.9;
    // distance of a point from the line through the centre at angle a
    const off = ([x, y]: number[]) => Math.abs(x * Math.cos(a) + y * Math.sin(a));
    const c = corners(cellPath(50, 160, a, a + 1, 6));
    near(off(c[0]), 3, 0.02);
    near(off(c[3]), 3, 0.02);
  });
  test("a single slice can go almost all the way round", () => {
    assert.match(cellPath(50, 60, -Math.PI, Math.PI, 4), / 1 1 /);
  });
});

describe("names on the rim", () => {
  test("a short name keeps the full size", () => {
    assert.deepEqual(fitLabel("Rodina", "7,0", 200), { text: "Rodina", size: 14.5 });
  });
  test("a long name gets smaller first, then shorter", () => {
    const smaller = fitLabel("Volnočasové aktivity", "8,2", 160);
    assert.equal(smaller.text, "Volnočasové aktivity");
    assert.ok(smaller.size < 14.5 && smaller.size >= 11);
    const shorter = fitLabel("Velmi dlouhý název oblasti, který se nevejde", "8,2", 120);
    assert.equal(shorter.size, 11);
    assert.match(shorter.text, /^Velmi.*…$/);
  });
});

describe("opening and closing an area", () => {
  const all: Drawn[] = slices(5).map((s, i) => ({ ...s, key: "area" + i, v: i + 3, o: 1 }));
  const inner: Drawn[] = slices(4).map((s, i) => ({ ...s, key: "g" + i, v: i + 1, o: 1 }));

  test("the gauges start inside the area's slice, at the area's level", () => {
    const { from, to } = plan(all, "", inner, "area2");
    const start = from.filter((d) => d.key.startsWith("g"));
    near(start[0].a0, all[2].a0);
    near(start[3].a1, all[2].a1);
    for (const d of start) near(d.v, 5);
    const end = to.filter((d) => d.key.startsWith("g"));
    assert.deepEqual(end.map((d) => d.v), [1, 2, 3, 4]);
    near(end[3].a1 - end[0].a0, TAU);
    for (const d of to.filter((x) => x.key.startsWith("area"))) assert.equal(d.o, 0);
    assert.ok(!from.some((d) => d.key === "area2"), "the opened slice itself is replaced by its gauges");
  });

  test("closing folds the gauges back into the area's slice", () => {
    const { from, to } = plan(inner, "area2", all, "");
    const end = to.filter((d) => d.key.startsWith("g"));
    near(((end[0].a0 - all[2].a0) % TAU) , 0);
    near(end[3].a1 - end[0].a0, all[2].a1 - all[2].a0);
    for (const d of end) near(d.v, 5);
    assert.deepEqual(from.map((d) => d.key), to.map((d) => d.key));
  });

  test("a new rating only moves the level", () => {
    const after = inner.map((d) => (d.key === "g1" ? { ...d, v: 9 } : d));
    const { from, to } = plan(inner, "area2", after, "area2");
    assert.deepEqual(from, inner);
    assert.deepEqual(to, after);
  });

  test("a different set lights up from zero", () => {
    const other = slices(3).map((s, i) => ({ ...s, key: "h" + i, v: 6, o: 1 }));
    const { from, to } = plan(inner, "area2", other, "area3");
    assert.deepEqual(from.map((d) => d.v), [0, 0, 0]);
    assert.deepEqual(to, other);
  });
});
