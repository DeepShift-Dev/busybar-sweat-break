// The editor's screens: on the front, the row or the value in hand; on the back, the workout as a list with the
// row being edited lit and a help line for the screen.
import {
  AMBER,
  BACK_LEFT,
  BOTTOM_Y,
  DIM,
  FAINT,
  GREEN,
  RED,
  ROWS,
  ROW_H,
  ROW_Y,
  SIDE_ROOM,
  SOFT,
  TEXT_X,
  TOP_Y,
  WHITE,
  backHead,
  backRow,
  backText,
  firstRow,
  icon,
  marks,
  note,
  plural,
  text,
  top,
  type Help,
} from "./elements.ts";
import { buttonLine } from "./buttons.ts";
import { HELP } from "./help.ts";
import type { Element } from "./screen.ts";

export type EditStage = "list" | "options" | "group" | "pick" | "value" | "move" | "confirm" | "naming";

/** A row of the editor's list. */
export interface EditRow {
  readonly kind: "item" | "rounds" | "roundrest" | "add" | "copy" | "name" | "reset" | "delete";
  readonly icon: string;
  readonly name: string;
  /** What the row is set to, short for the front display ("3 x 10"); empty where it is not a setting. */
  readonly side: string;
  /** The same in words for the back display ("3 sets of 10"). */
  readonly words: string;
}

/** The editor, as the views need it. */
export interface EditView {
  readonly title: string;
  readonly rows: readonly EditRow[];
  readonly cursor: number;
  /** How many of the rows are exercises. */
  readonly items: number;
  readonly stage: EditStage;
  /** While an exercise's options are open: the option the wheel is on, in words, and whether it takes away. */
  readonly option: { readonly label: string; readonly removes: boolean };
  /** While picking a group or an exercise: what is offered now, and its place among how many. */
  readonly offer: { readonly icon: string; readonly name: string; readonly count: number; readonly at: number };
  /** While a number is being set: what it is, and its value in words. */
  readonly value: { readonly word: string; readonly text: string };
  /** What the confirm screen asks, and whether it takes something away. */
  readonly question: { readonly text: string; readonly danger: boolean };
  /** The screen Back goes to from here, named on the help line. */
  readonly backTo: EditStage | "menu";
  /** The workout's place among the person's own (1 for Custom 1): its name is that one in the names setting. */
  readonly place: number;
}

/** Where Back goes, in the help line's words ("BACK: LIST"). */
export const BACK_WORDS: Record<EditStage | "menu", string> = {
  menu: "MENU",
  list: "LIST",
  options: "OPTIONS",
  group: "GROUPS",
  pick: "EXERCISES",
  value: "VALUE",
  move: "LIST",
  confirm: "OPTIONS",
  naming: "LIST",
};

