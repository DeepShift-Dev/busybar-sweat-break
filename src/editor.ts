// The editor: a workout is changed on the BUSY Bar itself, with exercises taken only from the designed library.
//
//   The list     wheel: along the rows       OK: this row's options or value, or add     Start: move this exercise
//   Options      wheel: Sets, Reps or Time, Count by, Rest, Change, Move, Remove         OK: do it
//                (a workout named for its length offers Change and Move only: they keep its length)
//   Group        wheel: through the groups of exercises                                  OK: open the group
//   Exercise     wheel: through the group's exercises                                    OK: take it
//   A value      wheel: more or less                                                     OK: save
//   Move         wheel: earlier or later                                                 Start or OK: put it down
//   A question   Start: yes                  Back: no
//   Naming       how to name a workout of one's own in the bar's web page (the bar cannot type)
//
// Back goes one screen back, undoing what that screen was changing; from the list it leaves the editor. No screen
// here has a hold: a held button counts as a press. A turn that goes no further (a value at its limit, an exercise
// moved to an end) and a press that does nothing on a screen call `limit`, which shows it.
import { DESIGNS, GROUPS, LIMITS, copyItems, moveOf, samePlan, type EditableItem, type Move, type Plan } from "./library.ts";
import type { EditRow, EditStage, EditView } from "./edit-view.ts";
import type { Intent } from "./input.ts";
import { clock } from "./workouts.ts";

interface Draft {
  rounds: number;
  roundRest: number;
  items: EditableItem[];
}

/** What the confirm screen asks: to remove the exercise, delete the workout, or put it back as designed. */
type Question = "remove" | "delete" | "reset";

const QUESTIONS: Record<Question, string> = { remove: "Remove it?", delete: "Delete it?", reset: "Reset it?" };

