// The designed exercises and workouts. A workout is built only from these exercises, so every one has its own
// animated figure (the .anim files under src/animations, drawn by tools/make_art.py).

/** An exercise. Its id is what is saved, so it must never change. */
export interface Move {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  /** How it comes when it is added: for a time or for a count, how much, how many sets, how long a rest after. */
  readonly timed: boolean;
  readonly amount: number;
  readonly sets: number;
  readonly rest: number;
}

/** A group of exercises: the editor offers the groups first, then the exercises of the one chosen. */
export interface Group {
  readonly name: string;
  readonly icon: string;
  readonly moves: readonly Move[];
}

const reps = (id: string, name: string, icon: string, amount: number, sets: number, rest: number): Move => ({
  id,
  name,
  icon,
  timed: false,
  amount,
  sets,
  rest,
});

const time = (id: string, name: string, icon: string, amount: number, sets: number, rest: number): Move => ({
  id,
  name,
  icon,
  timed: true,
  amount,
  sets,
  rest,
});

// Three exercises to a group, all done on a floor with no equipment. Only exercises whose figure shows how the
// exercise is done are here: one that cannot be told from its picture is left out, and none borrows another's.
export const GROUPS: readonly Group[] = [
  {
    name: "Upper body",
    icon: "pushup",
    moves: [
      reps("pushup", "Push-ups", "pushup", 10, 3, 60),
      reps("pike", "Pike push-ups", "pike", 8, 3, 60),
      reps("backraise", "Back raise", "backraise", 12, 3, 30),
    ],
  },
  {
    name: "Legs",
    icon: "squat",
    moves: [
      reps("squat", "Squats", "squat", 15, 3, 45),
      reps("lunge", "Lunges", "lunge", 10, 3, 45),
      reps("bridge", "Glute bridge", "bridge", 15, 3, 30),
    ],
  },
  {
    name: "Core",
    icon: "plank",
    moves: [
      time("plank", "Plank", "plank", 30, 3, 30),
      reps("situp", "Sit-ups", "situp", 15, 3, 30),
      reps("legraise", "Leg raises", "legraise", 10, 3, 30),
    ],
  },
  {
    name: "Cardio",
    icon: "jack",
    moves: [
      time("jack", "Jumping jacks", "jack", 30, 1, 15),
      time("burpee", "Burpees", "burpee", 30, 1, 15),
      time("knees", "High knees", "run", 30, 1, 15),
    ],
  },
  {
    name: "Cool down",
    icon: "toetouch",
    moves: [
      time("toetouch", "Toe touch", "toetouch", 30, 1, 5),
      time("cobra", "Cobra stretch", "cobra", 30, 1, 5),
      time("breaths", "Deep breaths", "breaths", 30, 1, 5),
    ],
  },
];

/** Every exercise, group after group. */
const MOVES: readonly Move[] = GROUPS.reduce<Move[]>((all, group) => all.concat(group.moves), []);

export function moveOf(id: string): Move | undefined {
  return MOVES.find((move) => move.id === id);
}

/** An exercise in a workout: which one, how many sets, how much (seconds or a count), which of the two, and the rest after each set in seconds. */
export type Item = readonly [id: string, sets: number, amount: number, timed: 0 | 1, rest: number];

/** An item the editor may change in place. */
export type EditableItem = [id: string, sets: number, amount: number, timed: 0 | 1, rest: number];

export function copyItems(items: readonly Item[]): EditableItem[] {
  return items.map((item): EditableItem => [item[0], item[1], item[2], item[3], item[4]]);
}

/** A workout as it is saved and edited: its exercises in order, done `rounds` times, with a rest between rounds. */
export interface Plan {
  readonly rounds: number;
  readonly roundRest: number;
  readonly items: readonly Item[];
}

/** A workout as designed: its name and icon, and the plan editing starts from. */
export interface Design {
  readonly name: string;
  readonly icon: string;
  readonly plan: Plan;
  /** True for the person's own workouts: empty until built, shown only once they have an exercise. */
  readonly custom: boolean;
  /**
   * True for a workout named for how long it lasts: its exercises can be swapped and moved, which keeps its
   * length, and nothing else. To change more, the editor copies it to one of the person's own workouts.
   */
  readonly fixed: boolean;
}

/** How many workouts of their own a person can add. One setting names them all, separated by commas. */
const CUSTOM_WORKOUTS = 6;

export const LIMITS = {
  items: 12,
  sets: { min: 1, max: 20, step: 1 },
  reps: { min: 1, max: 100, step: 1 },
  seconds: { min: 5, max: 600, step: 5 },
  rest: { min: 0, max: 300, step: 5 },
  rounds: { min: 1, max: 20, step: 1 },
} as const;

