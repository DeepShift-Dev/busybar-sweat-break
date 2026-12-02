// The rules of going through a workout: which set comes after or before another, the rest between two sets, and
// how long what is left takes. Pure functions of the workout, so they are tested outside the bar (tests/).
import type { Exercise, Workout } from "./workouts.ts";

/** A place in a workout: which round, which exercise, which of its sets. All from 0. */
export interface Place {
  readonly round: number;
  readonly item: number;
  readonly set: number;
}

export const START: Place = { round: 0, item: 0, set: 0 };

/** A counted set is taken at this many seconds a rep when a workout's length is worked out. */
const SECONDS_A_REP = 3;

/** The set after this one: the exercise's next set, the next exercise, the next round; null after the last. */
export function after(workout: Workout, place: Place): Place | null {
  if (place.set + 1 < workout.exercises[place.item].sets) return { ...place, set: place.set + 1 };
  if (place.item + 1 < workout.exercises.length) return { round: place.round, item: place.item + 1, set: 0 };
  if (place.round + 1 < workout.rounds) return { round: place.round + 1, item: 0, set: 0 };
  return null;
}

/** The set before this one; null before the first. */
export function before(workout: Workout, place: Place): Place | null {
  const lastSet = (item: number): number => workout.exercises[item].sets - 1;
  if (place.set > 0) return { ...place, set: place.set - 1 };
  if (place.item > 0) return { round: place.round, item: place.item - 1, set: lastSet(place.item - 1) };
  if (place.round > 0) {
    const item = workout.exercises.length - 1;
    return { round: place.round - 1, item, set: lastSet(item) };
  }
  return null;
}

/**
 * The rest after a set, in seconds: the round's rest after the last set of a round that is not the last (none when
 * it is 0), else the exercise's own; none after the last set of the workout.
 */
export function restAfter(workout: Workout, place: Place): number {
  const next = after(workout, place);
  if (next === null) return 0;
  return next.round !== place.round ? workout.roundRest : workout.exercises[place.item].rest;
}

/** How long one set of an exercise takes, in seconds. */
function setSeconds(exercise: Exercise): number {
  return exercise.timed ? exercise.amount : exercise.amount * SECONDS_A_REP;
}

/** How long the workout takes from the start of the set at `place` to its end: every set and every rest between. */
export function secondsFrom(workout: Workout, place: Place): number {
  if (workout.exercises.length === 0) return 0;
  let total = 0;
  for (let at: Place | null = place; at !== null; at = after(workout, at)) {
    total += setSeconds(workout.exercises[at.item]) + restAfter(workout, at);
  }
  return total;
}

/** Which set of the whole workout `place` is, counted from 1 over every round: "Resume set 7". */
export function setNumber(workout: Workout, place: Place): number {
  let count = 1;
  for (let at: Place | null = START; at !== null && !samePlace(at, place); at = after(workout, at)) count += 1;
  return count;
}

/** Whether `place` is a set of the workout. */
export function fits(workout: Workout, place: Place): boolean {
  const exercise = workout.exercises[place.item];
  return (
    exercise !== undefined &&
    Number.isInteger(place.round) && place.round >= 0 && place.round < workout.rounds &&
    Number.isInteger(place.set) && place.set >= 0 && place.set < exercise.sets
  );
}

export function samePlace(a: Place, b: Place): boolean {
  return a.round === b.round && a.item === b.item && a.set === b.set;
}
