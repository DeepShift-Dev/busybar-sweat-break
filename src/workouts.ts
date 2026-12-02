// A workout ready to run: the design's name and icon, and the exercises of its plan.
import { secondsFrom, START } from "./course.ts";
import { DESIGNS, moveOf, type Plan } from "./library.ts";

export interface Exercise {
  readonly name: string;
  readonly icon: string;
  readonly sets: number;
  /** Seconds when timed, a count of reps when not. */
  readonly amount: number;
  readonly timed: boolean;
  /** The rest after each set, in seconds. */
  readonly rest: number;
}

export interface Workout {
  /** Which of the app's workouts this is, from 0. */
  readonly slot: number;
  readonly name: string;
  readonly icon: string;
  readonly rounds: number;
  /** The rest between rounds, in seconds; 0 for none. */
  readonly roundRest: number;
  readonly exercises: readonly Exercise[];
  /** About how long it takes, in seconds, from the first set to the last (course.ts). */
  readonly about: number;
}

/** The workout of a slot, from its plan; `name` is the person's own name for it, where it has one. */
export function workoutOf(slot: number, plan: Plan, name?: string): Workout {
  const design = DESIGNS[slot];
  const exercises: Exercise[] = [];
  for (const [id, sets, amount, timed, rest] of plan.items) {
    const move = moveOf(id);
    if (move !== undefined) exercises.push({ name: move.name, icon: move.icon, sets, amount, timed: timed === 1, rest });
  }
  const workout = {
    slot,
    name: name ?? design.name,
    // A workout of the person's own takes its first exercise's icon.
    icon: design.custom && exercises.length > 0 ? exercises[0].icon : design.icon,
    rounds: plan.rounds,
    roundRest: plan.roundRest,
    exercises,
    about: 0,
  };
  return { ...workout, about: secondsFrom(workout, START) };
}

/** Seconds as M:SS, or H:MM:SS from an hour on. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const two = (n: number): string => (n < 10 ? `0${n}` : String(n));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** How much an exercise asks for: "10 reps" or "0:30". */
export function amountText(amount: number, timed: boolean): string {
  return timed ? clock(amount) : `${amount} rep${amount === 1 ? "" : "s"}`;
}
