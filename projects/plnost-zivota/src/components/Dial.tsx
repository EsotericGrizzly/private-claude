import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fmt, TOP } from "../board.ts";
import { cellPath, fitLabel, lit, plan, slices, type Drawn } from "../dial.ts";
import { RAMP } from "../ramp.ts";

export interface DialItem {
  id: string;
  name: string;
  value: number | null;
  href: string;
}

interface Props {
  /** "" for the whole life, otherwise the id of the open area. */
  scene: string;
  items: DialItem[];
  score: number | null;
  /** The slice whose next step is worth taking first. */
  next?: string;
  /** While rating: the slice being rated, the others step back. */
  active?: string;
  label: string;
  /** Where the hub leads, if anywhere. */
  back?: { href: string; label: string };
}

const HUB = 56;
const PITCH = 11.2;
const THICK = 9;
const GAP = 5;
const RIM = HUB + TOP * PITCH;
const rings = Array.from({ length: TOP }, (_, i) => i);
const ring = (i: number, a0: number, a1: number) => cellPath(HUB + i * PITCH, HUB + i * PITCH + THICK, a0, a1, GAP);

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Moves the wheel from what it shows now to what it should show. */
function useDrawn(items: DialItem[], scene: string) {
  const signature = items.map((i) => `${i.id}:${i.value}`).join("|");
  const target = useMemo<Drawn[]>(
    () => slices(items.length).map((s, i) => ({ ...s, key: items[i].id, v: items[i].value ?? 0, o: 1 })),
    [signature],
  );
  const [drawn, setDrawn] = useState<Drawn[]>(() => target.map((d) => ({ ...d, v: 0 })));
  const [opening, setOpening] = useState(false);
  const shown = useRef({ drawn, keys: new Set(target.map((d) => d.key)), scene: null as string | null });

  useEffect(() => {
    const last = shown.current;
    const first = last.scene === null;
    const changed = !first && last.scene !== scene;
    const { from, to } = plan(last.drawn.filter((d) => last.keys.has(d.key)), last.scene ?? scene, target, scene);
    const length = calm() ? 0 : first ? 1100 : changed ? 680 : 450;
    const start = performance.now();
    let frame = 0;
    shown.current = { drawn: last.drawn, keys: new Set(target.map((d) => d.key)), scene };
    setOpening(changed && length > 0);

    const step = (now: number) => {
      const t = length ? Math.min(1, Math.max(0, now - start) / length) : 1;
      const e = ease(t);
      const frameNow =
        t < 1
          ? from.map((f, i) => ({
              key: f.key,
              a0: mix(f.a0, to[i].a0, e),
              a1: mix(f.a1, to[i].a1, e),
              v: mix(f.v, to[i].v, e),
              o: mix(f.o, to[i].o, e),
            }))
          : target;
      shown.current.drawn = frameNow;
      setDrawn(frameNow);
      if (t < 1) frame = requestAnimationFrame(step);
      else setOpening(false);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, scene]);

  return { drawn, target, opening };
}

function Slice({ d }: { d: Drawn }) {
  return (
    <g opacity={d.o}>
      <path className="dial-well" d={rings.map((i) => ring(i, d.a0, d.a1)).join("")} />
      <path className="dial-goal" d={ring(TOP - 1, d.a0, d.a1)} />
      {rings.map((i) => {
        const part = lit(d.v, i);
        // Too short to draw: thinner than the gap that is cut from its sides.
        if (part <= 0 || part * (d.a1 - d.a0) * (HUB + i * PITCH) < GAP + 1) return null;
        return <path key={i} fill={RAMP[i]} d={ring(i, d.a0, d.a0 + part * (d.a1 - d.a0))} />;
      })}
    </g>
  );
}

const at = (r: number, a: number) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;

/** The arc a name sits on. In the lower half it runs the other way, so that nothing is upside down. */
function rimArc(a0: number, a1: number) {
  const mid = (a0 + a1) / 2;
  const half = Math.min((a1 - a0) / 2, 1.4);
  const low = Math.cos(mid) < -0.01;
  const r = low ? RIM + 23 : RIM + 12;
  const d = low
    ? `M${at(r, mid + half)}A${r} ${r} 0 0 0 ${at(r, mid - half)}`
    : `M${at(r, mid - half)}A${r} ${r} 0 0 1 ${at(r, mid + half)}`;
  return { d, room: 2 * half * r - 8 };
}

export function Dial({ scene, items, score, next, active, label, back }: Props) {
  const id = useId().replace(/\W/g, "");
  const { drawn, target, opening } = useDrawn(items, scene);

  return (
    <div className="dial" data-opening={opening || undefined}>
      {/* The light the lit part throws: the same shapes, blurred. */}
      <svg className="dial-glow" viewBox="-200 -200 400 400" aria-hidden="true">
        {target.map((d) =>
          rings.map((i) =>
            lit(d.v, i) > 0.15 ? <path key={d.key + i} fill={RAMP[i]} d={ring(i, d.a0, d.a0 + lit(d.v, i) * (d.a1 - d.a0))} /> : null,
          ),
        )}
      </svg>

      <svg className="dial-face" viewBox="-200 -200 400 400" role="group" aria-label={label}>
        {drawn.map((d) => (
          <g key={d.key} className="dial-slice" data-dim={(active !== undefined && active !== d.key) || undefined}>
            <Slice d={d} />
          </g>
        ))}

        {items.length === 0 && <circle className="dial-empty" r={(HUB + RIM) / 2} strokeWidth={RIM - HUB} />}

        {!opening && (
          <g className="dial-names">
            {items.map((item, i) => {
              const { a0, a1 } = target[i] ?? { a0: 0, a1: 0 };
              const arc = rimArc(a0, a1);
              // Areas are averages, gauges are whole numbers.
              const value = item.value === null || scene === "" ? fmt(item.value) : String(item.value);
              const fit = fitLabel(item.name || "Bez názvu", value, arc.room);
              return (
                <a
                  key={item.id}
                  href={item.href}
                  className="dial-link"
                  data-dim={(active !== undefined && active !== item.id) || undefined}
                  aria-label={`${item.name}: ${item.value === null ? "zatím bez hodnocení" : `${value} z 10`}`}
                >
                  <path className="dial-hit" d={cellPath(HUB - 2, 199, a0, a1, 2)} />
                  {item.id === next && item.value !== null && item.value < TOP && (
                    <path className="dial-next" d={ring(Math.floor(item.value), a0, a1)} />
                  )}
                  <path id={`${id}-${i}`} d={arc.d} fill="none" />
                  <text fontSize={fit.size}>
                    <textPath href={`#${id}-${i}`} startOffset="50%" textAnchor="middle">
                      {fit.text} <tspan className="dial-value">{value}</tspan>
                    </textPath>
                  </text>
                </a>
              );
            })}
          </g>
        )}

        <Hub score={score} back={back} />
      </svg>
    </div>
  );
}

function Hub({ score, back }: Pick<Props, "score" | "back">) {
  const face = (
    <>
      <circle r={HUB - 5} fill="transparent" />
      <text className="dial-score" y="8">
        {fmt(score)}
      </text>
      <text className="dial-of" y="33">
        z 10
      </text>
    </>
  );
  return back ? (
    <a href={back.href} className="dial-hub" aria-label={back.label}>
      {face}
    </a>
  ) : (
    <g className="dial-hub">{face}</g>
  );
}
