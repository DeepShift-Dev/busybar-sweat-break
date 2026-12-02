// Sweat Break: bodyweight and interval workouts, with every set, rest and round timed.
//
//   Menu        wheel: pick a workout        Start or OK: begin (or offer to go on with it)   hold OK: edit it
//               Back: leave
//   Tips        any control: the next card   Back: put the tips away (hints.ts)
//   Resume      Start or OK: go on with a workout left under way, after a count-in      Back: forget it
//   A workout   Start: next (the set is done, or skip what the clock is counting)
//               OK: pause or go on           wheel: 5 seconds more or less (paused too), or a rep more or less
//               Back: the set before; on the first set, cancel the workout; while paused, back to the menu, with
//               the workout kept to go on with when it is picked again
//   The end     any button, after its first second: back to the menu; left alone two minutes, it goes back by itself
//
// Only OK in the menu has a hold of its own: everywhere else a held button counts as a press. A turn or press that
// goes no further nudges the front display's words one pixel that way and back, with a soft low note, so it shows
// with sounds off. The settings are read again every 4 s.
//
// This file only wires the parts together: the workouts and their streaks, which screen is showing, what each
// control does there, and when to draw. The workout itself runs in run.ts and the editor in editor.ts.
import manifest from "./appmeta/manifest.json";
import { DEFAULTS, loadConfig, sameConfig, type Config } from "./config.ts";
import { createEditor } from "./editor.ts";
import { editBack, editFront } from "./edit-view.ts";
import { endBack, endFront } from "./end-view.ts";
import { createHints } from "./hints.ts";
import { asPress, decode, type Intent } from "./input.ts";
import { DESIGNS, type Plan } from "./library.ts";
import { AMBER } from "./elements.ts";
import { HINT_CARDS, hintFront, menuBack, menuFront, type MenuEntry } from "./menu-view.ts";
import { createRun } from "./run.ts";
import { device } from "@shared/device";
import { createScreen, type Element } from "./screen.ts";
import { measureSkew } from "./skew.ts";
import { createPlayer } from "./sound.ts";
import {
  finished,
  forgetStreak,
  hintSeen,
  loadPlans,
  loadRun,
  markHintSeen,
  savePlans,
  saveRun,
  streakOf,
} from "./store.ts";
import { createTimer } from "./timer.ts";
import { sessionBack, sessionFront } from "./workout-view.ts";
import { workoutOf, type Workout } from "./workouts.ts";

const APP = manifest.id;

type Mode = "menu" | "edit" | "run";

/** How long the front display's words stay nudged when a turn goes no further. */
const NUDGE_MS = 180;
/** How often the settings are read again, so that a change in the web page shows within 5 s. */
const SETTINGS_EVERY_MS = 4000;

/** The frame with the front display's bottom line (or, without one, its top line) moved `dx` pixels. */
function nudged(frame: Element[], dx: number): Element[] {
  if (dx === 0) return frame;
  const front = (element: Element): boolean => element.display !== "back";
  // A line with a control's name in it is several elements ("note", "note_1"...): they move together.
  const part = (element: Element, id: string): boolean => element.id === id || element.id.startsWith(`${id}_`);
  const id = frame.some((element) => front(element) && part(element, "note")) ? "note" : "name";
  if (!frame.some((element) => front(element) && part(element, id))) return frame;
  return frame.map((element) => (front(element) && part(element, id) ? { ...element, x: (element.x ?? 0) + dx } : element));
}

