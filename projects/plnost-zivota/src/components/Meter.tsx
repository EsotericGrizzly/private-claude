import type { CSSProperties } from "react";
import { TOP } from "../board.ts";
import { onRamp, RAMP } from "../ramp.ts";

interface Props {
  id: string;
  name: string;
  value: number | null;
  onPick: (value: number) => void;
  /** Outline the next step in gold. */
  showNext?: boolean;
}

/** Ten steps to tap. Radio buttons underneath, so the keyboard and screen readers work as expected. */
export function Meter({ id, name, value, onPick, showNext }: Props) {
  return (
    <fieldset className="meter">
      <legend className="sr">{name}: kolik z deseti</legend>
      {RAMP.map((color, i) => {
        const step = i + 1;
        const on = value !== null && step <= value;
        return (
          <label
            key={step}
            className="cell"
            data-on={on || undefined}
            data-next={(showNext && value !== null && step === value + 1) || undefined}
            data-goal={step === TOP || undefined}
            style={{ "--step": color, "--on": onRamp(step) } as CSSProperties}
          >
            <input type="radio" name={`meter-${id}`} value={step} checked={value === step} onChange={() => onPick(step)} />
            <span>{step}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
