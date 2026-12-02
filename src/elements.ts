// The building blocks every screen is made of: the palette, the front display's lines and squares, and the back
// display's header, rows and help line. The screens themselves are in menu-view, workout-view, end-view and edit-view.
import type { Element } from "./screen.ts";

export const WHITE = "#FFFFFFFF";
export const SOFT = "#FFFFFFB0";
export const DIM = "#FFFFFF70";
export const FAINT = "#FFFFFF38";
export const GREEN = "#40E070FF";
export const AMBER = "#FFB020FF";
export const BLUE = "#60B0FFFF";
export const RED = "#FF5050FF";
export const GOLD = "#FFD040FF";

// ---------------------------------------------------------------- the front display (72x16)
//
// It always reads the same way: an animated figure on the left, what it is about on the top line, and how it
// stands on the bottom line.

const WIDTH = 72;
export const TEXT_X = 15;
export const TOP_Y = -1;
export const BOTTOM_Y = 17;
/** Hints on the bottom line end here, leaving the display's last column free. */
export const HINT_RIGHT = 71;
/** The room for words on the bottom line beside the squares (the reps, a row's value in the editor). */
export const SIDE_ROOM = 34;

export function text(
  id: string,
  value: string,
  font: "tiny" | "small",
  color: string,
  x: number,
  y: number,
  align: "top_left" | "bottom_left" = "top_left",
): Element {
  return { id, type: "text", text: value, font, color, x, y, align };
}

/** A text beside the icon that may be longer than its room: the BUSY Bar scrolls it by itself when it is. */
function line(
  id: string,
  value: string,
  font: "small" | "normal",
  color: string,
  y: number,
  align: "top_left" | "bottom_left",
  room = WIDTH - TEXT_X - 1,
): Element {
  return {
    id,
    type: "text",
    text: value,
    font,
    color,
    x: TEXT_X,
    y,
    align,
    width: room,
    scroll_rate: 900,
    scroll_start_delay: 900,
    scroll_repeat_delay: 1500,
  };
}

/** An icon: its animation in the app's package, one of the .anim files drawn by tools/make_art.py. */
export function icon(name: string): Element {
  return { id: "icon", type: "animation", path: `animations/${name}.anim`, loop: true, section: "default", x: 1, y: 1, align: "top_left" };
}

export function top(value: string, color: string): Element {
  return line("name", value, "small", color, TOP_Y, "top_left");
}

export function title(value: string, color: string): Element {
  // Every title in the one font, a size up from the rest of the text, whatever its length: the designed names
  // all fit in it, and a longer one of the person's own scrolls. Its capitals sit on rows 1 to 7, so the two lines
  // keep a pixel free above and below.
  return line("name", value, "normal", color, TOP_Y, "top_left", WIDTH - TEXT_X);
}

export function note(value: string, color = SOFT, room?: number): Element {
  return line("note", value, "small", color, BOTTOM_Y, "bottom_left", room);
}

/**
 * The Start/Pause button as it looks from above, 7x3: a wide plate whose front edge is the longest (the shared
 * pattern START_7 in .tools/button_glyphs.py of the contest project). Gray like SOFT text, which it sits beside.
 */
const START_GLYPH = [".#####.", "#######", "#######"];
const GLYPH_W = 7;
const GLYPH_GAP = 2;

/**
 * A hint that names the button: the Start/Pause picture, then a word in small letters, ending at `right` with
 * the word's letters on the line `y` (bottom-aligned small text). `wordWidth` comes from the font's widths, checked
 * in the tests.
 */
