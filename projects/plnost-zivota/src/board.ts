/** Areas of life, their gauges and ratings. Pure functions: no clock, no storage. */

export type Rating = [date: string, value: number];

export interface Gauge {
  id: string;
  name: string;
  /** What ten out of ten looks like. */
  ten: string;
  /** What would move it one point up. */
  step: string;
  /** Sorted by date, at most one rating a day. */
  log: Rating[];
}

export interface Area {
  id: string;
  name: string;
  gauges: Gauge[];
}

export interface Board {
  v: 1;
  /** When the person last changed something (ms). The newer board wins a conflict. */
  updated: number;
  areas: Area[];
}

export interface Point {
  date: string;
  score: number;
}

export interface Next {
  area: Area;
  gauge: Gauge;
  value: number;
}

export const TOP = 10;

const mean = (values: (number | null)[]): number | null => {
  const known = values.filter((x) => x !== null);
  return known.length ? known.reduce((sum, x) => sum + x, 0) / known.length : null;
};

const byDate = (a: Rating, b: Rating) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

// ---------- reading ----------

export const current = (gauge: Gauge): number | null => gauge.log.at(-1)?.[1] ?? null;

export const areaScore = (area: Area): number | null => mean(area.gauges.map(current));

/** Every area weighs the same, however many gauges it has. */
export const boardScore = (board: Board): number | null => mean(board.areas.map(areaScore));

/** The lowest gauges first; in a tie, the one from the weaker area. */
export function nextUp(board: Board, count: number): Next[] {
  return board.areas
    .flatMap((area) => {
      const score = areaScore(area);
      return area.gauges.map((gauge) => ({ area, gauge, value: current(gauge), score }));
    })
    .filter((x): x is Next & { score: number } => x.value !== null && x.value < TOP)
    .sort((a, b) => a.value - b.value || a.score - b.score)
    .slice(0, count)
    .map(({ area, gauge, value }) => ({ area, gauge, value }));
}

/**
 * The score of these areas on every day something was rated.
 * Ratings carry forward until the next one. A gauge rated for the first time later counts
 * with that first value from the start, so the line only moves when a rating really changes.
 */
export function history(areas: Area[]): Point[] {
  const dates = [...new Set(areas.flatMap((a) => a.gauges.flatMap((g) => g.log.map(([date]) => date))))].sort();
  const on = (gauge: Gauge, date: string) => (gauge.log.findLast(([d]) => d <= date) ?? gauge.log[0])?.[1] ?? null;
  return dates.map((date) => ({
    date,
    score: mean(areas.map((a) => mean(a.gauges.map((g) => on(g, date))))) as number,
  }));
}

/** 6.5 → "6,5". Ten is shown only when it really is ten. */
export function fmt(score: number | null): string {
  if (score === null) return "–";
  if (score >= TOP) return String(TOP);
  return Math.min(9.9, Math.round(score * 10) / 10).toFixed(1).replace(".", ",");
}

// ---------- changing ----------

const mapGauges = (board: Board, change: (g: Gauge) => Gauge): Board => ({
  ...board,
  areas: board.areas.map((a) => ({ ...a, gauges: a.gauges.map(change) })),
});

export const rate = (board: Board, id: string, value: number, date: string): Board =>
  mapGauges(board, (g) =>
    g.id === id ? { ...g, log: [...g.log.filter(([d]) => d !== date), [date, value] as Rating].sort(byDate) } : g,
  );

export const addArea = (board: Board, id: string, name: string): Board => ({
  ...board,
  areas: [...board.areas, { id, name, gauges: [] }],
});

export const addGauge = (board: Board, areaId: string, id: string, name: string): Board => ({
  ...board,
  areas: board.areas.map((a) =>
    a.id === areaId ? { ...a, gauges: [...a.gauges, { id, name, ten: "", step: "", log: [] }] } : a,
  ),
});

export const editArea = (board: Board, id: string, name: string): Board => ({
  ...board,
  areas: board.areas.map((a) => (a.id === id ? { ...a, name } : a)),
});

export const editGauge = (board: Board, id: string, patch: Partial<Pick<Gauge, "name" | "ten" | "step">>): Board =>
  mapGauges(board, (g) => (g.id === id ? { ...g, ...patch } : g));

