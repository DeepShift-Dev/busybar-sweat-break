// A workout under way: the front display shows the set in hand and its clock or reps, the back display the whole
// workout as a list, how far along it is and about how long is left.
import type { Place } from "./course.ts";
import {
  AMBER,
  BACK_LEFT,
  BLUE,
  BOTTOM_Y,
  DIM,
  FAINT,
  GREEN,
  HINT_RIGHT,
  ROWS,
  ROW_H,
  ROW_Y,
  SIDE_ROOM,
  SOFT,
  TEXT_X,
  WHITE,
  backHead,
  backRow,
  backText,
  firstRow,
  icon,
  marks,
  note,
  plural,
  startHint,
  title,
  top,
  type Help,
} from "./elements.ts";
import { buttonLine } from "./buttons.ts";
import { HELP } from "./help.ts";
import type { Element } from "./screen.ts";
import { amountText, clock, type Exercise, type Workout } from "./workouts.ts";

/** "done" in the small font, in pixels (tests/hints.test.ts checks it against the font). */
export const DONE_WIDTH = 15;

/** What is going on: the offer to go on with a workout left under way, the count-in, a set, a rest, or the end. */
export type Phase = "resume" | "ready" | "work" | "rest" | "end";

/** A workout being done, as the views need it. */
export interface SessionView {
  readonly workout: Workout;
  /** The set being done, or the one coming up during the count-in and a rest. */
  readonly at: Place;
  readonly phase: Phase;
  /**
   * When the phase's clock runs out, as the BUSY Bar's own clock tells time, in ms since 1970; 0 when the phase
   * waits for Start.
   */
  readonly due: number;
  /** Seconds left on the clock while paused (0 where there is no clock); null while running. */
  readonly pausedLeft: number | null;
  /** Goes up whenever the clock is set anew. */
  readonly clock: number;
  /** The reps asked of the set being done. */
  readonly reps: number;
  /** A counted set that has just begun: it names its button for a moment. */
  readonly hint: boolean;
  /** Whether Back here cancels the workout (the count-in and the first set) rather than going to the set before. */
  readonly first: boolean;
  /** Which set of the whole workout is in hand, from 1; 0 where no screen needs it (only the resume card does). */
  readonly number: number;
  /** About how many seconds of the workout are left, from the set in view on. */
  readonly left: number;
  /** How much of the workout is behind, from 0 to 1. */
  readonly share: number;
}

/** How far along: the sets of an exercise that has several, else the exercises of the round. */
function progress(session: SessionView, color: string): Element[] {
  const exercise = session.workout.exercises[session.at.item];
  return exercise.sets > 1
    ? marks(exercise.sets, session.at.set, color, GREEN)
    : marks(session.workout.exercises.length, session.at.item, color, GREEN);
}

/**
 * A clock the BUSY Bar counts down by itself. A clock set anew goes under the other of two ids: the BUSY Bar
 * repaints a running one only on its own tick, but draws a new element at once.
 */
function timer(session: SessionView, color: string): Element {
  return {
    id: `time${session.clock % 2}`,
    type: "countdown",
    // The app sets its clocks to run out on a whole second of the BUSY Bar's clock (run.ts).
    timestamp: String(Math.round(session.due / 1000)),
    direction: "time_left",
    show_hours: "when_non_zero",
    color,
    x: TEXT_X,
    y: BOTTOM_Y,
    align: "bottom_left",
  };
}

/** The progress line's room: along the top row, over the words, from x 15 to the last column but one. */
export const LINE_X = TEXT_X;
export const LINE_W = 56;
/** How far the top line moves down under the progress line, leaving row 1 clear. */
export const LINE_GAP = 1;

/**
 * How far along the whole workout is: a 1 px line on the top row (the words leave it free), green as far as the
 * workout is done, faint for the rest. The squares count the sets of the exercise in hand; this, every set of all.
 */
export function overall(share: number): Element[] {
  const done = Math.round(Math.min(1, Math.max(0, share)) * LINE_W);
  const bar = (id: string, x: number, width: number, color: string): Element => ({
    id,
    type: "rectangle",
    x,
    y: 0,
    width,
    height: 1,
    fill: "solid",
    fill_colors: [color],
    border_width: 0,
    align: "top_left",
  });
  const out: Element[] = [];
  if (done > 0) out.push(bar("line_done", LINE_X, done, GREEN));
  if (done < LINE_W) out.push(bar("line_left", LINE_X + done, LINE_W - done, FAINT));
  return out;
}

