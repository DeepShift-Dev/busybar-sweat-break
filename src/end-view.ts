// The finish: a cheering figure, how long the workout took and the streak on the front; the sets and reps done
// on the back.
import { GOLD, HINT_RIGHT, backHead, backRow, icon, note, plural, startHint, title } from "./elements.ts";
import { HELP } from "./help.ts";
import type { Element } from "./screen.ts";
import { clock, type Workout } from "./workouts.ts";

/** What a finished workout comes to. */
export interface Summary {
  readonly took: number;
  readonly streak: number;
  /** The sets done; a set done again after Back counts once. */
  readonly sets: number;
  /** The reps done in counted sets. */
  readonly reps: number;
}

/** "menu" in the small font, in pixels (tests/hints.test.ts checks it against the font). */
export const MENU_WIDTH = 17;
/** The hint's letters stand on row 7, the foot of "Done!" (bottom-aligned small text stands 3 rows above y). */
const HINT_Y = 10;

/**
 * The front display: the time taken, and the streak, which scrolls into view where the line is too short. Beside
 * "Done!", the button that goes back to the menu (every button does after the first second; Start/Pause is the one
 * named). Left alone for two minutes, it goes back by itself.
 */
export function endFront(summary: Summary): Element[] {
  return [
    icon("cheer"),
    title("Done!", GOLD),
    ...startHint("menu", "menu", MENU_WIDTH, HINT_RIGHT, HINT_Y),
    note(`Took ${clock(summary.took)}   Streak: ${plural(summary.streak, "day")}`),
  ];
}

/** The back display: how long it took, the streak, the sets and the reps done. */
export function endBack(workout: Workout, summary: Summary): Element[] {
  const frame = backHead(workout.name, "done", HELP.end, 1);
  const lines: [string, string][] = [
    ["Took", clock(summary.took)],
    ["Streak", plural(summary.streak, "day")],
    ["Sets done", String(summary.sets)],
  ];
  if (summary.reps > 0) lines.push(["Reps done", String(summary.reps)]);
  lines.forEach(([name, value], row) => frame.push(...backRow(row, "", name, value, row === 0)));
  return frame;
}
