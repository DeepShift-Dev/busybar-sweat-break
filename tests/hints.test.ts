// The guard on Start in a timed set, the counted set's button hint, and the hints' text widths: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { MENU_WIDTH } from "../src/end-view.ts";
import { DESIGNS } from "../src/library.ts";
import { HINT_MS, SKIP_GUARD_MS, createRun } from "../src/run.ts";
import type { Player } from "../src/sound.ts";
import { DONE_WIDTH } from "../src/workout-view.ts";
import { workoutOf, type Workout } from "../src/workouts.ts";

const designed = (name: string): Workout => {
  const slot = DESIGNS.findIndex((design) => design.name === name);
  return workoutOf(slot, DESIGNS[slot].plan);
};

const quiet: Player = { beep: () => undefined, tone: () => undefined, edge: () => undefined, stop: () => undefined };

/** A run with its blinks written down, on mock timers and a mock clock. */
function running(name: string) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const blinks: (string | undefined)[] = [];
  const run = createRun(quiet, {
    changed: (led) => blinks.push(led),
    finished: () => 1,
    left: () => undefined,
    refused: () => blinks.push("#FFB020FF"),
    save: () => undefined,
  });
  run.begin(designed(name));
  run.next(); // Start in the count-in: the first set begins.
  return { run, blinks };
}

test("Start does nothing in a timed set's first second, then skips as before", () => {
  const { run, blinks } = running("5 Minute");
  try {
    const first = run.view();
    assert.equal(first?.phase, "work");
    assert.equal(first?.workout.exercises[first.at.item].timed, true);
    mock.timers.tick(SKIP_GUARD_MS - 100);
    run.next();
    assert.deepEqual(run.view()?.at, first?.at, "a stray press keeps the set");
    assert.equal(run.view()?.phase, "work");
    assert.equal(blinks[blinks.length - 1], "#FFB020FF", "the refused press blinks amber");
    mock.timers.tick(200);
    run.next();
    assert.notDeepEqual({ phase: run.view()?.phase, at: run.view()?.at }, { phase: "work", at: first?.at }, "after the first second it skips");
  } finally {
    run.stop();
    mock.timers.reset();
  }
});

test("a counted set names its button for two seconds, and Start counts it done at once", () => {
  const { run } = running("Strength");
  try {
    const view = run.view();
    assert.equal(view?.workout.exercises[view.at.item].timed, false);
    assert.equal(view?.hint, true);
    mock.timers.tick(HINT_MS);
    assert.equal(run.view()?.hint, false, "then the squares come back");
    run.next();
    assert.equal(run.view()?.phase, "rest", "a counted set is not guarded");
  } finally {
    run.stop();
    mock.timers.reset();
  }
});

/** How wide a text is in a font of the BUSY Bar, read from busy-lib's own tables. */
function widthOf(font: string, text: string): number {
  const path = new URL(`../node_modules/@busy-app/busy-lib/dist/Utils/font/maps/${font}.json`, import.meta.url);
  const raw = JSON.parse(readFileSync(path, "utf8")).fonts[font];
  const advance = new Map<number, number>();
  let prev = raw.firstCode;
  for (let i = 0; i < raw.runs.length; i += 5) {
    const first = prev + raw.runs[i];
    const last = first + raw.runs[i + 1];
    for (let code = first; code <= last; code += 1) advance.set(code, raw.runs[i + 2]);
    prev = last;
  }
  let sum = 0;
  for (const letter of text) sum += advance.get(letter.charCodeAt(0)) ?? raw.fallback[0];
  return sum - 1;
}

test("the hints' words are as wide as the views say", () => {
  assert.equal(widthOf("small", "done"), DONE_WIDTH);
  assert.equal(widthOf("small", "menu"), MENU_WIDTH);
  // The longest reps line and the hint keep a gap on the bottom line: 100 reps from x 15, the hint from x 46.
  assert.ok(15 + widthOf("small", "100 reps") < 71 - DONE_WIDTH - 2 - 7);
  // "Done!" and the menu hint on the top line.
  assert.ok(15 + widthOf("normal", "Done!") < 71 - MENU_WIDTH - 2 - 7);
});
