// The on-bar editor (src/editor.ts), driven as a person would: wheel turns, presses and Back. npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { createEditor } from "../src/editor.ts";
import { asPress, decode } from "../src/input.ts";
import { DESIGNS, samePlan, type Plan } from "../src/library.ts";
import { workoutOf } from "../src/workouts.ts";

const FIVE = DESIGNS.findIndex((design) => design.name === "5 Minute");
const STRENGTH = DESIGNS.findIndex((design) => design.name === "Strength");
const CUSTOM = DESIGNS.findIndex((design) => design.custom);

/** An editor open on a workout, with every save it makes, and the controls a person has. */
function editing(slot: number, plan: Plan = DESIGNS[slot].plan) {
  const saved: { slot: number; plan: Plan }[] = [];
  const limits: number[] = [];
  const editor = createEditor(
    (at, made) => saved.push({ slot: at, plan: made }),
    () => "Test",
    () => CUSTOM + 1,
    (delta) => limits.push(delta),
  );
  editor.open(slot, plan);
  const press = (key: "ok" | "start" | "back"): boolean => editor.input(decode({ key, action: "short" })!);
  const turn = (delta: 1 | -1, times = 1): void => {
    for (let i = 0; i < times; i += 1) {
      editor.input(decode({ key: "encoder", action: delta > 0 ? "clockwise" : "counterclockwise", delta })!);
    }
  };
  const last = (): Plan => {
    const plan = saved.at(-1)?.plan;
    assert.ok(plan, "something was saved");
    return plan;
  };
  const hold = (key: "ok" | "start" | "back"): boolean => editor.input(asPress(decode({ key, action: "long" })!));
  return { editor, saved, limits, press, hold, turn, last, view: () => editor.view() };
}

test("Back from the list leaves the editor, and nothing is saved", () => {
  const { press, saved } = editing(STRENGTH);
  assert.equal(press("back"), false);
  assert.equal(saved.length, 0);
});

test("removing an exercise asks first: OK and the wheel only nudge, Back says no, Start says yes", () => {
  const { press, turn, view, saved, last, limits } = editing(STRENGTH);
  press("ok"); // Push-ups' options, on Sets
  turn(-1); // round to Remove
  assert.deepEqual(view().option, { label: "Remove", removes: true });
  press("ok");
  assert.equal(view().stage, "confirm");
  assert.deepEqual(view().question, { text: "Remove it?", danger: true });
  press("ok");
  turn(1);
  assert.equal(view().stage, "confirm", "OK and the wheel answer nothing");
  assert.equal(limits.length, 2, "each shows it");
  press("back"); // no
  assert.equal(view().stage, "options");
  assert.equal(saved.length, 0);
  press("ok");
  press("start"); // yes
  assert.equal(view().stage, "list");
  assert.deepEqual(last().items.map((item) => item[0]), ["squat", "lunge", "situp", "plank"]);
});

test("a designed workout keeps its last exercise: Remove is not offered for it", () => {
  const { press, turn, view } = editing(STRENGTH, { rounds: 1, roundRest: 60, items: [["pushup", 3, 10, 0, 60]] });
  press("ok");
  const labels = new Set<string>();
  for (let i = 0; i < 8; i += 1) {
    labels.add(view().option.label);
    turn(1);
  }
  assert.ok(![...labels].includes("Remove"));
  assert.equal(labels.size, 6);
});

test("a workout named for its length offers Change and Move only, and a swap keeps its length", () => {
  const { press, turn, view, last } = editing(FIVE);
  press("ok");
  assert.equal(view().option.label, "Change");
  turn(1);
  assert.equal(view().option.label, "Move");
  turn(1);
  press("ok"); // Change: the group of Jumping jacks, Cardio
  assert.equal(view().offer.name, "Cardio");
  turn(1); // Cool down
  press("ok");
  press("ok"); // its first exercise, Toe touch
  assert.deepEqual(last().items[0], ["toetouch", 1, 40, 1, 25]);
  assert.equal(workoutOf(FIVE, last()).about, 5 * 60);
});

test("Copy to add puts a timed workout into a free workout of the person's own, where everything can change", () => {
  const { press, turn, view, editor, saved } = editing(FIVE);
  turn(-1); // round to the last row, Copy to add
  assert.equal(view().rows[view().cursor].kind, "copy");
  press("ok");
  assert.equal(saved.at(-1)?.slot, CUSTOM + 1);
  assert.equal(editor.slot(), CUSTOM + 1);
  assert.ok(view().rows.some((row) => row.kind === "add"));
});

test("a value changes with the wheel, is saved on OK, and Back leaves it as it was", () => {
  const { press, turn, view, saved, last } = editing(STRENGTH);
  press("ok"); // options, on Sets
  press("ok"); // the number of sets
  turn(1, 2);
  assert.deepEqual(view().value, { word: "SETS", text: "5" });
  press("back");
  assert.equal(view().stage, "options");
  assert.equal(saved.length, 0);
  press("ok");
  turn(1, 2);
  press("ok");
  assert.equal(view().stage, "options");
  assert.equal(last().items[0][1], 5);
});

