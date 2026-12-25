import { useEffect, useLayoutEffect, useState } from "react";
import {
  areaScore, boardScore, current, editArea, fmt, history, nextUp, putBack, type Area, type Board, type Gauge,
} from "./board.ts";
import { AreaPage } from "./components/AreaPage.tsx";
import { Dial, type DialItem } from "./components/Dial.tsx";
import { Overview } from "./components/Overview.tsx";
import { RatingPage } from "./components/RatingPage.tsx";
import { Saving, SavingNotice } from "./components/Saving.tsx";
import { go, link, useRoute } from "./route.ts";
import { change, longDate, useStore } from "./store.ts";

/** The walk through the gauges: all of them, or only the unrated ones when a first walk was left half-way. */
interface Walk {
  queue: string[];
  at: number;
}

function startWalk(board: Board): Walk {
  const gauges = board.areas.flatMap((a) => a.gauges);
  const unrated = gauges.filter((g) => current(g) === null);
  return { queue: (unrated.length ? unrated : gauges).map((g) => g.id), at: 0 };
}

function locate(board: Board, id: string | undefined): { area: Area; gauge: Gauge } | null {
  for (const area of board.areas) {
    const gauge = area.gauges.find((g) => g.id === id);
    if (gauge) return { area, gauge };
  }
  return null;
}

/** What the walk brought, in one sentence. */
function result(board: Board): string {
  const score = boardScore(board);
  if (score === null) return "";
  const days = history(board.areas);
  const before = days.at(-2);
  if (!before) return `Hotovo. Kolo svítí na ${fmt(score)} z 10.`;
  const diff = Math.round((score - before.score) * 10) / 10;
  const change = diff === 0 ? "stejně jako" : `o ${fmt(Math.abs(diff))} ${diff > 0 ? "víc" : "míň"} než`;
  return `Hotovo. ${fmt(score)} z 10, ${change} ${longDate(before.date)}.`;
}

interface Toast {
  text: string;
  undo?: () => void;
}

export function App() {
  const { board, status } = useStore();
  const route = useRoute();
  const [walk, setWalk] = useState<Walk | null>(null);
  const [editing, setEditing] = useState(false);
  const [finished, setFinished] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const area = route.page === "area" ? board.areas.find((a) => a.id === route.area) : undefined;
  const page = route.page === "area" && !area ? "life" : route.page;
  const place = area ? area.id : page;

  if ((page === "rating") !== (walk !== null)) setWalk(page === "rating" ? startWalk(board) : null);
  const asked = walk ? locate(board, walk.queue[walk.at]) : null;

  useLayoutEffect(() => {
    scrollTo(0, 0);
    // A new area opens ready to be named.
    setEditing(area !== undefined && area.gauges.length === 0);
    if (page !== "life") setFinished(false);
  }, [place]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(timer);
  }, [toast]);

  const next = () => {
    if (!walk) return;
    if (walk.at + 1 < walk.queue.length) return setWalk({ ...walk, at: walk.at + 1 });
    go(link.life);
    setFinished(true);
  };

  const remove = (id: string, name: string, act: (b: Board) => Board) => {
    const before = board;
    change(act);
    setToast({ text: `Smazáno: ${name || "bez názvu"}`, undo: () => change((b) => putBack(b, before, id)) });
  };

  const gaugeItems = (a: Area): DialItem[] =>
    a.gauges.map((g) => ({ id: g.id, name: g.name, value: current(g), href: link.area(a.id, g.id) }));
  const opened = asked?.area ?? area;
  // Until everything has a rating, the page itself offers to start or finish the walk.
  const gauges = board.areas.flatMap((a) => a.gauges);
  const complete = gauges.length > 0 && gauges.every((g) => current(g) !== null);
  const back = area && { href: link.life, label: "Zpět na celý život" };

  return (
    <div className="app" data-page={page}>
      <header className="bar">
        {page === "life" && (
          <>
            <h1>Plnost života</h1>
            {complete && (
              <a className="button" href={link.rating}>
                Ohodnotit
              </a>
            )}
          </>
        )}
        {area && (
          <>
            <a className="text-button" href={link.life}>
              Zpět
            </a>
            {editing ? (
              <input
                className="name-input bar-title"
                value={area.name}
                aria-label="Název oblasti"
                onChange={(e) => change((b) => editArea(b, area.id, e.target.value))}
              />
            ) : (
              <h1 className="bar-title">{area.name || "Bez názvu"}</h1>
            )}
            <button className="text-button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
              {editing ? "Hotovo" : "Upravit"}
            </button>
          </>
        )}
        {page === "rating" && walk && (
          <>
            <a className="text-button" href={link.life}>
              Ukončit
            </a>
            <span className="quiet">
              {Math.min(walk.at + 1, walk.queue.length)} / {walk.queue.length}
            </span>
          </>
        )}
      </header>

      <main className="stage">
        <div className="stage-dial">
          {opened ? (
            <Dial
              scene={opened.id}
              items={gaugeItems(opened)}
              score={areaScore(opened)}
              next={asked ? undefined : nextUp({ ...board, areas: [opened] }, 1)[0]?.gauge.id}
              active={asked?.gauge.id}
              label={opened.name}
              back={back}
            />
          ) : (
            <Dial
              scene=""
              items={board.areas.map((a) => ({ id: a.id, name: a.name, value: areaScore(a), href: link.area(a.id) }))}
              score={boardScore(board)}
              next={nextUp(board, 1)[0]?.area.id}
              label="Plnost života podle oblastí"
            />
          )}
        </div>

        <div className="stage-panel">
          {page !== "rating" && <SavingNotice status={status} />}
          {page === "life" && finished && (
            <p className="lead" role="status">
              {result(board)}
            </p>
          )}
          {page === "life" && <Overview board={board} onRemove={remove} />}
          {area && (
            <AreaPage
              key={area.id}
              board={board}
              area={area}
              focus={route.page === "area" ? route.gauge : undefined}
              editing={editing}
              onEdit={setEditing}
              onRemove={remove}
            />
          )}
          {asked && walk && (
            <RatingPage
              key={asked.gauge.id}
              area={asked.area}
              gauge={asked.gauge}
              first={walk.at === 0}
              onBack={() => setWalk({ ...walk, at: walk.at - 1 })}
              onNext={next}
            />
          )}
          {page !== "rating" && (
            <Saving
              board={board}
              status={status}
              onLoaded={(before) => setToast({ text: "Záloha načtená", undo: () => change(() => before) })}
              onWrongFile={() => setToast({ text: "Tenhle soubor není záloha z Plnosti života." })}
            />
          )}
        </div>
      </main>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              className="text-button"
              onClick={() => {
                toast.undo!();
                setToast(null);
              }}
            >
              Vrátit zpět
            </button>
          )}
        </div>
      )}
    </div>
  );
}
