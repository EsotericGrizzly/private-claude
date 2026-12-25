import { useSyncExternalStore } from "react";
import type { Board } from "./board.ts";
import { starter } from "./starter.ts";
import { Sync, type Status } from "./sync.ts";

const sync = new Sync(
  {
    fetch: (...args) => fetch(...args),
    // Looked up on every use: just touching localStorage throws in browsers that block it.
    storage: { getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) },
    url: "/api/plnost-zivota",
    delay: 1200,
    now: Date.now,
  },
  starter(),
);

let snapshot: { board: Board; status: Status } = { board: sync.board, status: sync.status };
const listeners = new Set<() => void>();
sync.onChange = () => {
  snapshot = { board: sync.board, status: sync.status };
  listeners.forEach((tell) => tell());
};

export const useStore = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => snapshot,
  );

export const change = (fn: (board: Board) => Board) => sync.change(fn);

/** Reads the web when the page opens or comes back, and saves at once when it is being left. */
export function startSync() {
  void sync.pull();
  addEventListener("online", () => void sync.pull());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void sync.pull();
    else if (sync.status === "saving") void sync.push();
  });
}

export const newId = () => Math.random().toString(36).slice(2, 10);

/** Today's date where the person is, as YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString("sv-SE");

export const longDate = (date: string) => {
  const day = new Date(`${date}T12:00`);
  const thisYear = day.getFullYear() === new Date().getFullYear();
  return day.toLocaleDateString("cs-CZ", { day: "numeric", month: "long", ...(!thisYear && { year: "numeric" }) });
};
