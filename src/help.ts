// Every help line of the back display, by screen: what each control does there, in the format all the apps share
// (Start/Pause first, then OK, then the wheel; holds and Back on the second line; a first line is empty only where
// Back is the one control that does anything). tests/help.test.ts measures each
// line against the bar's font and checks the format. In the editor, "BACK: BACK" stands for one level up: the line
// shown names the screen Back goes to ("BACK: LIST", edit-view.ts).
import type { Help } from "./elements.ts";

export const HELP = {
  menu: ["START: GO   OK: GO   TURN: PICK", "HOLD OK: EDIT   BACK: LEAVE"],
  menuNew: ["START: NEW   OK: NEW   TURN: PICK", "HOLD OK: NEW   BACK: LEAVE"],
  tips: ["START: NEXT   OK: NEXT   TURN: NEXT", "BACK: END TIPS"],
  resume: ["START: GO ON   OK: GO ON", "BACK: FORGET IT"],
  ready: ["START: SKIP   OK: PAUSE   TURN: 5 SEC", "BACK: CANCEL"],
  timed: ["START: NEXT   OK: PAUSE   TURN: 5 SEC", "BACK: SET BEFORE"],
  timedFirst: ["START: NEXT   OK: PAUSE   TURN: 5 SEC", "BACK: CANCEL"],
  counted: ["START: DONE   OK: PAUSE   TURN: REPS", "BACK: SET BEFORE"],
  countedFirst: ["START: DONE   OK: PAUSE   TURN: REPS", "BACK: CANCEL"],
  rest: ["START: SKIP   OK: PAUSE   TURN: 5 SEC", "BACK: SET BEFORE"],
  paused: ["START: GO ON   OK: GO ON   TURN: 5 SEC", "BACK: LEAVE"],
  pausedCounted: ["START: GO ON   OK: GO ON   TURN: REPS", "BACK: LEAVE"],
  end: ["START: MENU   OK: MENU", "BACK: MENU"],
  editItem: ["START: MOVE   OK: OPTIONS", "TURN: ROW   BACK: BACK"],
  editValue: ["OK: CHANGE   TURN: ROW", "BACK: BACK"],
  editAdd: ["OK: ADD   TURN: ROW", "BACK: BACK"],
  editCopy: ["OK: COPY   TURN: ROW", "BACK: BACK"],
  editReset: ["OK: RESET   TURN: ROW", "BACK: BACK"],
  editDelete: ["OK: DELETE   TURN: ROW", "BACK: BACK"],
  editName: ["OK: HOW TO NAME IT   TURN: ROW", "BACK: BACK"],
  // Nothing to choose here: the steps for naming the workout fill the rows.
  naming: ["", "BACK: BACK"],
  options: ["OK: CHOOSE   TURN: OPTION", "BACK: BACK"],
  group: ["OK: OPEN   TURN: GROUP", "BACK: BACK"],
  pick: ["OK: TAKE   TURN: EXERCISE", "BACK: BACK"],
  value: ["OK: SAVE   TURN: CHANGE", "BACK: CANCEL"],
  move: ["START: DROP   OK: DROP   TURN: MOVE", "BACK: CANCEL"],
  confirm: ["START: YES", "BACK: NO"],
} as const satisfies Record<string, Help>;
