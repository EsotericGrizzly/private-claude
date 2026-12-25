import { useRef } from "react";
import { parseBoard, type Board } from "../board.ts";
import { change, today } from "../store.ts";
import type { Status } from "../sync.ts";

const HERE = "/plnost-zivota/";

/** Shown on top, because without action the ratings stay on this one device. */
export function SavingNotice({ status }: { status: Status }) {
  if (status === "guest") {
    return (
      <p className="notice">
        Přihlásil ses heslem, takže hodnocení zůstává jen v tomhle prohlížeči.{" "}
        <a href={`/__auth/google?next=${HERE}`}>Přihlas se přes Google</a> a uvidíš ho na všech zařízeních.
      </p>
    );
  }
  if (status === "signedout") {
    return (
      <p className="notice">
        Přihlášení vypršelo. Hodnocení máš zatím uložené tady.{" "}
        <a href={`/__auth/login?next=${HERE}`}>Přihlas se znovu</a> a pošle se na web.
      </p>
    );
  }
  return null;
}

const WORDS: Record<Status, string> = {
  loading: "Načítám…",
  saved: "Uloženo na webu pod tvým účtem.",
  saving: "Ukládám…",
  offline: "Web teď neodpovídá. Hodnocení je uložené tady a pošle se samo.",
  signedout: "Uloženo jen v tomhle prohlížeči.",
  guest: "Uloženo jen v tomhle prohlížeči.",
  local: "Uloženo jen v tomhle prohlížeči.",
};

interface Props {
  board: Board;
  status: Status;
  onLoaded: (before: Board) => void;
  onWrongFile: () => void;
}

/** Where the ratings are, and a way to take them out. */
export function Saving({ board, status, onLoaded, onWrongFile }: Props) {
  const file = useRef<HTMLInputElement>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(board, null, 1)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `plnost-zivota-${today()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const load = async (picked: File) => {
    let loaded: Board | null = null;
    try {
      loaded = parseBoard(JSON.parse(await picked.text()));
    } catch {
      // Not JSON: the same answer as for a file without a board.
    }
    if (!loaded) return onWrongFile();
    const fromFile = loaded;
    change(() => fromFile);
    onLoaded(board);
  };

  return (
    <footer className="saving">
      <p role="status">{WORDS[status]}</p>
      <div className="saving-links">
        <button className="text-button" onClick={download}>
          Stáhnout zálohu
        </button>
        <button className="text-button" onClick={() => file.current?.click()}>
          Načíst zálohu
        </button>
        <a className="text-button" href="../">
          Všechny projekty
        </a>
      </div>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) void load(picked);
        }}
      />
    </footer>
  );
}
