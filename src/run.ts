// A workout being done: the count-in, sets, rests and rounds, the clock and its beeps, pause, the wheel and Back,
// and the workout left under way, offered again when the app opens or the workout is picked ("Resume set 7").
//
// A timed set runs by itself, so an interval workout needs no hands: it counts down, beeps at 3, 2 and 1 seconds
// left, sounds a tone for what begins, and goes on. A counted set waits for Start. The BUSY Bar keeps the time:
// each clock is a countdown element, and the app wakes only for the beeps, for a clock running out and for a control.
//
// The workout is saved as it goes (the first change at once, then at most every 2 s), since an app closed from
// outside hears nothing first. Back while paused puts it down on purpose: back to the menu, kept. Opened or picked
// again within two hours, it offers to go on from the set in hand, after a count-in. Back on the first set, Back on
// the offer, and the end forget it. Only one workout is kept: another one begun takes its place once it is saved.
import { START, after, before, fits, restAfter, samePlace, secondsFrom, setNumber, type Place } from "./course.ts";
import type { Summary } from "./end-view.ts";
import { AMBER, BLUE, GREEN } from "./elements.ts";
import { LIMITS } from "./library.ts";
import type { Cue, Player } from "./sound.ts";
import { createTimer } from "./timer.ts";
import type { Phase, SessionView } from "./workout-view.ts";
import type { Exercise, Workout } from "./workouts.ts";

/** The count-in before the first set, in seconds. */
const READY = 5;
/** What a turn of the wheel adds to or takes from a clock, in seconds. */
const NUDGE = 5;
/** The wheel takes a clock no lower than this, so it never runs out under the wheel. */
const MIN_LEFT_MS = 1000;
/** The seconds left on a clock at which it beeps. */
const BEEP_AT = [3, 2, 1];
/** A sound takes about this long to start once it is asked for: a beep is asked for that much sooner. */
const SOUND_LEAD_MS = 80;
/** For this long after a timed set begins, Start does nothing: a stray press cannot skip the whole set. */
export const SKIP_GUARD_MS = 1000;
/** How long a counted set names its button ("Start done") before the squares come back. */
export const HINT_MS = 2000;
/** For this long after the end shows, the buttons do nothing: a quick second press on the last set keeps the finish. */
export const END_GUARD_MS = 1000;
/** Left alone this long, the finish goes back to the menu by itself. */
export const END_IDLE_MS = 2 * 60 * 1000;
/** While the workout keeps changing, it is saved at most this often: each save rewrites the flash. */
export const SAVE_EVERY_MS = 2000;
/** A workout left under way is offered again for this long after it was last saved. */
export const RESUME_WITHIN_MS = 2 * 60 * 60 * 1000;

/** A workout left under way, as saved. Times are ms since 1970, `took` in seconds. */
export interface SavedRun {
  slot: number;
  /** The set in hand, or the one coming up after a rest. */
  at: Place;
  reps: number;
  /** How long it had taken so far, pauses left out. */
  took: number;
  done: Record<string, number>;
  /** The workout's exercises as they were: a workout edited since is not offered again. */
  sig: string;
  savedAt: number;
}

/** What a workout is made of, in one line: two workouts with the same are run the same way. */
export function signature(workout: Workout): string {
  const each = workout.exercises.map((e) => `${e.name}:${e.sets}:${e.amount}:${e.timed ? 1 : 0}:${e.rest}`);
  return `${workout.rounds}/${workout.roundRest}|${each.join(",")}`;
}

/** A workout being done. Times are ms since 1970. */
interface Session {
  workout: Workout;
  /** The set being done, or the one coming up during the count-in and a rest. */
  at: Place;
  phase: Phase;
  /** When the phase's clock runs out; 0 when the phase waits for Start. */
  due: number;
  pausedAt: number | null;
  clock: number;
  /** The reps asked of the set being done. */
  reps: number;
  /** When the set being done began, by the app's clock. */
  workSince: number;
  /** A counted set that has just begun names its button. */
  hint: boolean;
  /** When the workout began, moved on by every pause: the time it took is counted from here. */
  started: number;
  /** Seconds it had taken before it was left and picked up again. */
  prior: number;
  /** The reps done in each set (0 for a timed one), by its place: a set done again after Back counts once. */
  done: Record<string, number>;
}

