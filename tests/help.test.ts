// Every help line, first-launch card and the confirm's answer fits its room, measured with the BUSY Bar's own font
// widths (busy-lib's font maps): the back display has 140 px between its margin and the status bar; a card and the
// confirm have the front's 72 px less 1 px each side, a first-launch card the 56 px beside its button picture. npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BACK_WORDS, CONFIRM_ANSWER, namingWords, wrapWords } from "../src/edit-view.ts";
import { HELP } from "../src/help.ts";
import { BUTTON_BLUE, advance } from "../src/buttons.ts";
import { HINTS, HINT_TEXTS, hintFront, menuFront } from "../src/menu-view.ts";
import { editFront } from "../src/edit-view.ts";
import type { Element } from "../src/screen.ts";

/** Advance of each printable letter of the small font, from busy-lib's font map. */
function widths(font: string): Map<string, number> {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${font}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[font] as { runs: number[]; firstCode: number; fallback: number[] };
  const ranges: [number, number, number][] = [];
  let prev = raw.firstCode;
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    ranges.push([first, last, raw.runs[i + 2]]);
    prev = last;
  }
  const table = new Map<string, number>();
  for (let code = 32; code < 127; code += 1) {
    const hit = ranges.find(([a, b]) => a <= code && code <= b);
    table.set(String.fromCharCode(code), hit ? hit[2] : raw.fallback[0]);
  }
  return table;
}

const SMALL = widths("small");
const width = (text: string): number => (text === "" ? 0 : [...text].reduce((sum, letter) => sum + (SMALL.get(letter) ?? 0), 0) - 1);

test("every help line fits the back display, in the shared format, and names Back", () => {
  for (const [screen, lines] of Object.entries(HELP)) {
    for (const line of lines) {
      assert.ok(width(line) <= 140, `${screen}: "${line}" is ${width(line)} px`);
      // An empty first line only where Back is the one control that does anything.
      if (line === "" && line === lines[0]) continue;
      assert.match(line, /^[A-Z0-9 ]+: [A-Z0-9 ]+(   [A-Z0-9 ]+: [A-Z0-9 ]+)*$/, `${screen}: "${line}"`);
    }
    assert.match(lines[1], /BACK: /, `${screen} names Back`);
    assert.ok(!/BACK: /.test(lines[0]), `${screen}: Back is on the second line`);
  }
});

test("the editor's Back names the screen it goes to, and every such line still fits", () => {
  for (const [screen, [, line]] of Object.entries(HELP)) {
    if (!line.includes("BACK: BACK")) continue;
    for (const word of Object.values(BACK_WORDS)) {
      const named = line.replace("BACK: BACK", `BACK: ${word}`);
      assert.ok(width(named) <= 140, `${screen}: "${named}"`);
    }
  }
});

test("Start/Pause comes first on every line that names it", () => {
  for (const [screen, [line]] of Object.entries(HELP)) {
    if (line.includes("START: ")) assert.ok(line.startsWith("START: "), screen);
  }
});

test("every first-launch card and the confirm's answer fit the front display", () => {
  // A card's words start at x 15, beside its button picture: 56 px to the 1 px margin.
  for (const [control, effect] of HINT_TEXTS) {
    assert.ok(width(control) <= 56 && width(effect) <= 56, `"${control}" ${width(control)} / "${effect}" ${width(effect)}`);
  }
  assert.ok(width(CONFIRM_ANSWER) <= 70, `${width(CONFIRM_ANSWER)} px`);
  for (const question of ["Remove it?", "Delete it?", "Reset it?"]) assert.ok(width(question) <= 70);
});

test("the naming page's steps fit the back display's rows, with the longest address", () => {
  for (const address of ["255.255.255.255", null]) {
    const lines = wrapWords(namingWords(address, 3));
    assert.ok(lines.length <= 5, `${lines.length} lines`);
    for (const line of lines) assert.ok(width(line) <= 140, `"${line}" is ${width(line)} px`);
  }
});

test("the paused card and the naming page fit the front display beside the figure", () => {
  for (const words of ["Back for later", "Name it at", "Name it in", "the web page", "255.255.255.255"]) {
    assert.ok(width(words) <= 72 - 15 - 1, `"${words}" is ${width(words)} px`);
  }
});

/** The parts of a line drawn by buttonLine, left to right: "id", "id_1", "id_2"... */
function partsOf(frame: Element[], id: string): { text: string; color: string; x: number }[] {
  return frame
    .filter((element) => element.id === id || element.id.startsWith(`${id}_`))
    .map((element) => ({ text: String(element.text), color: String(element.color), x: Number(element.x) }))
    .sort((a, b) => a.x - b.x);
}

/** Checks a line drawn by buttonLine: control names in blue, the rest in `color`, the parts end to end, and its width. */
function checkLine(frame: Element[], id: string, value: string, color: string, room: number): void {
  const parts = partsOf(frame, id);
  assert.equal(parts.map((part) => part.text).join("").replace(/ /g, ""), value.replace(/ /g, ""), `"${value}"`);
  for (const part of parts) {
    const control = /^(Hold Start|Hold OK|Start\/Pause|Start|OK|Back|Turn)$/.test(part.text);
    assert.equal(part.color, control ? BUTTON_BLUE : color, `"${part.text}" in "${value}"`);
  }
  // Each part starts where the line's text before it ends, spaces included: no gap and no overlap.
  const start = parts[0].x - advance(value.match(/^ */)?.[0] ?? "");
  for (const part of parts) assert.equal(part.x, start + advance(value.slice(0, value.indexOf(part.text))), `"${part.text}" in "${value}"`);
  assert.ok(width(value) <= room, `"${value}" is ${width(value)} px`);
}

test("the small font's advances in buttons.ts match the font map", () => {
  for (let code = 32; code < 127; code += 1) {
    const letter = String.fromCharCode(code);
    assert.equal(advance(letter), SMALL.get(letter), JSON.stringify(letter));
  }
});

test("every tip card names its control in button blue, beside its picture", () => {
  HINTS.forEach((hint, card) => {
    const frame = hintFront(card);
    checkLine(frame, "h0", hint.control, "#FFFFFFFF", 56);
    checkLine(frame, "h1", hint.effect, "#FFFFFFB0", 56);
    assert.ok(partsOf(frame, "h0").some((part) => part.color === BUTTON_BLUE), `card ${card + 1} names a control`);
  });
});

test("the menu's and the editor's hints, and the confirm card name their controls (the paused card: resume.test.ts) in button blue", () => {
  checkLine(menuFront(null), "note", "Press Start", "#FFFFFFB0", 56);
  const confirm = editFront({ stage: "confirm", question: { text: "Delete it?", danger: true }, cursor: 0, rows: [{ kind: "delete", icon: "dot", name: "Delete" }] } as never, null);
  checkLine(confirm, "note", CONFIRM_ANSWER, "#FFFFFFB0", 70);
  const option = editFront({ stage: "list", cursor: 0, items: 0, rows: [{ kind: "delete", icon: "cross", name: "Delete workout" }] } as never, null);
  checkLine(option, "note", "Press OK", "#FFFFFFB0", 56);
});
