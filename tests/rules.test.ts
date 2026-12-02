// The rules of a workout, checked on Node alone (no BUSY Bar): npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { START, after, before, restAfter, secondsFrom, type Place } from "../src/course.ts";
import { DESIGNS, LIMITS, cleanPlan, restorePlan, samePlan, type Plan } from "../src/library.ts";
import { streakAfter, streakOn } from "../src/store.ts";
import { workoutOf, type Workout } from "../src/workouts.ts";

const designed = (name: string): Workout => {
  const slot = DESIGNS.findIndex((design) => design.name === name);
  return workoutOf(slot, DESIGNS[slot].plan);
};

/** A workout of the person's own, in the first free slot, from a plan. */
const own = (plan: Plan): Workout => workoutOf(DESIGNS.findIndex((design) => design.custom), plan);

/** Every place of a workout, first to last. */
function places(workout: Workout): Place[] {
  const out: Place[] = [];
  for (let at: Place | null = START; at !== null; at = after(workout, at)) out.push(at);
  return out;
}

test("the timed workouts last exactly what their names say", () => {
  assert.equal(designed("5 Minute").about, 5 * 60);
  assert.equal(designed("10 Minute").about, 10 * 60);
  assert.equal(designed("20 Minute").about, 20 * 60);
});

test("every set of every round comes once, in order", () => {
  const workout = designed("Strength");
  const sets = workout.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  assert.equal(places(workout).length, sets * workout.rounds);
  assert.equal(places(designed("20 Minute")).length, 6 * 3);
});

test("before undoes after, all the way back to the start", () => {
  for (const name of ["10 Minute", "Strength"]) {
    const workout = designed(name);
    const all = places(workout);
    for (let i = 1; i < all.length; i += 1) assert.deepEqual(before(workout, all[i]), all[i - 1]);
    assert.equal(before(workout, START), null);
  }
});

test("the rest after a set: the exercise's own, the round's between rounds, none after the last", () => {
  const workout = designed("10 Minute");
  const all = places(workout);
  assert.equal(restAfter(workout, all[0]), 20);
  assert.equal(restAfter(workout, all[4]), 40, "the last set of round one is followed by the round's rest");
  assert.equal(restAfter(workout, all[all.length - 1]), 0);
});

test("a round rest of 0 means no rest between rounds", () => {
  const workout = own({ rounds: 2, roundRest: 0, items: [["squat", 1, 10, 0, 60]] });
  assert.equal(restAfter(workout, START), 0);
  assert.equal(workout.about, 2 * 10 * 3, "two sets of 10 reps at three seconds a rep, nothing between");
});

test("the time left counts down to the last set", () => {
  const workout = designed("5 Minute");
  const all = places(workout);
  assert.equal(secondsFrom(workout, START), workout.about);
  assert.equal(secondsFrom(workout, all[all.length - 1]), 40);
});

test("saved plans are put right: unknown exercises left out, numbers kept within limits", () => {
  const plan = cleanPlan({ rounds: 99, roundRest: -5, items: [["nope", 1, 1, 0, 0], ["squat", 0, 1000, 0, 7.6]] });
  assert.ok(plan);
  assert.equal(plan.rounds, LIMITS.rounds.max);
  assert.equal(plan.roundRest, LIMITS.rest.min);
  assert.deepEqual(plan.items, [["squat", LIMITS.sets.min, LIMITS.reps.max, 0, 8]]);
  assert.equal(cleanPlan("not a plan"), null);
});

test("a designed workout never comes back empty; a free slot of the person's own may", () => {
  const strength = DESIGNS.find((design) => design.name === "Strength");
  const custom = DESIGNS.find((design) => design.custom);
  assert.ok(strength && custom);
  assert.ok(samePlan(restorePlan(strength, { rounds: 1, roundRest: 60, items: [] }), strength.plan));
  assert.ok(samePlan(restorePlan(strength, null), strength.plan));
  assert.equal(restorePlan(custom, { rounds: 1, roundRest: 60, items: [] }).items.length, 0);
});

test("a streak grows a day at a time, holds through today, and ends after a missed day", () => {
  const first = streakAfter(undefined, 100);
  assert.deepEqual(first, { d: 100, n: 1 });
  assert.deepEqual(streakAfter(first, 100), first, "twice in a day counts once");
  const second = streakAfter(first, 101);
  assert.deepEqual(second, { d: 101, n: 2 });
  assert.equal(streakOn(second, 102), 2, "still alive the day after");
  assert.equal(streakOn(second, 103), 0, "gone after a missed day");
  assert.deepEqual(streakAfter(second, 104), { d: 104, n: 1 });
});
