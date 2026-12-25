/** Geometry of the wheel. Angles are in radians, clockwise, with zero at the top. */

export interface Slice {
  a0: number;
  a1: number;
}

/** A slice as it is being drawn: how far it is lit (0–10) and how visible it is (0–1). */
export interface Drawn extends Slice {
  key: string;
  v: number;
  o: number;
}

export const TAU = Math.PI * 2;

/** Equal slices. By default a full circle with the first slice centred at the top. */
export function slices(n: number, from = -Math.PI / n, to = from + TAU): Slice[] {
  const step = (to - from) / n;
  return Array.from({ length: n }, (_, i) => ({ a0: from + i * step, a1: from + (i + 1) * step }));
}

/** How much of a ring (0 = the one at the hub) is lit at this value: 0 to 1. */
export const lit = (value: number, ring: number): number => Math.min(1, Math.max(0, value - ring));

const point = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;

/** One cell of a ring. Its sides run parallel to the neighbours', so the gap is the same at the hub and at the rim. */
export function cellPath(r0: number, r1: number, a0: number, a1: number, gap: number): string {
  const inner = Math.asin(Math.min(1, gap / 2 / r0));
  const outer = Math.asin(Math.min(1, gap / 2 / r1));
  const big = a1 - a0 - 2 * outer > Math.PI ? 1 : 0;
  return (
    `M${point(r1, a0 + outer)}A${r1} ${r1} 0 ${big} 1 ${point(r1, a1 - outer)}` +
    `L${point(r0, a1 - inner)}A${r0} ${r0} 0 ${big} 0 ${point(r0, a0 + inner)}Z`
  );
}

const FULL_SIZE = 14.5;
const SMALLEST = 11;
/** Average width of a character of the label font, relative to its size. */
const CHAR = 0.52;

/** Fits "name value" on an arc of this length: first a smaller size, then a shorter name. */
export function fitLabel(name: string, value: string, room: number): { text: string; size: number } {
  const chars = name.length + 1 + value.length;
  const size = Math.min(FULL_SIZE, room / (chars * CHAR));
  if (size >= SMALLEST) return { text: name, size };
  const fits = Math.max(1, Math.floor(room / (SMALLEST * CHAR)) - value.length - 2);
  return { text: name.slice(0, fits).trimEnd() + "…", size: SMALLEST };
}

const mid = (s: Slice) => (s.a0 + s.a1) / 2;

/** Folds a whole set of slices into one slice, all at its level. */
function fold(set: Drawn[], into: Drawn): Drawn[] {
  const parts = slices(set.length, into.a0, into.a1);
  return set.map((d, i) => ({ ...d, ...parts[i], v: into.v }));
}

/** Whole turns that bring this set closest to the slice, so that it opens without spinning around. */
function unwind(set: Drawn[], near: Slice): Drawn[] {
  const middle = (set[0].a0 + set[set.length - 1].a1) / 2;
  const turn = Math.round((mid(near) - middle) / TAU) * TAU;
  return set.map((d) => ({ ...d, a0: d.a0 + turn, a1: d.a1 + turn }));
}

const faded = (set: Drawn[]) => set.map((d) => ({ ...d, o: 0 }));

/**
 * What to animate between two states of the wheel. A scene is "" for the whole life or the id of an open area.
 * Opening an area spreads its slice over the whole circle: the average splits into its gauges. Closing folds them back.
 */
export function plan(prev: Drawn[], prevScene: string, next: Drawn[], nextScene: string): { from: Drawn[]; to: Drawn[] } {
  const dark = next.map((d) => ({ ...d, v: 0 }));

  if (prevScene === nextScene) {
    return { from: dark.map((d) => prev.find((p) => p.key === d.key) ?? d), to: next };
  }

  const opened = prevScene === "" && next.length ? prev.find((d) => d.key === nextScene) : undefined;
  if (opened) {
    const others = prev.filter((d) => d !== opened);
    return { from: [...others, ...fold(next, opened)], to: [...faded(others), ...unwind(next, opened)] };
  }

  const closed = nextScene === "" && prev.length ? next.find((d) => d.key === prevScene) : undefined;
  if (closed) {
    const others = next.filter((d) => d !== closed);
    return { from: [...faded(others), ...unwind(prev, closed)], to: [...others, ...fold(prev, closed)] };
  }

  return { from: dark, to: next };
}