/** The workout under way on the front display, with the progress line on every screen but the resume card. */
export function sessionFront(session: SessionView): Element[] {
  const frame = setFront(session);
  if (session.phase === "resume") return frame;
  // The top line moves down a pixel, so a clear row parts its letters from the progress line on row 0.
  const lowered = frame.map((element) =>
    element.display !== "back" && element.id === "name" ? { ...element, y: (element.y ?? 0) + LINE_GAP } : element,
  );
  return [...lowered, ...overall(session.share)];
}

function setFront(session: SessionView): Element[] {
  const { workout, at, phase } = session;
  const exercise = workout.exercises[at.item];
  // A workout left under way, offered again as the app opens or when it is picked.
  if (phase === "resume") return [icon(workout.icon), title(workout.name, WHITE), note(`Resume set ${session.number}`, GREEN)];
  if (session.pausedLeft !== null) {
    // Both lines are the pause's, and say how to go on or stop: the squares come back with the clock.
    return [
      icon(exercise.icon),
      top(session.due > 0 ? `Paused ${clock(session.pausedLeft)}` : "Paused", AMBER),
      ...buttonLine("note", "Back for later", SOFT, TEXT_X, BOTTOM_Y, "bottom_left"),
    ];
  }
  // The title is always white; the phase's color is on the clock alone (green work, blue rest, amber count-in).
  switch (phase) {
    case "ready":
      return [icon(exercise.icon), top("Get ready", WHITE), timer(session, AMBER), ...progress(session, FAINT)];
    case "rest": {
      // The rest shows what comes after it, so the next set can be set up before the beep.
      const round = at.item === 0 && at.set === 0 && workout.rounds > 1;
      const next = round
        ? `Round ${at.round + 1} of ${workout.rounds}`
        : at.set > 0
          ? `Rest: set ${at.set + 1} of ${exercise.sets}`
          : `Next: ${exercise.name}`;
      return [icon(exercise.icon), top(next, WHITE), timer(session, BLUE), ...progress(session, FAINT)];
    }
    default: {
      const frame: Element[] = [icon(exercise.icon), top(exercise.name, WHITE)];
      if (exercise.timed) frame.push(timer(session, GREEN));
      else frame.push(note(plural(session.reps, "rep"), GREEN, SIDE_ROOM));
      // A counted set waits for Start: as it begins, the squares make way for a moment to say so.
      if (session.hint) return [...frame, ...startHint("hint", "done", DONE_WIDTH, HINT_RIGHT, BOTTOM_Y)];
      return [...frame, ...progress(session, WHITE)];
    }
  }
}

/** About how long is left, in words. */
function timeLeft(seconds: number): string {
  return seconds < 60 ? "Under a minute left" : `About ${Math.ceil(seconds / 60)} min left`;
}

/** What an exercise asks for in a row, in words: "3 sets of 10", "8 sets of 0:20", or "10 reps" for a single set. */
function dose(exercise: Exercise): string {
  const amount = exercise.timed ? clock(exercise.amount) : String(exercise.amount);
  return exercise.sets > 1 ? `${exercise.sets} sets of ${amount}` : amountText(exercise.amount, exercise.timed);
}

/** What each control does now, in the help lines: Back cancels on the first set, and leaves while paused. */
export function sessionHelp(session: SessionView): Help {
  const counted = session.due === 0;
  if (session.phase === "resume") return HELP.resume;
  if (session.pausedLeft !== null) return counted ? HELP.pausedCounted : HELP.paused;
  if (session.phase === "ready") return HELP.ready;
  if (session.phase === "rest") return HELP.rest;
  if (counted) return session.first ? HELP.countedFirst : HELP.counted;
  return session.first ? HELP.timedFirst : HELP.timed;
}

/** The workout under way on the back display: its exercises, the one in hand lit. */
export function sessionBack(session: SessionView): Element[] {
  const { workout, at } = session;
  const exercise = workout.exercises[at.item];
  const side =
    workout.rounds > 1 ? `round ${at.round + 1} of ${workout.rounds}` : exercise.sets > 1 ? `set ${at.set + 1} of ${exercise.sets}` : "";
  const frame = backHead(workout.name, side, sessionHelp(session), session.share);
  // Four rows of exercises, and under them about how long the workout has left.
  const rows = ROWS - 1;
  const first = firstRow(at.item, workout.exercises.length, rows);
  for (let row = 0; row < rows; row += 1) {
    const index = first + row;
    const each = workout.exercises[index];
    if (each === undefined) frame.push(...backRow(row, "", "", "", false));
    else frame.push(...backRow(row, index < at.item ? "x" : index === at.item ? ">" : "", each.name, dose(each), index === at.item));
  }
  frame.push(backText("b_left", timeLeft(session.left), "small", DIM, BACK_LEFT, ROW_Y + rows * ROW_H));
  return frame;
}