export interface RunEvents {
  /** Something on screen changed; `led` blinks the status lights in that colour. */
  changed(led?: string): void;
  /** The workout reached its end: count it, and say the streak it makes. */
  finished(workout: Workout): number;
  /** The workout was left before its end, or the finish was left alone: back to the menu. */
  left(): void;
  /** A turn of the wheel that goes no further, or a press that does nothing now (`delta` says which way). */
  refused(delta: number): void;
  /** Keeps the workout under way, or forgets it (null). */
  save(run: SavedRun | null): void;
}

export interface Run {
  /** Starts a workout from its count-in; false for one with no exercise. */
  begin(workout: Workout): boolean;
  /** Offers to go on with a workout left under way, if it is recent and the workout is unchanged. Says whether it did. */
  offer(saved: SavedRun, workout: Workout): boolean;
  /** Whether the finish takes a press now: not in its first second. */
  endReady(): boolean;
  /** The workouts were renamed (the settings changed): the one in hand takes its new name. */
  renamed(workout: Workout): void;
  /** Start: on to what comes next, whatever the clock still shows; paused, go on. */
  next(): void;
  /** OK: pause, or go on. */
  pause(): void;
  /** The wheel: 5 seconds more or less on the clock, running or paused, or a rep more or less on a counted set. */
  nudge(delta: number): void;
  /** Back: the set before; from a rest, the set just done; from the first set, leave and forget it; paused, leave and keep it. */
  back(): void;
  /** Stops the clock and the sound, and forgets the workout. */
  stop(): void;
  /** Takes the measured gap between the bar's clock and the app's, and puts a running clock right. */
  setSkew(ms: number): void;
  /** The workout as the views need it; null when none is being done. */
  view(): SessionView | null;
  /** What the finished workout comes to; null until it is finished. */
  summary(): Summary | null;
}