export const removeArea = (board: Board, id: string): Board => ({
  ...board,
  areas: board.areas.filter((a) => a.id !== id),
});

export const removeGauge = (board: Board, id: string): Board => ({
  ...board,
  areas: board.areas.map((a) => ({ ...a, gauges: a.gauges.filter((g) => g.id !== id) })),
});

/** Takes a removal back: returns the area or gauge from `before` to its place, and keeps every change made since. */
export function putBack(board: Board, before: Board, id: string): Board {
  const insert = <T extends { id: string }>(list: T[], old: T[]): T[] => {
    const at = old.findIndex((x) => x.id === id);
    return at < 0 || list.some((x) => x.id === id) ? list : list.toSpliced(at, 0, old[at]);
  };
  const areas = board.areas.map((area) => ({
    ...area,
    gauges: insert(area.gauges, before.areas.find((x) => x.id === area.id)?.gauges ?? []),
  }));
  return { ...board, areas: insert(areas, before.areas) };
}

// ---------- two devices ----------

const byId = (x: { id: string }) => x.id;

/**
 * Joins two copies of the board that both started from `base`, the last version they agreed on.
 * Whoever changed something since then decides about it. When both did, the later one does.
 * Without a base nothing is taken as removed, so nothing gets lost.
 */
export function merge(base: Board | null, mine: Board, theirs: Board): Board {
  const mineIsLater = mine.updated > theirs.updated;

  const pick = <T extends string | number>(was: T | undefined, m: T, t: T): T =>
    m === was ? t : t === was ? m : mineIsLater ? m : t;

  const join = <T>(was: T[], m: T[], t: T[], key: (x: T) => string, both: (was: T | undefined, m: T, t: T) => T): T[] => {
    const same = (list: T[], x: T) => list.find((y) => key(y) === key(x));
    return [
      ...t.flatMap((x) => {
        const my = same(m, x);
        if (my) return [both(same(was, x), my, x)];
        return same(was, x) ? [] : [x]; // known before and missing here: removed on this device
      }),
      ...m.filter((x) => !same(t, x) && !same(was, x)), // new here
    ];
  };

  return {
    v: 1,
    updated: Math.max(mine.updated, theirs.updated),
    areas: join(base?.areas ?? [], mine.areas, theirs.areas, byId, (was, m, t) => ({
      id: m.id,
      name: pick(was?.name, m.name, t.name),
      gauges: join(was?.gauges ?? [], m.gauges, t.gauges, byId, (w, g, h) => ({
        id: g.id,
        name: pick(w?.name, g.name, h.name),
        ten: pick(w?.ten, g.ten, h.ten),
        step: pick(w?.step, g.step, h.step),
        log: join(w?.log ?? [], g.log, h.log, ([date]) => date, (r, x, y): Rating => [x[0], pick(r?.[1], x[1], y[1])]).sort(byDate),
      })),
    })),
  };
}

// ---------- saved data ----------

const text = (x: unknown) => (typeof x === "string" ? x : "");

const isRating = (x: unknown): x is Rating =>
  Array.isArray(x) &&
  /^\d{4}-\d{2}-\d{2}$/.test(String(x[0])) &&
  Number.isInteger(x[1]) &&
  x[1] >= 1 &&
  x[1] <= TOP;

/** Reads a board from the browser, the web or a backup file. Null when it is not one. */
export function parseBoard(x: unknown): Board | null {
  const raw = x as Partial<Board> | null;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.areas)) return null;
  if (!raw.areas.every((a) => a && typeof a.id === "string" && Array.isArray(a.gauges))) return null;
  return {
    v: 1,
    updated: typeof raw.updated === "number" ? raw.updated : 0,
    areas: raw.areas.map((a) => ({
      id: a.id,
      name: text(a.name),
      gauges: a.gauges
        .filter((g) => g && typeof g.id === "string")
        .map((g) => ({
          id: g.id,
          name: text(g.name),
          ten: text(g.ten),
          step: text(g.step),
          log: Array.isArray(g.log) ? g.log.filter(isRating).sort(byDate) : [],
        })),
    })),
  };
}