const EMPTY: Plan = { rounds: 1, roundRest: 60, items: [] };

/** A timed exercise in a designed workout: one set of `seconds`, with `rest` after it. */
const timed = (id: string, seconds: number, rest: number): Item => [id, 1, seconds, 1, rest];

// The three timed workouts last what their names say, to the second, counted from the first set to the last:
// the work, the rests between sets, and the rests between rounds (the count-in before the first set is extra).
const DESIGNED: readonly Design[] = [
  {
    // 5 x 0:40 of work and 4 x 0:25 of rest: 5:00.
    name: "5 Minute",
    icon: "jack",
    custom: false,
    fixed: true,
    plan: {
      rounds: 1,
      roundRest: 60,
      items: [timed("jack", 40, 25), timed("squat", 40, 25), timed("pushup", 40, 25), timed("knees", 40, 25), timed("plank", 40, 25)],
    },
  },
  {
    // Twice round 5 x 0:40 of work with 0:20 between, and 0:40 between the rounds: 2 x 4:40 + 0:40 = 10:00.
    name: "10 Minute",
    icon: "squat",
    custom: false,
    fixed: true,
    plan: {
      rounds: 2,
      roundRest: 40,
      items: [timed("jack", 40, 20), timed("squat", 40, 20), timed("pushup", 40, 20), timed("lunge", 40, 20), timed("situp", 40, 20)],
    },
  },
  {
    // Three times round 6 x 0:45 of work with 0:20 between, and 0:45 between the rounds: 3 x 6:10 + 2 x 0:45 = 20:00.
    name: "20 Minute",
    icon: "burpee",
    custom: false,
    fixed: true,
    plan: {
      rounds: 3,
      roundRest: 45,
      items: [
        timed("jack", 45, 20),
        timed("pushup", 45, 20),
        timed("squat", 45, 20),
        timed("burpee", 45, 20),
        timed("plank", 45, 20),
        timed("knees", 45, 20),
      ],
    },
  },
  {
    // Counted sets, each with its rest: the app waits for Start after every set.
    name: "Strength",
    icon: "pushup",
    custom: false,
    fixed: false,
    plan: {
      rounds: 1,
      roundRest: 60,
      items: [["pushup", 3, 10, 0, 60], ["squat", 3, 15, 0, 45], ["lunge", 3, 10, 0, 45], ["situp", 3, 15, 0, 30], ["plank", 3, 30, 1, 30]],
    },
  },
];

/** The app's workouts: the designed ones, then the slots for the person's own. */
export const DESIGNS: readonly Design[] = DESIGNED.concat(
  Array.from({ length: CUSTOM_WORKOUTS }, (_unused, i) => ({ name: `Custom ${i + 1}`, icon: "plus", custom: true, fixed: false, plan: EMPTY })),
);

function within(value: unknown, limit: { readonly min: number; readonly max: number }, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(limit.max, Math.max(limit.min, Math.round(n))) : fallback;
}

/** Whether two plans ask for the same workout. */
export function samePlan(a: Plan, b: Plan): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The plan to use for a design, from what was saved for it: the design's own where nothing usable was saved, and
 * where a designed workout would be left with no exercise (a workout of the person's own may be empty: its slot is free).
 */
export function restorePlan(design: Design, saved: unknown): Plan {
  const plan = cleanPlan(saved);
  if (plan === null || (!design.custom && plan.items.length === 0)) return design.plan;
  return plan;
}

/** A plan as read from storage, with whatever is not a known exercise or a sane number left out or put right. */
export function cleanPlan(saved: unknown): Plan | null {
  if (saved === null || typeof saved !== "object") return null;
  const raw = saved as { rounds?: unknown; roundRest?: unknown; items?: unknown };
  if (!Array.isArray(raw.items)) return null;
  const items: Item[] = [];
  for (const entry of raw.items) {
    if (!Array.isArray(entry) || items.length >= LIMITS.items) continue;
    const id: unknown = entry[0];
    const move = typeof id === "string" ? moveOf(id) : undefined;
    if (move === undefined) continue;
    const timed = entry[3] === 1 ? 1 : 0;
    items.push([
      move.id,
      within(entry[1], LIMITS.sets, move.sets),
      within(entry[2], timed === 1 ? LIMITS.seconds : LIMITS.reps, move.amount),
      timed,
      within(entry[4], LIMITS.rest, move.rest),
    ]);
  }
  return { rounds: within(raw.rounds, LIMITS.rounds, 1), roundRest: within(raw.roundRest, LIMITS.rest, 60), items };
}
