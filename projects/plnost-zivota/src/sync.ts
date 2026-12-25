import { merge, parseBoard, type Board } from "./board.ts";

/**
 * loading    nothing known about the web yet
 * saved      the web has everything
 * saving     a change is on its way
 * offline    the web does not answer; it is tried again
 * signedout  the login has expired
 * guest      signed in with the shared password: ratings stay in this browser
 * local      no store on the web (e.g. opened as a local file)
 */
export type Status = "loading" | "saved" | "saving" | "offline" | "signedout" | "guest" | "local";

export interface Deps {
  fetch: typeof fetch;
  storage: Pick<Storage, "getItem" | "setItem">;
  url: string;
  /** Wait this long after a change before saving, so that a row of taps is one save (ms). */
  delay: number;
  now: () => number;
}

interface Answer {
  board?: unknown;
  rev?: number;
  canSave?: boolean;
  /** The signed-in account. */
  who?: string;
  why?: string;
}

/** What the browser remembers for one account (null = nobody signed in with Google). */
interface Memory {
  who: string | null;
  board: Board;
  /** The last version this browser and the web agreed on. */
  base: Board | null;
}

const KEY = "plnost-zivota";
const asideKey = (who: string | null) => `${KEY}:${who ?? "guest"}`;
const print = (board: Board | null) => JSON.stringify(board && parseBoard(board));

/** Keeps the board in the browser and, for its owner, on the web. Devices are joined, so no rating gets lost. */
export class Sync {
  board: Board;
  status: Status = "loading";
  onChange: () => void = () => {};

  private deps: Deps;
  private start: Board;
  private who: string | null;
  private base: Board | null;
  /** Version of the web copy that `base` is. */
  private rev = 0;
  private canSave = false;
  private busy = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(deps: Deps, start: Board) {
    this.deps = deps;
    this.start = start;
    const memory = this.recall(KEY);
    this.board = memory?.board ?? start;
    this.base = memory?.base ?? null;
    this.who = memory?.who ?? null;
  }

  /** Changes the board: saved in the browser at once, on the web after a short wait. */
  change(fn: (board: Board) => Board): void {
    const next = fn(this.board);
    if (next === this.board) return;
    this.board = { ...next, updated: Math.max(this.deps.now(), this.board.updated + 1) };
    this.remember();
    if (this.canSave) {
      this.status = "saving";
      this.later(this.deps.delay, () => this.push());
    }
    this.onChange();
  }

  /** Reads the web copy, joins it with this one and saves the result if the web is missing something. */
  async pull(): Promise<void> {
    if (this.busy) return;
    const answer = await this.ask();
    if (!answer) return;
    const { status, data } = answer;
    if (status !== 200) return this.say(status >= 500 ? "offline" : "local");
    this.canSave = data.canSave === true;
    if (this.canSave || data.why === "guest") this.signIn(this.canSave ? (data.who ?? null) : null);
    if (!this.canSave) return this.say(data.why === "guest" ? "guest" : "local");
    this.join(data);
    const missing = this.base ? print(this.base) !== print(this.board) : this.board.updated > 0;
    if (missing) await this.push();
    else this.say("saved");
  }

  /** Saves the board on the web. When another device was faster, joins both and tries again. */
  async push(): Promise<void> {
    if (!this.canSave || this.busy) return;
    clearTimeout(this.timer);
    this.busy = true;
    this.say("saving");
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const sent = this.board;
        const answer = await this.ask(sent);
        if (!answer) return;
        if (answer.status === 409) this.join(answer.data);
        else if (answer.status !== 200) return this.say("offline");
        else {
          this.rev = answer.data.rev ?? this.rev;
          this.base = sent;
          this.remember();
          if (this.board === sent) return this.say("saved");
        }
      }
      this.say("offline");
    } finally {
      this.busy = false;
    }
  }

  /** One request. Null (with the status already set) when there was no usable answer. */
  private async ask(board?: Board): Promise<{ status: number; data: Answer } | null> {
    const body = board && JSON.stringify({ board, base: this.rev });
    let res: Response;
    try {
      res = await this.deps.fetch(this.deps.url, {
        method: body ? "PUT" : "GET",
        headers: { Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        cache: "no-store",
        body,
        // Lets the save finish when the page is being closed. Browsers allow that only for small requests.
        keepalive: !!body && body.length < 60_000,
      });
    } catch {
      this.say("offline");
      return null;
    }
    try {
      return { status: res.status, data: (await res.json()) as Answer };
    } catch {
      // A page instead of data: the login page when the login expired, otherwise a site without this store.
      this.say(res.ok ? "signedout" : res.status >= 500 ? "offline" : "local");
      return null;
    }
  }

  private join(answer: Answer): void {
    const web = parseBoard(answer.board);
    // A board nobody touched yet is only the starting set: take the web copy as it is.
    if (web) this.board = this.board.updated === 0 ? web : merge(this.base, this.board, web);
    this.base = web;
    this.rev = answer.rev ?? 0;
    this.remember();
    this.onChange();
  }

  /**
   * Accounts sharing one browser must not see or save each other's ratings: the previous one is put aside
   * and comes back with its owner. Only someone new to this browser brings along what they rated before signing in.
   */
  private signIn(who: string | null): void {
    if (who === this.who) return;
    const own = this.recall(asideKey(who));
    if (this.who !== null || own) {
      this.write(asideKey(this.who), { who: this.who, board: this.board, base: this.base });
      this.board = own?.board ?? this.start;
      this.base = own?.base ?? null;
    }
    this.who = who;
    this.remember();
    this.onChange();
  }

  private say(status: Status): void {
    this.status = status;
    if (status === "offline") this.later(this.deps.delay * 20, () => this.pull());
    this.onChange();
  }

  private later(ms: number, fn: () => void): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }

  private remember(): void {
    this.write(KEY, { who: this.who, board: this.board, base: this.base });
  }

  private write(key: string, memory: Memory): void {
    try {
      this.deps.storage.setItem(key, JSON.stringify(memory));
    } catch {
      // Private windows can refuse storage. The web copy still works.
    }
  }

  private recall(key: string): Memory | null {
    try {
      const saved = JSON.parse(this.deps.storage.getItem(key) ?? "null") as Partial<Memory> | null;
      const board = parseBoard(saved?.board);
      return board && { who: saved?.who ?? null, board, base: parseBoard(saved?.base) };
    } catch {
      return null;
    }
  }
}
