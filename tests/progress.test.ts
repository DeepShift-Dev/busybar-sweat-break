// The line along the top of the front display that shows how far along the whole workout is (src/workout-view.ts):
// it grows set by set in Strength, stays in its room, and is not on the resume card. npm test
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { DESIGNS } from "../src/library.ts";
import { createRun } from "../src/run.ts";
import type { Player } from "../src/sound.ts";
import type { Element } from "../src/screen.ts";
import { LINE_W, LINE_X, overall, sessionFront } from "../src/workout-view.ts";
import { workoutOf } from "../src/workouts.ts";

const quiet: Player = { beep: () => undefined, tone: () => undefined, edge: () => undefined, stop: () => undefined };

/** How many pixels of the line are lit. */
const lit = (frame: Element[]): number => Number(frame.find((element) => element.id === "line_done")?.width ?? 0);

test("the line fills its room: green for what is done, faint for the rest, never past it", () => {
  for (const share of [0, 0.01, 0.5, 0.999, 1, 1.4, -0.2]) {
    const line = overall(share);
    const total = line.reduce((sum, element) => sum + Number(element.width), 0);
    assert.equal(total, LINE_W, `share ${share}`);
    assert.equal(line[0].x, LINE_X);
    for (const element of line) assert.ok(Number(element.x) + Number(element.width) <= 71, "the last column stays free");
    assert.ok(line.every((element) => element.y === 0 && element.height === 1));
  }
});

test("in Strength the line grows with every set of every exercise", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const run = createRun(quiet, { changed: () => undefined, finished: () => 1, left: () => undefined, refused: () => undefined, save: () => undefined });
  try {
    const slot = DESIGNS.findIndex((design) => design.name === "Strength");
    run.begin(workoutOf(slot, DESIGNS[slot].plan));
    let before = -1;
    let sets = 0;
    for (let step = 0; step < 200 && run.summary() === null; step += 1) {
      const view = run.view();
      if (view === null) break;
      if (view.phase === "work") {
        const now = lit(sessionFront(view));
        assert.ok(now > before, `set ${sets + 1}: ${now} px after ${before} px`);
        before = now;
        sets += 1;
      }
      run.next();
      mock.timers.tick(1500);
    }
    assert.ok(sets > 3, `${sets} sets seen`);
  } finally {
    run.stop();
    mock.timers.reset();
  }
});

test("the top line sits a pixel lower under the progress line, so a clear row parts them", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const run = createRun(quiet, { changed: () => undefined, finished: () => 1, left: () => undefined, refused: () => undefined, save: () => undefined });
  try {
    const slot = DESIGNS.findIndex((design) => design.name === "Strength");
    run.begin(workoutOf(slot, DESIGNS[slot].plan));
    for (let step = 0; step < 4; step += 1) {
      const frame = sessionFront(run.view()!);
      // Small capitals start 2 px below y: at y 0 they take rows 2 to 6, and row 1 stays clear.
      assert.equal(frame.find((element) => element.id === "name")?.y, 0, `step ${step}`);
      run.next();
    }
    run.pause();
    assert.equal(sessionFront(run.view()!).find((element) => element.id === "name")?.y, 0, "paused");
  } finally {
    run.stop();
    mock.timers.reset();
  }
});
