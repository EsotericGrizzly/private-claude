/**
 * Colour of each step from one to ten. The level rises like water, from deep to bright;
 * the last step is gold. Gold means only one thing on the page: the goal and the way to it.
 */
export const RAMP = [
  "#284a99", "#1c62ab", "#0479ba", "#0091c4", "#05a9cf",
  "#2ac0d4", "#60d5d4", "#8de7d7", "#b7f9de", "#ffc861",
] as const;

/** Text colour that is readable on a lit step. */
export const onRamp = (step: number): string => (step <= 3 ? "#fff" : "#04070c");