export function createRun(player: Player, events: RunEvents): Run {
  const dueTimer = createTimer();
  const hintTimer = createTimer();
  const endTimer = createTimer();
  const saveTimer = createTimer();
  /** When the workout was last saved, so that a quick run of changes is saved at once, then at most every 2 s. */
  let savedAt = 0;
  /** Whether what is saved is this workout's: a count-in cancelled before anything was saved leaves another kept. */
  let mine = false;
  /** When the finish came up. */
  let endedAt = 0;
  const beeps = BEEP_AT.map(() => createTimer());
  let session: Session | null = null;
  let summary: Summary | null = null;
  /** How far the BUSY Bar's clock, which counts the display's clocks, is ahead of the app's, in ms. */
  let skew = 0;
  /** While a clock that ran out is being followed up: the moment it ran out, which the next clock counts from. */
  let ranOutAt: number | null = null;

  /**
   * The moment `at`, moved back to where the BUSY Bar's clock stands at a whole second. The display counts in whole
   * seconds of that clock, so a clock that runs out on one shows each number for its full second, changes its
   * numbers exactly when the beeps sound, and starts on the number it was given.
   */
  const onTheSecond = (at: number): number => Math.floor((at + skew) / 1000) * 1000 - skew;

  const exerciseAt = (s: Session, place: Place): Exercise => s.workout.exercises[place.item];

  /** Saves the workout as it stands now. */
  const persist = (): void => {
    saveTimer.cancel();
    if (session === null) return;
    const s = session;
    // Nothing to pick up yet: a count-in before the first set.
    if (s.phase === "ready" && s.prior === 0 && Object.keys(s.done).length === 0) return;
    savedAt = Date.now();
    mine = true;
    const took = s.phase === "ready" || s.phase === "resume" ? s.prior : s.prior + Math.max(0, ((s.pausedAt ?? savedAt) - s.started) / 1000);
    events.save({ slot: s.workout.slot, at: s.at, reps: s.reps, took: Math.round(took), done: s.done, sig: signature(s.workout), savedAt });
  };

  /** Saves a change at once, or, if the last save was under 2 s ago, once those 2 s are up. */
  const persistSoon = (): void => {
    const wait = savedAt + SAVE_EVERY_MS - Date.now();
    if (wait <= 0) persist();
    else if (!saveTimer.running) saveTimer.start(wait, persist);
  };

  /** Forgets the saved workout: it was finished, cancelled or ended. */
  const forget = (): void => {
    saveTimer.cancel();
    if (mine) events.save(null);
    mine = false;
  };

  const clearTimers = (): void => {
    dueTimer.cancel();
    for (const beep of beeps) beep.cancel();
  };

  /**
   * Sets the timers of the running clock: a beep at each of its last three seconds, and one for its running out.
   * The beeps follow the clock itself, so they come however it got there: set anew, paused and gone on, or changed
   * with the wheel. A clock already under three seconds beeps for the seconds it has left.
   */
  const watchClock = (): void => {
    clearTimers();
    if (session === null || session.due === 0 || session.pausedAt !== null) return;
    const left = session.due - Date.now();
    BEEP_AT.forEach((second, i) => {
      const wait = left - second * 1000 - SOUND_LEAD_MS;
      if (wait > 0) beeps[i].start(wait, () => player.beep());
    });
    dueTimer.start(Math.max(0, left), onDue);
  };

  /** Begins a phase: `seconds` on its clock, or none for one that waits for Start. */
  const enter = (phase: Phase, seconds: number): void => {
    if (session === null) return;
    const now = Date.now();
    session.phase = phase;
    // A clock that follows one that ran out counts from that moment, so timed phases in a row keep their full length.
    session.due = seconds > 0 ? onTheSecond((ranOutAt ?? now) + seconds * 1000) : 0;
    session.pausedAt = null;
    session.clock += 1;
    watchClock();
  };

  /** The tone for what begins now, over whatever was still sounding. */
  const announce = (cue: Cue): void => {
    player.stop();
    player.tone(cue);
  };

  const startWork = (place: Place): void => {
    if (session === null) return;
    announce("go");
    // The time a workout takes is counted from its first set: the count-in before it is not part of it. A workout
    // picked up again counts on from what it had taken (prior, added when it is saved and at the end).
    if (session.phase === "ready") session.started = ranOutAt ?? Date.now();
    const exercise = exerciseAt(session, place);
    session.at = place;
    session.reps = exercise.amount;
    session.workSince = Date.now();
    enter("work", exercise.timed ? exercise.amount : 0);
    session.hint = !exercise.timed;
    hintTimer.cancel();
    if (session.hint) {
      hintTimer.start(HINT_MS, () => {
        if (session === null || !session.hint) return;
        session.hint = false;
        events.changed();
      });
    }
    persistSoon();
    events.changed(GREEN);
  };

  const end = (): void => {
    if (session === null) return;
    announce("done");
    clearTimers();
    forget();
    const streak = events.finished(session.workout);
    const record = session.done;
    const done = Object.keys(record).map((key) => record[key]);
    summary = {
      took: session.prior + Math.max(0, (Date.now() - session.started) / 1000),
      streak,
      sets: done.length,
      reps: done.reduce((sum, reps) => sum + reps, 0),
    };
    session.phase = "end";
    endedAt = Date.now();
    endTimer.start(END_IDLE_MS, () => events.left());
    events.changed(GREEN);
  };

  /** The set in hand is done: into its rest, with the next set in view; or to the end after the last. */
  const finishSet = (): void => {
    if (session === null) return;
    const { round, item, set } = session.at;
    session.done[`${round}.${item}.${set}`] = exerciseAt(session, session.at).timed ? 0 : session.reps;
    const next = after(session.workout, session.at);
    if (next === null) {
      end();
      return;
    }
    const rest = restAfter(session.workout, session.at);
    session.hint = false;
    session.at = next;
    if (rest > 0) {
      announce("rest");
      enter("rest", rest);
      persistSoon();
      events.changed(BLUE);
    } else {
      startWork(next);
    }
  };

  /**
   * A clock ran out: a timed set is done, or a rest or the count-in is over. What follows begins by itself; a
   * counted set then shows its reps and waits for Start once they are done.
   */
  function onDue(): void {
    if (session === null) return;
    ranOutAt = session.due;
    if (session.phase === "work") finishSet();
    else startWork(session.at);
    ranOutAt = null;
  }

  const pause = (): void => {
    if (session === null) return;
    const now = Date.now();
    if (session.pausedAt === null) {
      session.pausedAt = now;
      clearTimers();
      player.stop();
    } else {
      const away = now - session.pausedAt;
      session.started += away;
      if (session.due > 0) session.due = onTheSecond(session.due + away);
      session.pausedAt = null;
      session.clock += 1;
      watchClock();
    }
    persistSoon();
    events.changed();
  };

  /** Taken up again: a count-in, then the set in hand with its full clock. */
  const resume = (): void => {
    if (session === null) return;
    enter("ready", READY);
    events.changed(AMBER);
  };

  return {
    begin(workout) {
      // Storage and the editor keep every designed workout with an exercise; this guards against anything else.
      if (workout.exercises.length === 0) return false;
      summary = null;
      savedAt = 0;
      mine = false;
      session = {
        workout,
        at: START,
        phase: "ready",
        due: 0,
        pausedAt: null,
        clock: 0,
        reps: workout.exercises[0].amount,
        workSince: 0,
        hint: false,
        started: Date.now(),
        prior: 0,
        done: {},
      };
      enter("ready", READY);
      events.changed(AMBER);
      return true;
    },

    offer(saved, workout) {
      const now = Date.now();
      const recent = saved.savedAt <= now && now - saved.savedAt < RESUME_WITHIN_MS;
      if (!recent || saved.slot !== workout.slot || saved.sig !== signature(workout) || !fits(workout, saved.at)) return false;
      summary = null;
      session = {
        workout,
        at: saved.at,
        phase: "resume",
        due: 0,
        pausedAt: null,
        clock: 0,
        reps: saved.reps,
        workSince: 0,
        hint: false,
        started: now,
        prior: Math.max(0, saved.took),
        done: { ...saved.done },
      };
      // What was saved stays as it is until it is taken up; the first change then is saved at once.
      savedAt = 0;
      mine = true;
      return true;
    },

    endReady() {
      return session?.phase === "end" && Date.now() - endedAt >= END_GUARD_MS;
    },

    renamed(workout) {
      if (session === null || session.workout.slot !== workout.slot) return;
      session.workout = { ...session.workout, name: workout.name };
    },

    next() {
      if (session === null) return;
      if (session.phase === "resume") resume();
      else if (session.pausedAt !== null) pause();
      else if (session.phase === "work") {
        // A timed set just begun ignores Start, and blinks the lights to say so.
        const timed = exerciseAt(session, session.at).timed;
        if (timed && Date.now() - session.workSince < SKIP_GUARD_MS) events.refused(1);
        else finishSet();
      } else startWork(session.at);
    },

    pause() {
      if (session?.phase === "resume") resume();
      else pause();
    },

    nudge(delta) {
      if (session === null) return;
      // A turn that cannot be taken (a clock at its last second, reps at their limit) blinks the lights instead.
      if (session.due === 0) {
        if (session.phase !== "work") return;
        const reps = Math.max(LIMITS.reps.min, Math.min(LIMITS.reps.max, session.reps + delta));
        if (reps === session.reps) {
          events.refused(delta);
          return;
        }
        session.reps = reps;
        persistSoon();
        events.changed();
        return;
      }
      const due = session.due + delta * NUDGE * 1000;
      if (due - (session.pausedAt ?? Date.now()) < MIN_LEFT_MS) {
        events.refused(delta);
        return;
      }
      session.due = due;
      session.clock += 1;
      watchClock();
      persistSoon();
      events.changed();
    },

    back() {
      if (session === null) return;
      if (session.pausedAt !== null) {
        // Put down on purpose: kept as it stands, to go on with when it is picked again.
        persist();
        events.left();
        return;
      }
      // During a rest the set in view is the one coming up: the one before it was just done.
      const place = session.phase === "ready" || session.phase === "resume" ? null : before(session.workout, session.at);
      if (place === null) {
        forget();
        events.left();
      } else startWork(place);
    },

    stop() {
      // A change still waiting to be saved is saved now.
      if (saveTimer.running) persist();
      clearTimers();
      hintTimer.cancel();
      endTimer.cancel();
      player.stop();
      session = null;
    },

    setSkew(ms) {
      skew = ms;
      if (session === null || session.phase === "end" || session.phase === "resume") return;
      if (session.due > 0 && session.pausedAt === null) {
        session.due = onTheSecond(session.due);
        session.clock += 1;
        watchClock();
      }
      events.changed();
    },

    view() {
      const s = session;
      if (s === null) return null;
      const left = secondsFrom(s.workout, s.at);
      return {
        workout: s.workout,
        at: s.at,
        phase: s.phase,
        due: s.due > 0 ? s.due + skew : 0,
        pausedLeft: s.pausedAt === null ? null : s.due > 0 ? (s.due - s.pausedAt) / 1000 : 0,
        clock: s.clock,
        reps: s.reps,
        hint: s.hint,
        // Back here forgets the workout: the count-in, and the first set.
        first: s.phase === "ready" || s.phase === "resume" || (s.phase === "work" && samePlace(s.at, START)),
        number: s.phase === "resume" ? setNumber(s.workout, s.at) : 0,
        left,
        share: s.workout.about > 0 ? 1 - left / s.workout.about : 0,
      };
    },

    summary() {
      return session?.phase === "end" ? summary : null;
    },
  };
}
