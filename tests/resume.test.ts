// A workout left under way and picked up again, the help on the first set, and the finish's guard and idle return
// (src/run.ts). On mock timers and a mock clock. npm test
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { DESIGNS } from "../src/library.ts";
import { END_GUARD_MS, END_IDLE_MS, RESUME_WITHIN_MS, SAVE_EVERY_MS, createRun, signature, type SavedRun } from "../src/run.ts";
import type { Player } from "../src/sound.ts";
import { sessionFront, sessionHelp } from "../src/workout-view.ts";
import { HELP } from "../src/help.ts";
import { workoutOf, type Workout } from "../src/workouts.ts";

const designed = (name: string): Workout => {
  const slot = DESIGNS.findIndex((design) => design.name === name);
  return workoutOf(slot, DESIGNS[slot].plan);
};

const quiet: Player = { beep: () => undefined, tone: () => undefined, edge: () => undefined, stop: () => undefined };

function running(now = 1_000_000) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now });
  const saves: (SavedRun | null)[] = [];
  let left = 0;
  const run = createRun(quiet, {
    changed: () => undefined,
    finished: () => 1,
    left: () => (left += 1),
    refused: () => undefined,
    save: (saved) => saves.push(saved === null ? null : structuredClone(saved)),
  });
  return { run, saves, left: () => left };
}

const done = (run: ReturnType<typeof running>["run"]): void => {
  run.stop();
  mock.timers.reset();
};

test("the workout is saved as it goes: the first change at once, then at most every 2 s", () => {
  const { run, saves } = running();
  try {
    run.begin(designed("Strength"));
    assert.equal(saves.length, 0, "nothing to keep during the count-in");
    run.next(); // the first set
    assert.equal(saves.length, 1);
    assert.deepEqual(saves[0]?.at, { round: 0, item: 0, set: 0 });
    run.nudge(1);
    run.nudge(1);
    assert.equal(saves.length, 1, "quick changes wait");
    mock.timers.tick(SAVE_EVERY_MS);
    assert.equal(saves.length, 2);
    assert.equal(saves[1]?.reps, 12, "and then are kept");
  } finally {
    done(run);
  }
});

test("a saved workout is offered again, goes on from its set after a count-in, and counts its time on", () => {
  const first = running();
  const strength = designed("Strength");
  let saved: SavedRun | null = null;
  try {
    first.run.begin(strength);
    first.run.next(); // set 1
    mock.timers.tick(30_000);
    first.run.next(); // done: its rest
    saved = first.saves.at(-1) ?? null;
  } finally {
    done(first.run);
  }
  assert.ok(saved !== null);
  assert.deepEqual(saved.at, { round: 0, item: 0, set: 1 }, "the set coming up after the rest");

  const again = running(2_000_000);
  try {
    assert.ok(again.run.offer(saved, strength));
    const card = again.run.view();
    assert.equal(card?.phase, "resume");
    assert.equal(card?.number, 2);
    assert.deepEqual(sessionHelp(card!), HELP.resume);
    const front = sessionFront(card!).find((element) => element.id === "note");
    assert.equal(front?.text, "Resume set 2");
    again.run.next(); // go on: a count-in
    assert.equal(again.run.view()?.phase, "ready");
    mock.timers.tick(6000);
    const view = again.run.view();
    assert.equal(view?.phase, "work");
    assert.deepEqual(view?.at, { round: 0, item: 0, set: 1 });
    assert.equal(view?.first, false, "Back here is the set before");
    const took = again.saves.at(-1)?.took ?? 0;
    assert.ok(took >= 30, `the time before counts on: ${took}`);
  } finally {
    done(again.run);
  }
});

test("a workout is not offered when it is old or was edited since", () => {
  const { run } = running();
  const strength = designed("Strength");
  const saved: SavedRun = { slot: strength.slot, at: { round: 0, item: 1, set: 0 }, reps: 10, took: 60, done: {}, sig: "", savedAt: Date.now() };
  try {
    assert.equal(run.offer(saved, strength), false, "another workout");
    const fresh = { ...saved, sig: signature(strength) };
    assert.equal(run.offer({ ...fresh, savedAt: Date.now() - RESUME_WITHIN_MS - 1 }, strength), false, "too old");
    assert.equal(run.offer({ ...fresh, at: { round: 0, item: 99, set: 0 } }, strength), false, "no such set");
    assert.equal(run.offer({ ...fresh, savedAt: Date.now() }, strength), true);
  } finally {
    done(run);
  }
});

test("Back on the first set or on the resume card forgets the workout", () => {
  const { run, saves, left } = running();
  const strength = designed("Strength");
  try {
    run.begin(strength);
    run.next(); // set 1
    assert.equal(run.view()?.first, true);
    assert.deepEqual(sessionHelp(run.view()!), HELP.countedFirst);
    run.back();
    assert.equal(saves.at(-1), null, "forgotten");
    assert.equal(left(), 1);
    const saved: SavedRun = { slot: strength.slot, at: { round: 0, item: 1, set: 0 }, reps: 10, took: 60, done: {}, sig: signature(strength), savedAt: Date.now() };
    assert.ok(run.offer(saved, strength));
    const count = saves.length;
    run.back();
    assert.equal(saves.length, count + 1);
    assert.equal(saves.at(-1), null, "forgotten from the card");
    assert.equal(left(), 2);
  } finally {
    done(run);
  }
});

test("Back while paused leaves and keeps the workout, which is offered again where it was", () => {
  const { run, saves, left } = running();
  const quick = designed("5 Minute");
  try {
    run.begin(quick);
    run.next();
    mock.timers.tick(2000);
    run.next(); // past the first set
    run.pause();
    assert.deepEqual(sessionHelp(run.view()!), HELP.paused);
    const note = sessionFront(run.view()!).filter((element) => element.id === "note" || element.id.startsWith("note_"));
    assert.deepEqual(note.map((element) => [element.text, element.color]), [["Back", "#66CCFFFF"], ["for later", "#FFFFFFB0"]]);
    run.back();
    assert.equal(left(), 1);
    const kept = saves.at(-1);
    assert.ok(kept !== null && kept !== undefined, "kept");
    assert.deepEqual(kept.at, { round: 0, item: 1, set: 0 });
    run.stop();
    assert.ok(run.offer(kept, quick), "picked again: the offer");
    assert.equal(run.view()?.number, 2);
  } finally {
    done(run);
  }
});

test("a count-in cancelled before anything was saved leaves another workout's save alone", () => {
  const { run, saves } = running();
  try {
    run.begin(designed("Strength"));
    run.back(); // Back during the count-in
    assert.equal(saves.length, 0, "nothing saved, nothing forgotten");
  } finally {
    done(run);
  }
});

test("the finish takes no press in its first second, and goes back to the menu after two minutes alone", () => {
  const { run, saves, left } = running();
  const strength = designed("Strength");
  try {
    run.begin(strength);
    run.next();
    // Every set done, each with a press; the rests skipped.
    for (let guard = 0; guard < 100 && run.summary() === null; guard += 1) {
      mock.timers.tick(1100); // past a timed set's first second
      run.next();
    }
    assert.ok(run.summary() !== null, "the finish");
    assert.equal(saves.at(-1), null, "a finished workout is not offered again");
    assert.equal(run.endReady(), false);
    mock.timers.tick(END_GUARD_MS);
    assert.equal(run.endReady(), true);
    mock.timers.tick(END_IDLE_MS);
    assert.equal(left(), 1);
  } finally {
    done(run);
  }
});
