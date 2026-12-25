import { useEffect, useRef } from "react";
import { current, rate, type Area, type Gauge } from "../board.ts";
import { change, today } from "../store.ts";
import { Meter } from "./Meter.tsx";

interface Props {
  area: Area;
  gauge: Gauge;
  first: boolean;
  onBack: () => void;
  onNext: () => void;
}

/** Long enough to see the wheel light up before the next question. */
const PAUSE = 750;

/** One question of the walk through all gauges. */
export function RatingPage({ area, gauge, first, onBack, onNext }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const value = current(gauge);

  useEffect(() => () => clearTimeout(timer.current), [gauge.id]);

  const pick = (v: number) => {
    change((b) => rate(b, gauge.id, v, today()));
    clearTimeout(timer.current);
    timer.current = setTimeout(onNext, PAUSE);
  };

  return (
    <section className="question">
      <p className="quiet">{area.name}</p>
      <h1>{gauge.name}</h1>
      {gauge.ten && <p className="question-ten">Na desítce: {gauge.ten}</p>}
      <Meter id={gauge.id} name={gauge.name} value={value} onPick={pick} />
      <div className="question-foot">
        <button className="button" onClick={onBack} disabled={first}>
          Zpět
        </button>
        <button
          className="button"
          onClick={() => {
            // Confirming the same number is a rating too: the history gets a point for today.
            if (value !== null) change((b) => rate(b, gauge.id, value, today()));
            onNext();
          }}
        >
          {value === null ? "Přeskočit" : "Beze změny"}
        </button>
      </div>
    </section>
  );
}