function main(): void {
  const report = (err: unknown): void =>
    console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  /** Runs a write to the bar's storage, reporting a failure instead of letting it stop the app. */
  const attempt = (write: () => void): void => {
    try {
      write();
    } catch (err) {
      report(err);
    }
  };

  const screen = createScreen(APP, device, report);
  let config: Config = DEFAULTS;
  const player = createPlayer(APP, () => config.sounds, report);
  const plans: Plan[] = loadPlans();
  const workouts: Workout[] = plans.map((plan, slot) => workoutOf(slot, plan, config.names[slot]));
  /** Each workout's streak of days as it stands today, read once at launch and kept up to date after. */
  const streaks: number[] = plans.map((_plan, slot) => streakOf(slot));
  let mode: Mode = "menu";
  /** Which entry of the menu is chosen. */
  let chosen = 0;
  let stopped = false;
  /** Whether any control was used yet, and whether the settings were read yet. */
  let touched = false;
  let configRead = false;
  /** -1 or 1 while the front display's words are nudged that way. */
  let nudge = 0;
  const nudgeTimer = createTimer();
  const settingsTimer = createTimer();
  /** The bar's address on the home network, for "name it in the web page"; null until known. */
  let address: string | null = null;

  /** The slot of the first workout of the person's own that is still empty; -1 when all are taken. */
  const freeSlot = (): number => workouts.findIndex((workout) => DESIGNS[workout.slot].custom && workout.exercises.length === 0);

  /** The menu: the designed workouts, the person's own that have exercises, and "New workout" while one is free. */
  const entries = (): MenuEntry[] => {
    const list: MenuEntry[] = workouts.filter((workout) => !DESIGNS[workout.slot].custom || workout.exercises.length > 0);
    if (freeSlot() >= 0) list.push(null);
    return list;
  };

  const draw = (led?: string): void => {
    const view = run.view();
    const summary = run.summary();
    if (hints.card >= 0) {
      screen.show([...hintFront(hints.card), ...menuBack(entries(), chosen, streaks, true)]);
    } else if (mode === "edit") {
      const edit = editor.view();
      screen.show(nudged([...editFront(edit, address), ...editBack(edit, address)], nudge));
    } else if (mode === "run" && view !== null && summary !== null) {
      screen.show([...endFront(summary), ...endBack(view.workout, summary)], led);
    } else if (mode === "run" && view !== null) {
      screen.show(nudged([...sessionFront(view), ...sessionBack(view)], nudge), led);
    } else {
      const menu = entries();
      chosen = Math.min(chosen, menu.length - 1);
      screen.show([...menuFront(menu[chosen]), ...menuBack(menu, chosen, streaks)]);
    }
  };

  const toMenu = (): void => {
    run.stop();
    mode = "menu";
    draw();
  };

  /** A turn or press that goes no further: a nudge the eye can see, the soft low note, and a blink where asked. */
  const limit = (delta: number, led?: string): void => {
    player.edge();
    nudge = delta < 0 ? -1 : 1;
    draw(led);
    nudgeTimer.start(NUDGE_MS, () => {
      nudge = 0;
      if (!stopped) draw();
    });
  };

  const run = createRun(player, {
    changed: draw,
    finished(workout) {
      let streak = 1;
      attempt(() => {
        streak = finished(workout.slot);
      });
      streaks[workout.slot] = streak;
      return streak;
    },
    left: toMenu,
    // In a workout a refused turn or press also blinks the lights, as it always has.
    refused: (delta) => limit(delta, AMBER),
    save: (saved) => attempt(() => saveRun(saved)),
  });

  const editor = createEditor(
    (slot, plan) => {
      plans[slot] = plan;
      workouts[slot] = workoutOf(slot, plan, config.names[slot]);
      attempt(() => {
        savePlans(plans);
        // A workout of the person's own that is emptied or deleted takes its streak with it: the next one made in
        // its place starts from none.
        if (DESIGNS[slot].custom && plan.items.length === 0 && streaks[slot] !== 0) {
          forgetStreak(slot);
          streaks[slot] = 0;
        }
      });
    },
    (slot) => config.names[slot],
    freeSlot,
    (delta) => limit(delta),
  );

  const hints = createHints(HINT_CARDS, () => draw(), () => attempt(markHintSeen));

  const openEditor = (slot: number): void => {
    editor.open(slot, plans[slot]);
    mode = "edit";
    draw();
  };

  /** Back from the editor: on the workout that was edited (a copy, if one was made), or the entry in its place. */
  const closeEditor = (): void => {
    mode = "menu";
    const edited = editor.slot();
    const at = entries().findIndex((entry) => entry !== null && entry.slot === edited);
    if (at >= 0) chosen = at;
  };

  /** Offers to go on with `workout` if it was left under way not long ago, unchanged since. Says whether it did. */
  const offerSaved = (workout: Workout): boolean => {
    const saved = loadRun();
    return saved !== null && run.offer(saved, workout);
  };

  const inMenu = (intent: Intent): void => {
    const menu = entries();
    const entry = menu[Math.min(chosen, menu.length - 1)];
    if (intent.kind === "turn") {
      chosen = (chosen + intent.delta + menu.length) % menu.length;
      draw();
    } else if (intent.kind === "back") {
      leave();
    } else if (entry === null) {
      // "New workout": the first free one of the person's own opens to be filled, by any button but Back.
      openEditor(freeSlot());
    } else if (intent.kind === "hold") {
      openEditor(entry.slot);
    } else if (offerSaved(entry)) {
      // A workout put down while paused, picked again: the offer to go on with it.
      mode = "run";
      draw();
    } else {
      // The workout screen first: beginning draws its count-in at once.
      mode = "run";
      if (!run.begin(entry)) mode = "menu";
    }
  };

  const inWorkout = (held: Intent): void => {
    // No screen of a workout has a hold: a held OK is a press.
    const intent = asPress(held);
    if (run.summary() !== null) {
      // The end: any button goes back to the menu, once its first second is over.
      if (intent.kind !== "turn" && run.endReady()) toMenu();
    } else if (intent.kind === "turn") run.nudge(intent.delta);
    else if (intent.kind === "start") run.next();
    else if (intent.kind === "ok") run.pause();
    else if (intent.kind === "back") run.back();
  };

  const leave = (): void => {
    stopped = true;
    hints.stop();
    nudgeTimer.cancel();
    settingsTimer.cancel();
    run.stop();
    screen.close();
    // Not from inside the handler: with nothing else left, the unbind ends the app while this still runs.
    createTimer().start(0, unbind);
  };

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const intent = decode(event);
    if (intent === null) return;
    touched = true;
    // Firmware 1.3.1 clears the app's elements on a short Back: start from a clean display.
    if (intent.kind === "back") screen.reset();
    if (hints.card >= 0) {
      // While the tips show, a control moves on one card and does nothing else; Back puts them away.
      if (intent.kind === "back") hints.end();
      else hints.step(intent.kind === "turn");
      return;
    }
    if (mode === "edit") {
      if (!editor.input(asPress(intent))) closeEditor();
      draw();
    } else if (mode === "run") inWorkout(intent);
    else inMenu(intent);
  });

  // A workout left under way, not long ago and unchanged since, is offered again; the menu opens on it either way.
  const saved = loadRun();
  if (saved !== null) {
    const at = entries().findIndex((entry) => entry !== null && entry.slot === saved.slot);
    if (at >= 0) chosen = at;
    const workout = workouts[saved.slot];
    if (workout !== undefined && run.offer(saved, workout)) mode = "run";
    else attempt(() => saveRun(null));
  }
  // The tips show on the menu, the first screen where controls matter; with "Show tips: Always", once the settings
  // say so (below).
  if (mode !== "run" && !hintSeen()) hints.start();
  draw();

  /** The settings as read: names, sounds and tips take effect at once, on whatever screen shows. */
  const apply = (loaded: Config | null): void => {
    if (stopped || loaded === null) return;
    const first = !configRead;
    configRead = true;
    if (!sameConfig(config, loaded)) {
      config = loaded;
      // The person's own names for their workouts.
      plans.forEach((plan, slot) => {
        workouts[slot] = workoutOf(slot, plan, config.names[slot]);
        run.renamed(workouts[slot]);
      });
      draw();
    }
    if (first && config.tipsAlways && hintSeen() && !touched && mode === "menu" && hints.card < 0) hints.start();
  };
  const readSettings = (): void => {
    void loadConfig()
      .then(apply)
      .catch(report)
      .then(() => {
        if (!stopped) settingsTimer.start(SETTINGS_EVERY_MS, readSettings);
      });
  };
  readSettings();
  void device
    .WifiStatusGet()
    .then((wifi) => {
      const ip = wifi.ip_config?.address;
      address = typeof ip === "string" && ip !== "" ? ip : null;
      if (!stopped && mode === "edit") draw();
    })
    .catch(() => undefined);
  void measureSkew()
    .then((measured) => {
      if (!stopped) run.setSkew(measured);
    })
    .catch(report);
}

main();