test("Start picks an exercise up; the wheel moves it; Back puts it back; Start puts it down", () => {
  const { press, turn, view, saved, last } = editing(STRENGTH);
  press("start");
  assert.equal(view().stage, "move");
  turn(1);
  assert.equal(view().rows[1].name, "Push-ups");
  press("back");
  assert.equal(view().rows[0].name, "Push-ups");
  assert.equal(view().cursor, 0);
  assert.equal(saved.length, 0);
  press("start");
  turn(1);
  press("start");
  assert.equal(view().stage, "list");
  assert.deepEqual(last().items.map((item) => item[0]).slice(0, 2), ["squat", "pushup"]);
});

test("switching a counted exercise to a time gives it a usual time", () => {
  const { press, turn, view, last } = editing(STRENGTH);
  press("ok");
  turn(1, 2);
  assert.equal(view().option.label, "Count: reps");
  press("ok");
  assert.deepEqual(last().items[0], ["pushup", 3, 20, 1, 60]);
});

test("a changed designed workout offers Reset, which asks and puts the design back", () => {
  const { press, turn, view, last } = editing(STRENGTH);
  press("ok");
  press("ok");
  turn(1);
  press("ok"); // 4 sets, saved
  press("back"); // the list
  turn(-1); // round to the last row
  assert.equal(view().rows[view().cursor].kind, "reset");
  press("ok");
  assert.deepEqual(view().question, { text: "Reset it?", danger: false });
  press("start");
  assert.ok(samePlan(last(), DESIGNS[STRENGTH].plan));
});

test("a new workout of the person's own starts from the first group, and deleting it empties its slot", () => {
  const { press, turn, view, last } = editing(CUSTOM, { rounds: 1, roundRest: 60, items: [] });
  assert.deepEqual(view().rows.map((row) => row.kind), ["add"]);
  press("ok");
  assert.equal(view().offer.name, "Upper body");
  press("ok");
  press("ok"); // Push-ups, as it comes
  assert.deepEqual(last().items, [["pushup", 3, 10, 0, 60]]);
  turn(-1); // round to Delete workout
  assert.equal(view().rows[view().cursor].kind, "delete");
  press("ok");
  assert.deepEqual(view().question, { text: "Delete it?", danger: true });
  assert.equal(press("start"), false, "the editor is left");
  assert.equal(last().items.length, 0);
});

test("a round rest of 0 reads as none", () => {
  const { view } = editing(CUSTOM, { rounds: 2, roundRest: 0, items: [["squat", 1, 10, 0, 30]] });
  const row = view().rows.find((each) => each.kind === "roundrest");
  assert.equal(row?.words, "none");
});

test("a value at its limit and an exercise moved past an end go no further, and say so", () => {
  const { press, turn, view, limits } = editing(STRENGTH);
  press("ok"); // options, on Sets
  press("ok"); // the number of sets: 3
  turn(-1, 5);
  assert.equal(view().value.text, "1");
  assert.ok(limits.length >= 1, "the turn below 1 set shows");
  assert.ok(limits.every((delta) => delta < 0), "towards the lower end");
  press("back");
  press("back"); // the list, on Push-ups
  limits.length = 0;
  press("start"); // pick it up
  assert.equal(view().stage, "move");
  turn(-1); // already first
  assert.deepEqual(limits, [-1]);
  assert.equal(view().cursor, 0);
});

test("a held button counts as a press in the editor, and Start where it does nothing shows it", () => {
  const { hold, press, turn, view, limits } = editing(STRENGTH);
  hold("ok");
  assert.equal(view().stage, "options", "a held OK opens the options");
  hold("back");
  assert.equal(view().stage, "list", "a held Back goes back");
  turn(-1); // round to the last row, not an exercise
  press("start");
  assert.deepEqual(limits, [1]);
  assert.equal(view().stage, "list");
});

test("Back's destination is known on every screen, for the help line to name", () => {
  const { press, turn, view } = editing(STRENGTH);
  assert.equal(view().backTo, "menu");
  press("ok"); // options
  assert.equal(view().backTo, "list");
  turn(1, 4); // round to Change
  assert.equal(view().option.label, "Change");
  press("ok"); // its group
  assert.equal(view().backTo, "options");
  press("ok"); // the exercises
  assert.equal(view().backTo, "group");
});

test("a workout of one's own has a Name workout row: its page says how, and takes Back only", () => {
  const plan: Plan = { rounds: 1, roundRest: 0, items: [["squat", 1, 10, 0, 20]] };
  const { press, turn, view, limits, saved } = editing(CUSTOM + 1, plan);
  const at = view().rows.findIndex((row) => row.kind === "name");
  assert.ok(at >= 0, "the row is there");
  assert.equal(view().rows[at + 1]?.kind, "delete", "just above Delete workout");
  turn(1, at);
  press("ok");
  assert.equal(view().stage, "naming");
  assert.equal(view().place, 2, "the second workout of the person's own");
  assert.equal(view().backTo, "list");
  press("ok");
  turn(1);
  press("start");
  assert.deepEqual(limits, [1, 1, 1], "nothing to choose: each one shows it");
  assert.equal(press("back"), true);
  assert.equal(view().stage, "list");
  assert.equal(saved.length, 0);
  // A designed workout is named by its design: no such row.
  assert.ok(!editing(STRENGTH).view().rows.some((row) => row.kind === "name"));
});
