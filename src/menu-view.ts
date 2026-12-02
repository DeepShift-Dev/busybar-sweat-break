// The menu, front and back, and the first launch's hint cards that are shown over it.
import { buttonLine, buttonPicture, type Button } from "./buttons.ts";
import { GREEN, ROWS, SOFT, TEXT_X, TOP_Y, BOTTOM_Y, WHITE, backHead, backRow, firstRow, icon, note, plural, title } from "./elements.ts";
import { HELP } from "./help.ts";
import type { Element } from "./screen.ts";
import { clock, type Workout } from "./workouts.ts";

/** A row of the menu: a workout, or null for "New workout". */
export type MenuEntry = Workout | null;

/** The menu: one workout at a time, with about how long it is; after the last one, the way to make another. */
export function menuFront(workout: MenuEntry): Element[] {
  if (workout === null) return [icon("plus"), title("New workout", GREEN), ...buttonLine("note", "Press Start", SOFT, TEXT_X, BOTTOM_Y, "bottom_left")];
  const minutes = Math.max(1, Math.round(workout.about / 60));
  return [icon(workout.icon), title(workout.name, WHITE), note(`${plural(workout.exercises.length, "move")}  ${minutes} min`)];
}

/**
 * The menu on the back display: every workout, the chosen one lit, and its streak of days where it has one. While the
 * first-launch tips show, their help.
 */
export function menuBack(entries: readonly MenuEntry[], chosen: number, streaks: readonly number[], tips = false): Element[] {
  const count = entries.filter((entry) => entry !== null).length;
  const picked = entries[chosen];
  const streak = picked === null || picked === undefined ? 0 : (streaks[picked.slot] ?? 0);
  const side = streak > 0 ? `${streak} day streak` : plural(count, "workout");
  const frame = backHead("Sweat Break", side, tips ? HELP.tips : picked === null ? HELP.menuNew : HELP.menu);
  const first = firstRow(chosen, entries.length);
  entries.slice(first, first + ROWS).forEach((workout, row) => {
    const at = first + row;
    const lit = at === chosen;
    if (workout === null) frame.push(...backRow(row, lit ? ">" : "", "+ New workout", "", lit));
    else frame.push(...backRow(row, lit ? ">" : "", workout.name, clock(workout.about), lit));
  });
  return frame;
}

/** The first launch's cards: one control each, its picture, and what it does. */
export const HINTS: readonly { readonly button: Button; readonly control: string; readonly effect: string }[] = [
  { button: "turn", control: "Turn wheel", effect: "pick a workout" },
  { button: "start", control: "Press Start", effect: "begin, then next" },
  { button: "ok", control: "Press OK", effect: "pause" },
  { button: "back", control: "Press Back", effect: "the set before" },
  { button: "back", control: "Back on set 1", effect: "cancels workout" },
  { button: "hold", control: "Hold OK", effect: "edit a workout" },
];

/** The cards' words, two lines each: the tests measure them against the room beside the picture. */
export const HINT_TEXTS: readonly (readonly [string, string])[] = HINTS.map((hint) => [hint.control, hint.effect]);

export const HINT_CARDS = HINTS.length;

export function hintFront(card: number): Element[] {
  const hint = HINTS[card] ?? HINTS[0];
  return [
    buttonPicture(hint.button),
    ...buttonLine("h0", hint.control, WHITE, TEXT_X, TOP_Y, "top_left"),
    ...buttonLine("h1", hint.effect, SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
  ];
}
