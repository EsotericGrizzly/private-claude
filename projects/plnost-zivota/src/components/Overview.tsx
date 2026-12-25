import { useState } from "react";
import {
  addArea, areaScore, boardScore, current, editArea, editGauge, fmt, nextUp, removeArea, TOP, type Area, type Board,
} from "../board.ts";
import { go, link } from "../route.ts";
import { change, newId } from "../store.ts";
import { AutoText } from "./AutoText.tsx";
import { History } from "./History.tsx";

interface Props {
  board: Board;
  onRemove: (id: string, name: string, remove: (board: Board) => Board) => void;
}

/** The whole life: where to go now, the areas and how it has been changing. */
export function Overview({ board, onRemove }: Props) {
  const gauges = board.areas.flatMap((a) => a.gauges);
  const unrated = gauges.filter((g) => current(g) === null).length;
  const started = boardScore(board) !== null;

  return (
    <>
      {!started && gauges.length > 0 && (
        <section className="block">
          <p className="lead">
            Dej každému měřáku 1 až 10. Kolo se podle toho rozsvítí a ukáže ti, kam jít dál.
          </p>
          <a className="button primary" href={link.rating}>
            Začít hodnotit
          </a>
          <p className="quiet">Je jich {gauges.length}, stačí na každý jednou klepnout.</p>
        </section>
      )}
      {started && <WhereNow board={board} />}
      {started && unrated > 0 && (
        <a className="button" href={link.rating}>
          Dokončit hodnocení, zbývá {unrated}
        </a>
      )}
      <Areas board={board} onRemove={onRemove} />
      {started && <History areas={board.areas} title="Plnost života" />}
    </>
  );
}

function WhereNow({ board }: { board: Board }) {
  const [now, ...later] = nextUp(board, 3);
  if (!now) {
    return (
      <section className="block">
        <h2>Kam teď</h2>
        <p className="lead">Všechno, co jsi ohodnotil, je na desítce.</p>
      </section>
    );
  }
  return (
    <section className="block">
      <h2 className="where">
        <NextMark /> Kam teď
      </h2>
      <a className="where-name" href={link.area(now.area.id, now.gauge.id)}>
        {now.gauge.name}
      </a>
      <p className="quiet">
        {now.area.name}, zatím {now.value} z 10
      </p>
      <AutoText
        label={`Další krok pro ${now.gauge.name}`}
        placeholder={`Co to posune na ${now.value + 1}?`}
        value={now.gauge.step}
        onChange={(step) => change((b) => editGauge(b, now.gauge.id, { step }))}
      />
      {later.length > 0 && (
        <p className="quiet">
          Potom{" "}
          {later.map((n, i) => (
            <span key={n.gauge.id}>
              {i > 0 && " a "}
              <a href={link.area(n.area.id, n.gauge.id)}>{n.gauge.name}</a> ({n.value})
            </span>
          ))}
          .
        </p>
      )}
    </section>
  );
}

/** The same gold outline that marks the next step in the wheel. */
const NextMark = () => (
  <svg className="where-mark" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3.5 13.5A12 12 0 0 1 20.5 13.5L17 17A7 7 0 0 0 7 17Z" />
  </svg>
);

function lowest(area: Area): string {
  const rated = area.gauges.filter((g) => current(g) !== null);
  if (rated.length === 0) return area.gauges.length ? "Zatím bez hodnocení" : "Zatím bez měřáků";
  const low = rated.reduce((a, b) => (current(b)! < current(a)! ? b : a));
  return current(low) === TOP ? "Všechno na desítce" : `Nejníž: ${low.name} (${current(low)})`;
}

function Areas({ board, onRemove }: Props) {
  const [editing, setEditing] = useState(false);
  const add = () => {
    const id = newId();
    change((b) => addArea(b, id, "Nová oblast"));
    go(link.area(id));
  };
  return (
    <section className="block">
      <div className="block-head">
        <h2>Oblasti</h2>
        <button className="text-button" aria-pressed={editing} onClick={() => setEditing(!editing)}>
          {editing ? "Hotovo" : "Upravit"}
        </button>
      </div>
      <ul className="rows">
        {board.areas.map((area) => (
          <li key={area.id}>
            {editing ? (
              <div className="row">
                <input
                  className="name-input"
                  value={area.name}
                  aria-label="Název oblasti"
                  onChange={(e) => change((b) => editArea(b, area.id, e.target.value))}
                />
                <button
                  className="text-button danger"
                  aria-label={`Smazat oblast ${area.name}`}
                  onClick={() => onRemove(area.id, area.name, (b) => removeArea(b, area.id))}
                >
                  Smazat
                </button>
              </div>
            ) : (
              <a className="row" href={link.area(area.id)}>
                <span>
                  <span className="row-name">{area.name || "Bez názvu"}</span>
                  <span className="row-low">{lowest(area)}</span>
                </span>
                <span className="row-score">{fmt(areaScore(area))}</span>
              </a>
            )}
          </li>
        ))}
        <li>
          <button className="row row-add" onClick={add}>
            Přidat oblast
          </button>
        </li>
      </ul>
    </section>
  );
}