interface Limit {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A number being set with the wheel: what it is called, where it is read and written, and how it reads. */
interface Value {
  readonly word: string;
  readonly limit: Limit;
  get(): number;
  set(value: number): void;
  text(value: number): string;
}

export interface Editor {
  open(slot: number, plan: Plan): void;
  /** Takes a control; false once the editor has been left. */
  input(intent: Intent): boolean;
  view(): EditView;
  /** The slot of the workout being edited: another one than was opened, once a copy was made. */
  slot(): number;
}

const OPTIONS = ["sets", "amount", "by", "rest", "change", "move", "remove"] as const;
/** What can be done to an exercise of a workout named for its length: only what leaves the length as it is. */
const FIXED_OPTIONS = ["change", "move"] as const;

/** What a counted exercise becomes when it is switched to a time, and the other way round. */
const SWITCH_TO = { seconds: 20, reps: 10 };

function copy(plan: Plan): Draft {
  return { rounds: plan.rounds, roundRest: plan.roundRest, items: copyItems(plan.items) };
}

function restText(seconds: number): string {
  return seconds > 0 ? clock(seconds) : "none";
}

/** Where an exercise is in the library: its group, and its place in the group. */
function locate(id: string): { group: number; at: number } {
  for (let group = 0; group < GROUPS.length; group += 1) {
    const at = GROUPS[group].moves.findIndex((move) => move.id === id);
    if (at >= 0) return { group, at };
  }
  return { group: 0, at: 0 };
}

export function createEditor(
  save: (slot: number, plan: Plan) => void,
  nameOf: (slot: number) => string,
  /** The slot of a workout of the person's own that is still empty, or -1. */
  freeSlot: () => number,
  /** A turn or press that goes no further, `delta` the way it went: the view nudges and a soft note plays. */
  limit: (delta: number) => void = () => undefined,
): Editor {
  let slot = 0;
  let draft: Draft = copy(DESIGNS[0].plan);
  let cursor = 0;
  let stage: EditStage = "list";
  /** Whether the exercise being picked is a new one; else the one under the cursor is changed. */
  let adding = false;
  /** Which of the exercise's options the wheel is on. */
  let option = 0;
  let group = 0;
  let choice = 0;
  /** The number being set, and its value so far. */
  let value: Value | null = null;
  let amount = 0;
  /** The exercises as they were when one was picked up, to put back if the move is undone, and where it was. */
  let before: EditableItem[] = [];
  let beforeAt = 0;
  /** The screens that led to this one, nearest last: where Back goes, one at a time. */
  let trail: EditStage[] = [];
  /** True once the workout was deleted: the editor has nothing left to show. */
  let gone = false;
  /** What the confirm screen is asking. */
  let question: Question = "reset";

  /** The exercise offered now; the place is kept inside the group, which may have changed since. */
  const offered = (): Move => {
    const moves = GROUPS[group].moves;
    return moves[Math.min(choice, moves.length - 1)];
  };

  /** The options of the exercise under the cursor. A designed workout keeps at least one exercise. */
  const options = (): readonly (typeof OPTIONS)[number][] => {
    if (DESIGNS[slot].fixed) return FIXED_OPTIONS;
    const last = !DESIGNS[slot].custom && draft.items.length === 1;
    return last ? OPTIONS.filter((each) => each !== "remove") : OPTIONS;
  };

  const ask = (what: Question): void => {
    question = what;
    enter("confirm");
  };

  const enter = (next: EditStage): void => {
    trail.push(stage);
    stage = next;
  };

  const back = (): void => {
    stage = trail.pop() ?? "list";
  };

  const rows = (): EditRow[] => {
    const list: EditRow[] = draft.items.map(([id, sets, much, timed]) => {
      const move = moveOf(id);
      const one = timed === 1 ? clock(much) : String(much);
      const single = timed === 1 ? one : `${one} reps`;
      return {
        kind: "item",
        icon: move?.icon ?? "plus",
        name: move?.name ?? id,
        side: sets > 1 ? `${sets} x ${one}` : single,
        words: sets > 1 ? `${sets} sets of ${one}` : single,
      };
    });
    if (DESIGNS[slot].fixed) {
      // Its length is its name: more than swapping and moving is done on a copy.
      if (freeSlot() >= 0) list.push({ kind: "copy", icon: "plus", name: "Copy to add", side: "", words: "" });
    } else {
      if (draft.items.length > 0) {
        const rounds = draft.rounds === 1 ? "once" : `${draft.rounds} times`;
        list.push({ kind: "rounds", icon: "rounds", name: "Rounds", side: rounds, words: rounds });
        if (draft.rounds > 1) list.push({ kind: "roundrest", icon: "heart", name: "Round rest", side: restText(draft.roundRest), words: restText(draft.roundRest) });
      }
      if (draft.items.length < LIMITS.items) list.push({ kind: "add", icon: "plus", name: "Add exercise", side: "", words: "" });
    }
    if (DESIGNS[slot].custom) {
      // A workout of the person's own can be named and deleted, once there is something to name or delete.
      if (draft.items.length > 0) {
        list.push({ kind: "name", icon: "pencil", name: "Name workout", side: "", words: "" });
        list.push({ kind: "delete", icon: "cross", name: "Delete workout", side: "", words: "" });
      }
    } else if (!samePlan(draft, DESIGNS[slot].plan)) {
      list.push({ kind: "reset", icon: "rounds", name: "Reset workout", side: "", words: "" });
    }
    return list;
  };

  const commit = (): void => save(slot, copy(draft));

  const toList = (at: number): void => {
    trail = [];
    stage = "list";
    cursor = Math.max(0, Math.min(at, rows().length - 1));
  };

  const pickUp = (): void => {
    before = copyItems(draft.items);
    beforeAt = cursor;
    enter("move");
  };

  /** Opens a number to be set with the wheel. */
  const edit = (next: Value): void => {
    value = next;
    amount = next.get();
    enter("value");
  };

  const item = (): EditableItem => draft.items[cursor];

  const optionLabel = (): string => {
    const [, sets, much, timed, rest] = item();
    switch (options()[option]) {
      case "sets":
        return `Sets: ${sets}`;
      case "amount":
        return timed === 1 ? `Time: ${clock(much)}` : `Reps: ${much}`;
      case "by":
        return timed === 1 ? "Count: time" : "Count: reps";
      case "rest":
        return `Rest: ${restText(rest)}`;
      case "change":
        return "Change";
      case "move":
        return "Move";
      default:
        return "Remove";
    }
  };

  const chooseOption = (): void => {
    const entry = item();
    switch (options()[option]) {
      case "sets":
        edit({ word: "SETS", limit: LIMITS.sets, get: () => entry[1], set: (v) => (entry[1] = v), text: String });
        break;
      case "amount":
        if (entry[3] === 1) edit({ word: "SECONDS", limit: LIMITS.seconds, get: () => entry[2], set: (v) => (entry[2] = v), text: clock });
        else edit({ word: "REPS", limit: LIMITS.reps, get: () => entry[2], set: (v) => (entry[2] = v), text: String });
        break;
      case "by": {
        // From a count to a time or back: the amount is the exercise's own where it comes that way, else a usual one.
        const move = moveOf(entry[0]);
        const timed = entry[3] === 1 ? 0 : 1;
        entry[3] = timed;
        entry[2] = move !== undefined && move.timed === (timed === 1) ? move.amount : timed === 1 ? SWITCH_TO.seconds : SWITCH_TO.reps;
        commit();
        break;
      }
      case "rest":
        edit({ word: "REST", limit: LIMITS.rest, get: () => entry[4], set: (v) => (entry[4] = v), text: restText });
        break;
      case "change": {
        const here = locate(entry[0]);
        group = here.group;
        enter("group");
        break;
      }
      case "move":
        pickUp();
        break;
      default:
        ask("remove");
    }
  };

  const turn = (delta: number): void => {
    if (stage === "list") {
      const count = rows().length;
      cursor = (cursor + delta + count) % count;
    } else if (stage === "options") {
      option = (option + delta + options().length) % options().length;
    } else if (stage === "group") {
      group = (group + delta + GROUPS.length) % GROUPS.length;
    } else if (stage === "pick") {
      const count = GROUPS[group].moves.length;
      choice = (choice + delta + count) % count;
    } else if (stage === "value" && value !== null) {
      const next = Math.max(value.limit.min, Math.min(value.limit.max, amount + delta * value.limit.step));
      if (next === amount) limit(delta);
      amount = next;
    } else if (stage === "move") {
      const to = cursor + delta;
      if (to < 0 || to >= draft.items.length) {
        limit(delta);
        return;
      }
      [draft.items[cursor], draft.items[to]] = [draft.items[to], draft.items[cursor]];
      cursor = to;
    } else {
      // A question takes Start or Back only; the naming page, Back only.
      limit(delta);
    }
  };

  const ok = (): void => {
    if (stage === "list") {
      const row = rows()[cursor];
      if (row.kind === "reset" || row.kind === "delete") {
        ask(row.kind);
      } else if (row.kind === "name") {
        enter("naming");
      } else if (row.kind === "rounds") {
        edit({ word: "ROUNDS", limit: LIMITS.rounds, get: () => draft.rounds, set: (v) => (draft.rounds = v), text: String });
      } else if (row.kind === "roundrest") {
        edit({ word: "ROUND REST", limit: LIMITS.rest, get: () => draft.roundRest, set: (v) => (draft.roundRest = v), text: restText });
      } else if (row.kind === "copy") {
        // The workout as it stands goes to one of the person's own, where everything can be changed.
        const target = freeSlot();
        if (target < 0) return;
        save(target, copy(draft));
        slot = target;
        toList(0);
      } else if (row.kind === "add") {
        adding = true;
        // A new exercise is offered from the group of the last one.
        group = draft.items.length > 0 ? locate(draft.items[draft.items.length - 1][0]).group : 0;
        enter("group");
      } else {
        adding = false;
        option = 0;
        enter("options");
      }
    } else if (stage === "options") {
      chooseOption();
    } else if (stage === "group") {
      // The exercise being changed is where its own group opens; any other group opens at its first exercise.
      const here = adding ? null : locate(item()[0]);
      choice = here !== null && here.group === group ? here.at : 0;
      enter("pick");
    } else if (stage === "pick") {
      const move = offered();
      if (adding) {
        draft.items.push([move.id, move.sets, move.amount, move.timed ? 1 : 0, move.rest]);
        commit();
        toList(draft.items.length - 1);
      } else {
        // Another exercise in the same place: it keeps the sets and the rest, and comes with its own amount.
        const entry = item();
        if (entry[0] !== move.id) {
          // In a workout named for its length the newcomer takes over the time as it is, so the length stays.
          draft.items[cursor] = DESIGNS[slot].fixed
            ? [move.id, entry[1], entry[2], entry[3], entry[4]]
            : [move.id, entry[1], move.amount, move.timed ? 1 : 0, entry[4]];
          commit();
        }
        toList(cursor);
      }
    } else if (stage === "value" && value !== null) {
      value.set(amount);
      value = null;
      commit();
      // Back to where the number was opened from: the exercise's options, or the list.
      back();
      cursor = Math.min(cursor, rows().length - 1);
    } else if (stage === "move") {
      commit();
      toList(cursor);
    } else {
      // A question, where only Start/Pause says yes; or the naming page, where there is nothing to choose.
      limit(1);
    }
  };

  /** Start/Pause on the confirm screen: do what it asked. */
  const answerYes = (): void => {
    if (question === "remove") {
      draft.items.splice(cursor, 1);
      commit();
      toList(cursor);
      return;
    }
    // Deleting a workout of the person's own empties its slot; resetting puts a designed one back.
    draft = copy(DESIGNS[slot].plan);
    commit();
    if (question === "delete") gone = true;
    else toList(0);
  };

  return {
    open(which: number, from: Plan): void {
      slot = which;
      draft = copy(from);
      trail = [];
      stage = "list";
      cursor = 0;
      value = null;
      gone = false;
    },

    input(intent: Intent): boolean {
      if (intent.kind === "turn") {
        turn(intent.delta);
      } else if (intent.kind === "ok" || intent.kind === "hold") {
        ok();
      } else if (intent.kind === "start") {
        if (stage === "list" && rows()[cursor].kind === "item") pickUp();
        else if (stage === "move") ok();
        else if (stage === "confirm") answerYes();
        else limit(1);
      } else if (stage === "list") {
        return false;
      } else {
        // Back: one screen back, and what this screen was changing is as it was.
        if (stage === "move") {
          draft.items = before;
          cursor = beforeAt;
        }
        value = null;
        back();
      }
      return !gone;
    },

    view(): EditView {
      const list = rows();
      const at = Math.min(cursor, list.length - 1);
      const onItem = list[at].kind === "item";
      return {
        title: nameOf(slot),
        rows: list,
        cursor: at,
        items: draft.items.length,
        stage,
        option: onItem ? { label: optionLabel(), removes: options()[option] === "remove" } : { label: "", removes: false },
        offer:
          stage === "group"
            ? { icon: GROUPS[group].icon, name: GROUPS[group].name, count: GROUPS.length, at: group }
            : { icon: offered().icon, name: offered().name, count: GROUPS[group].moves.length, at: choice },
        value: value === null ? { word: "", text: "" } : { word: value.word, text: value.text(amount) },
        question: { text: QUESTIONS[question], danger: question !== "reset" },
        backTo: stage === "list" ? "menu" : (trail[trail.length - 1] ?? "list"),
        place: DESIGNS[slot].custom ? slot - DESIGNS.findIndex((design) => design.custom) + 1 : 0,
      };
    },

    slot(): number {
      return slot;
    },
  };
}