function ordinal(n: number): string {
  const ends = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${ends}`;
}

/** A small word over a value: what the wheel is changing now. */
function setting(word: string, value: string): Element[] {
  return [text("cap", word, "tiny", SOFT, TEXT_X, 6, "bottom_left"), note(value, AMBER)];
}

/** The editor on the front display. `address` is the bar's on the home network, null while it is not known. */
export function editFront(view: EditView, address: string | null = null): Element[] {
  const row = view.rows[view.cursor];
  switch (view.stage) {
    case "naming":
      // The bar cannot type: the name is typed in its web page, at its own address when it is known.
      return address === null
        ? [icon(row.icon), top("Name it in", WHITE), note("the web page", AMBER)]
        : [icon(row.icon), top("Name it at", WHITE), note(address, AMBER)];
    case "options":
      return [icon(row.icon), top(row.name, WHITE), note(view.option.label, view.option.removes ? RED : AMBER)];
    case "group":
      // The squares sit on the top line here: the name below may need the whole width.
      return [icon(view.offer.icon), ...setting("GROUP", view.offer.name), ...marks(view.offer.count, view.offer.at, AMBER, FAINT, 2)];
    case "pick":
      return [icon(view.offer.icon), ...setting("EXERCISE", view.offer.name), ...marks(view.offer.count, view.offer.at, AMBER, FAINT, 2)];
    case "value":
      return [icon(row.icon), ...setting(view.value.word, view.value.text)];
    case "move":
      return [icon(row.icon), ...setting("MOVE", `${ordinal(view.cursor + 1)} of ${view.items}`), ...marks(view.items, view.cursor, AMBER)];
    case "confirm":
      // The whole width, with no picture: the answer needs the room. Only Start/Pause says yes.
      return [
        text("name", view.question.text, "small", view.question.danger ? RED : AMBER, 1, TOP_Y),
        ...buttonLine("note", CONFIRM_ANSWER, SOFT, 1, BOTTOM_Y, "bottom_left"),
      ];
    default:
      if (row.kind === "item") {
        return [icon(row.icon), top(row.name, WHITE), note(row.side, SOFT, SIDE_ROOM), ...marks(view.items, view.cursor, WHITE)];
      }
      if (row.kind === "rounds" || row.kind === "roundrest") return [icon(row.icon), top(row.name, WHITE), note(row.side)];
      return [
        icon(row.icon),
        top(row.name, row.kind === "add" || row.kind === "copy" ? GREEN : row.kind === "delete" ? RED : row.kind === "name" ? WHITE : AMBER),
        ...buttonLine("note", "Press OK", SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
      ];
  }
}

/** The confirm screen's answer line (tests/help.test.ts checks that it fits). */
export const CONFIRM_ANSWER = "Start: yes  Back: no";

const LIST_HELP: Record<EditRow["kind"], Help> = {
  item: HELP.editItem,
  rounds: HELP.editValue,
  roundrest: HELP.editValue,
  add: HELP.editAdd,
  copy: HELP.editCopy,
  name: HELP.editName,
  reset: HELP.editReset,
  delete: HELP.editDelete,
};

const STAGE_HELP: Record<Exclude<EditStage, "list">, Help> = {
  options: HELP.options,
  group: HELP.group,
  pick: HELP.pick,
  value: HELP.value,
  move: HELP.move,
  confirm: HELP.confirm,
  naming: HELP.naming,
};

/**
 * How to name a workout of one's own: the bar cannot type, so names are typed in its web page, at the bar's own
 * address when it is known. `place` is the workout's place among the person's own (1 for Custom 1).
 */
export function namingWords(address: string | null, place: number): string {
  const where = address === null ? "the BUSY Bar's web page" : address;
  return `In a browser, open ${where}, then Apps > Sweat Break > Workout names. Names go in order, with commas: this one is name ${place}.`;
}

/** Back display text is not wrapped by the bar: words in lines of up to `room` letters (30 fit in 140 px, measured in tests/help.test.ts). */
export function wrapWords(words: string, room = 30): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of words.split(" ")) {
    if (line !== "" && line.length + 1 + word.length > room) {
      lines.push(line);
      line = word;
    } else line = line === "" ? word : `${line} ${word}`;
  }
  if (line !== "") lines.push(line);
  return lines;
}

/** The editor on the back display: the workout as a list, with the row being edited lit. */
export function editBack(view: EditView, address: string | null = null): Element[] {
  const help = view.stage === "list" ? LIST_HELP[view.rows[view.cursor].kind] : STAGE_HELP[view.stage];
  // "BACK: BACK" in the table stands for one level up: it names the screen Back goes to.
  const named: Help = [help[0], help[1].replace("BACK: BACK", `BACK: ${BACK_WORDS[view.backTo]}`)];
  if (view.stage === "naming") {
    const lines = wrapWords(namingWords(address, view.place)).slice(0, ROWS);
    return [
      ...backHead(`Name ${view.title}`, "", named),
      ...lines.map((words, row) => backText(`b_n${row}`, words, "small", row === 0 ? WHITE : DIM, BACK_LEFT, ROW_Y + row * ROW_H)),
    ];
  }
  const frame = backHead(`Edit ${view.title}`, plural(view.items, "move"), named);
  const first = firstRow(view.cursor, view.rows.length);
  view.rows.slice(first, first + ROWS).forEach((entry, row) => {
    const at = first + row;
    const name = entry.kind === "add" || entry.kind === "copy" ? `+ ${entry.name}` : entry.name;
    frame.push(...backRow(row, at === view.cursor ? ">" : "", name, entry.words, at === view.cursor));
  });
  return frame;
}
