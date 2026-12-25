import { useLayoutEffect, useRef, useState } from "react";
import { fmt, history, TOP, type Area } from "../board.ts";
import { longDate } from "../store.ts";

const HEIGHT = 170;
const PAD = { top: 12, right: 40, bottom: 26, left: 24 };
const time = (date: string) => new Date(`${date}T12:00`).getTime();

/** How the score changed from one rating day to the next. */
export function History({ areas, title }: { areas: Area[]; title: string }) {
  const points = history(areas);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [points.length > 1]);

  if (points.length === 0) return null;
  if (points.length === 1) {
    return (
      <section className="block">
        <h2>Vývoj</h2>
        <p className="quiet">První hodnocení máš z {longDate(points[0].date)}. Po dalším tady uvidíš, jak se to mění.</p>
      </section>
    );
  }

  const first = time(points[0].date);
  const span = time(points[points.length - 1].date) - first;
  const x = (date: string) => PAD.left + ((time(date) - first) / span) * (width - PAD.left - PAD.right);
  const y = (score: number) => PAD.top + (1 - score / TOP) * (HEIGHT - PAD.top - PAD.bottom);
  const last = points[points.length - 1];
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.score).toFixed(1)}`).join("");
  const shown = hover === null ? null : points[hover];

  const seek = (clientX: number) => {
    const at = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - at) < Math.abs(x(points[best].date) - at)) best = i;
    });
    setHover(best);
  };

  return (
    <section className="block">
      <h2>Vývoj</h2>
      <div
        className="chart"
        ref={box}
        onPointerMove={(e) => seek(e.clientX)}
        onPointerDown={(e) => seek(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${title}: ${fmt(points[0].score)} dne ${longDate(points[0].date)}, ${fmt(last.score)} dne ${longDate(last.date)}`}
          >
            {[0, 5, 10].map((tick) => (
              <g key={tick}>
                <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
                <text className="chart-tick" x={PAD.left - 8} y={y(tick) + 4} textAnchor="end">
                  {tick}
                </text>
              </g>
            ))}
            <text className="chart-tick" x={PAD.left} y={HEIGHT - 6}>
              {longDate(points[0].date)}
            </text>
            <text className="chart-tick" x={width - PAD.right} y={HEIGHT - 6} textAnchor="end">
              {longDate(last.date)}
            </text>
            {shown && <line className="chart-cross" x1={x(shown.date)} x2={x(shown.date)} y1={PAD.top} y2={y(0)} />}
            <path className="chart-line" d={line} />
            <circle className="chart-dot" cx={x((shown ?? last).date)} cy={y((shown ?? last).score)} r="5" />
            {!shown && (
              <text className="chart-end" x={x(last.date) + 11} y={y(last.score) + 5}>
                {fmt(last.score)}
              </text>
            )}
          </svg>
        )}
        {shown && (
          <div className="chart-tip" style={{ left: Math.min(Math.max(x(shown.date), 62), width - 62) }}>
            <b>{fmt(shown.score)}</b> {longDate(shown.date)}
          </div>
        )}
      </div>
      <details className="table">
        <summary>Hodnoty v tabulce</summary>
        <table>
          <thead>
            <tr>
              <th>Den</th>
              <th>{title}</th>
            </tr>
          </thead>
          <tbody>
            {points.toReversed().map((p) => (
              <tr key={p.date}>
                <td>{longDate(p.date)}</td>
                <td>{fmt(p.score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
