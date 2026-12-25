import { useEffect, useRef } from "react";
import { addGauge, current, editGauge, nextUp, rate, removeArea, removeGauge, TOP, type Area, type Board, type Gauge } from "../board.ts";
import { go, link } from "../route.ts";
import { change, newId, today } from "../store.ts";
import { AutoText } from "./AutoText.tsx";
import { History } from "./History.tsx";
import { Meter } from "./Meter.tsx";

interface Props {
  board: Board;
  area: Area;
  /** The gauge to bring into view. */
  focus?: string;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onRemove: (id: string, name: string, remove: (board: Board) => Board) => void;
}

/** One opened area: its gauges, what ten means for each and the next step. */
export function AreaPage({ board, area, focus, editing, onEdit, onRemove }: Props) {
  const next = nextUp({ ...board, areas: [area] }, 1)[0]?.gauge.id;
  const opened = useRef(performance.now());

  useEffect(() => {
    if (!focus) return;
    // Let the wheel finish opening first, then go to the gauge.
    const wait = Math.max(0, opened.current + 760 - performance.now());
    const timer = setTimeout(() => {
      const el = document.getElementById(`g-${focus}`);
      el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      el?.setAttribute("data-found", "");
      setTimeout(() => el?.removeAttribute("data-found"), 1600);
    }, wait);
    return () => clearTimeout(timer);
  }, [focus]);

  const add = () => {
    const id = newId();
    change((b) => addGauge(b, area.id, id, "Nový měřák"));
    onEdit(true);
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(`#g-${id} .name-input`);
      input?.focus();
      input?.select();
    });
  };

  return (
    <>
      {area.gauges.length === 0 && (
        <p className="lead">Rozděl oblast na pár měřáků, které ohodnotíš zvlášť. Z nich se spočítá její průměr.</p>
      )}
      {area.gauges.map((gauge) => (
        <GaugeCard key={gauge.id} gauge={gauge} next={gauge.id === next} editing={editing} onRemove={onRemove} />
      ))}
      <button className="button" onClick={add}>
        Přidat měřák
      </button>
      <History areas={[area]} title={area.name} />
      {editing && (
        <button
          className="text-button danger"
          onClick={() => {
            onRemove(area.id, area.name, (b) => removeArea(b, area.id));
            go(link.life);
          }}
        >
          Smazat celou oblast
        </button>
      )}
    </>
  );
}

function GaugeCard({ gauge, next, editing, onRemove }: { gauge: Gauge; next: boolean } & Pick<Props, "editing" | "onRemove">) {
  const value = current(gauge);
  const edit = (patch: Partial<Pick<Gauge, "name" | "ten" | "step">>) => change((b) => editGauge(b, gauge.id, patch));
  return (
    <article className="gauge" id={`g-${gauge.id}`}>
      <div className="gauge-head">
        {editing ? (
          <>
            <input className="name-input" value={gauge.name} aria-label="Název měřáku" onChange={(e) => edit({ name: e.target.value })} />
            <button
              className="text-button danger"
              aria-label={`Smazat měřák ${gauge.name}`}
              onClick={() => onRemove(gauge.id, gauge.name, (b) => removeGauge(b, gauge.id))}
            >
              Smazat
            </button>
          </>
        ) : (
          <>
            <h2>{gauge.name || "Bez názvu"}</h2>
            <span className="gauge-value">{value ?? "–"}</span>
          </>
        )}
      </div>
      <Meter id={gauge.id} name={gauge.name} value={value} showNext={next} onPick={(v) => change((b) => rate(b, gauge.id, v, today()))} />
      <dl className="notes">
        <dt>Na desítce</dt>
        <dd>
          <AutoText label={`Jak vypadá desítka: ${gauge.name}`} placeholder="Jak to vypadá, když je to na 10?" value={gauge.ten} onChange={(ten) => edit({ ten })} />
        </dd>
        <dt>Další krok</dt>
        <dd>
          <AutoText
            label={`Další krok: ${gauge.name}`}
            placeholder={value === TOP ? "Co to na desítce udrží?" : value === null ? "Co to posune výš?" : `Co to posune na ${value + 1}?`}
            value={gauge.step}
            onChange={(step) => edit({ step })}
          />
        </dd>
      </dl>
    </article>
  );
}
