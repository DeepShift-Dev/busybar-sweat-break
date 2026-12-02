// What the app remembers between launches: the workouts as edited, each one's streak of days, the workout under way
// (to pick it up again), and whether the hint was shown.
import { DESIGNS, restorePlan, samePlan, type Plan } from "./library.ts";
import type { SavedRun } from "./run.ts";

/** One day in ms: a day is saved as the number of days since 1970, in local time. */
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Streak {
  /** The last day the workout was finished, as days since 1970 in local time. */
  d: number;
  /** How many days in a row it was finished, that day included. */
  n: number;
}

const PLANS = "plans";
const STREAKS = "streaks";
const HINT = "hint";
const RUN = "run";

function today(): number {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);
}

/** Whether a saved streak has the shape this app writes. */
function valid(streak: Streak | undefined): streak is Streak {
  return streak !== undefined && Number.isFinite(streak.d) && Number.isFinite(streak.n);
}

/** A streak as it stands on `day`: kept through the day after its last, gone after a missed day. */
export function streakOn(streak: Streak | undefined, day: number): number {
  return valid(streak) && day - streak.d <= 1 ? streak.n : 0;
}

/** The streak after a workout finished on `day`: one day more after yesterday, the same again today, else a new one. */
export function streakAfter(streak: Streak | undefined, day: number): Streak {
  if (valid(streak) && streak.d === day) return streak;
  return { d: day, n: valid(streak) && streak.d === day - 1 ? streak.n + 1 : 1 };
}

function loadStreaks(): Record<string, Streak> {
  try {
    const text = localStorage.getItem(STREAKS);
    const saved: unknown = text === null ? null : JSON.parse(text);
    return saved !== null && typeof saved === "object" ? (saved as Record<string, Streak>) : {};
  } catch {
    return {};
  }
}

/** The workout's streak as it stands today: 0 once a day was missed. */
export function streakOf(slot: number): number {
  return streakOn(loadStreaks()[String(slot)], today());
}

/** Counts a finished workout: one more day when yesterday was the last, the same when today already counted. */
export function finished(slot: number): number {
  const streaks = loadStreaks();
  const streak = streakAfter(streaks[String(slot)], today());
  streaks[String(slot)] = streak;
  localStorage.setItem(STREAKS, JSON.stringify(streaks));
  return streak.n;
}

/** Drops a workout's streak: its slot is empty again. */
export function forgetStreak(slot: number): void {
  const streaks = loadStreaks();
  if (streaks[String(slot)] === undefined) return;
  delete streaks[String(slot)];
  localStorage.setItem(STREAKS, JSON.stringify(streaks));
}

export function hintSeen(): boolean {
  try {
    return localStorage.getItem(HINT) !== null;
  } catch {
    return true;
  }
}

export function markHintSeen(): void {
  localStorage.setItem(HINT, "1");
}

/** Every workout's plan: the edited one where there is one, else the designed one. */
export function loadPlans(): Plan[] {
  let saved: Record<string, unknown> = {};
  try {
    const text = localStorage.getItem(PLANS);
    const parsed: unknown = text === null ? null : JSON.parse(text);
    if (parsed !== null && typeof parsed === "object") saved = parsed as Record<string, unknown>;
  } catch {
    saved = {};
  }
  return DESIGNS.map((design, slot) => restorePlan(design, saved[String(slot)]));
}

/** Saves the plans that differ from their design; a workout put back to its design takes no room. */
export function savePlans(plans: readonly Plan[]): void {
  const edited: Record<string, Plan> = {};
  plans.forEach((plan, slot) => {
    if (!samePlan(plan, DESIGNS[slot].plan)) edited[String(slot)] = plan;
  });
  localStorage.setItem(PLANS, JSON.stringify(edited));
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function isPlace(value: unknown): boolean {
  const place = value as Record<string, unknown> | null;
  return place !== null && typeof place === "object" && isNumber(place.round) && isNumber(place.item) && isNumber(place.set);
}

/** The workout left under way; null when there is none or it does not read right. */
export function loadRun(): SavedRun | null {
  try {
    const text = localStorage.getItem(RUN);
    const saved = (text === null ? null : JSON.parse(text)) as Record<string, unknown> | null;
    if (saved === null || typeof saved !== "object") return null;
    const done = saved.done as Record<string, unknown> | null;
    const fine =
      isNumber(saved.slot) &&
      isPlace(saved.at) &&
      isNumber(saved.reps) &&
      isNumber(saved.took) &&
      isNumber(saved.savedAt) &&
      typeof saved.sig === "string" &&
      done !== null &&
      typeof done === "object" &&
      Object.keys(done).every((key) => isNumber(done[key]));
    return fine ? (saved as unknown as SavedRun) : null;
  } catch {
    return null;
  }
}

/** Keeps the workout under way, or forgets it (null): it was finished, cancelled or ended. */
export function saveRun(run: SavedRun | null): void {
  if (run === null) {
    if (localStorage.getItem(RUN) !== null) localStorage.removeItem(RUN);
  } else {
    localStorage.setItem(RUN, JSON.stringify(run));
  }
}