export function startHint(id: string, word: string, wordWidth: number, right: number, y: number): Element[] {
  const wordX = right - wordWidth;
  const data = ["! XPM2", `${GLYPH_W} ${START_GLYPH.length} 2 1`, ". c none", "# c #B0B0B0", ...START_GLYPH].join("\n");
  return [
    { id: `${id}_btn`, type: "xpmbitmap", data, x: wordX - GLYPH_GAP - GLYPH_W, y: y - 5, align: "top_left", z_index: 2 },
    { ...text(`${id}_word`, word, "small", SOFT, wordX, y, "bottom_left"), z_index: 2 },
  ];
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** One square per choice: those before `at` in `done`, the one at `at` in `color`, the rest faint. */
export function marks(count: number, at: number, color: string, done = FAINT, y = 11): Element[] {
  const size = count <= 6 ? 3 : count <= 8 ? 2 : 1;
  const pitch = size + 1;
  const out: Element[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      id: `sq${i}`,
      type: "rectangle",
      x: WIDTH - pitch * (count - i),
      y,
      width: size,
      height: 3,
      fill: "solid",
      fill_colors: [i < at ? done : i === at ? color : FAINT],
      border_width: 0,
      align: "top_left",
    });
  }
  return out;
}

// ---------------------------------------------------------------- the back display (160x80)
//
// Every screen has a header with a rule under it, up to five rows, and two help lines naming every control that does
// something there, in the format all the apps share: Start/Pause first, then OK, then the wheel; holds and Back on
// the second line (tests/help.test.ts checks the format and the widths).

/** A screen's two help lines: `CONTROL: ACTION` pairs, three spaces apart. */
export type Help = readonly [string, string];

/** The back display's right 12 px are the BUSY Bar's own status bar. */
const BACK_RIGHT = 144;
export const BACK_LEFT = 4;
/** Where a back row's name starts, after its mark (">" or "x"). */
export const NAME_X = 14;
/** The rows of a list under the header: five, or four where a status line sits under them. */
export const ROWS = 5;
export const ROW_Y = 17;
export const ROW_H = 9;
/** The rule under the header, which fills as a workout goes. */
const RULE_Y = 14;
/** The bottoms of the two help lines. */
const HELP_Y = [70, 79] as const;

export function backText(
  id: string,
  value: string,
  font: "tiny" | "small",
  color: string,
  x: number,
  y: number,
  align: "top_left" | "top_right" | "bottom_left" = "top_left",
): Element {
  return { id, type: "text", display: "back", text: value, font, color, x, y, align };
}

function backRect(id: string, x: number, width: number, height: number, color: string): Element {
  return { id, type: "rectangle", display: "back", x, y: RULE_Y, width, height, fill: "solid", fill_colors: [color], border_width: 0, align: "top_left" };
}

/** The header, its rule and the help line. With `share`, the rule is a bar that fills from the left. */
export function backHead(name: string, side: string, help: Help, share?: number): Element[] {
  const width = BACK_RIGHT - BACK_LEFT;
  const frame = [
    backText("b_title", name, "small", WHITE, BACK_LEFT, 3),
    backText("b_side", side, "small", DIM, BACK_RIGHT, 3, "top_right"),
    backRect("b_rule", BACK_LEFT, width, share === undefined ? 1 : 2, FAINT),
    backText("b_help0", help[0], "small", DIM, BACK_LEFT, HELP_Y[0], "bottom_left"),
    backText("b_help1", help[1], "small", DIM, BACK_LEFT, HELP_Y[1], "bottom_left"),
  ];
  // The filled part goes under its own id, drawn over the rule: an element cannot be sized to nothing.
  const filled = share === undefined ? 0 : Math.round(width * Math.max(0, Math.min(1, share)));
  if (filled > 0) frame.push({ ...backRect("b_fill", BACK_LEFT, filled, 2, SOFT), z_index: 1 });
  return frame;
}

/** The first of `rows` rows shown, so that row `at` of `count` is in sight with what follows it. */
export function firstRow(at: number, count: number, rows = ROWS): number {
  return Math.max(0, Math.min(at - 2, count - rows));
}

export function backRow(row: number, mark: string, name: string, side: string, lit: boolean): Element[] {
  const y = ROW_Y + row * ROW_H;
  const color = lit ? WHITE : DIM;
  return [
    backText(`b_k${row}`, mark, "small", color, BACK_LEFT, y),
    backText(`b_n${row}`, name, "small", color, NAME_X, y),
    backText(`b_t${row}`, side, "small", color, BACK_RIGHT, y, "top_right"),
  ];
}
