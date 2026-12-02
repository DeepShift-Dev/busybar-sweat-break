# Sweat Break

A workout coach for the [BUSY Bar](https://busy.app). Pick a workout and a small figure acts out each exercise
while the bar counts every set, every rest and every round, beeps on the last three seconds, and moves on by
itself. The 5, 10 and 20 Minute workouts last exactly what their names say; Strength counts reps and waits for
you. Every workout can be changed on the bar itself, with no typing. It works offline and sends nothing anywhere.

<!-- screenshots -->
<img src="screenshots/front-1@8x.png" width="576" alt="The menu: the 5 Minute workout, its exercises and minutes">
<img src="screenshots/front-13@8x.png" width="576" alt="The menu: the Strength workout, its exercises and minutes">
<img src="screenshots/front-2@8x.png" width="576" alt="A timed set: Jumping jacks, 39 seconds left, first of five exercises">
<img src="screenshots/front-3@8x.png" width="576" alt="A rest, showing the exercise that comes next">
<img src="screenshots/front-4@8x.png" width="576" alt="A counted set as it begins: Push-ups, 10 reps, the Start/Pause button and done">
<img src="screenshots/front-9@8x.png" width="576" alt="Paused, with Back to keep the workout for later">
<img src="screenshots/front-10@8x.png" width="576" alt="The finish: a cheering figure, the day streak (the line scrolls through it and the time taken) and Start/Pause for the menu">
<img src="screenshots/front-11@8x.png" width="576" alt="The editor: setting the number of sets">
<img src="screenshots/front-12@8x.png" width="576" alt="The editor: picking an exercise">
<img src="screenshots/back-5@8x.png" width="480" alt="The back display during a workout: the list, progress and time left">
<img src="screenshots/back-6@8x.png" width="480" alt="The back display at the end: time, streak, sets and reps">
<img src="screenshots/back-7@8x.png" width="480" alt="The back display's menu with the chosen workout's streak">
<!-- /screenshots -->

## Exercise safety

Sweat Break times workouts; it is not medical advice. Stop at once if anything hurts or you feel dizzy, faint or
short of breath. If you are unsure whether these exercises are right for you, check with a doctor first.

## How to use

The buttons are named as the BUSY Bar labels them: Start, OK and Back. Only OK in the menu has a hold of its own;
everywhere else a press held a moment too long counts as a press. The back display's two help lines name what every
control does on the screen showing.

| Control | In the menu | During a workout | In the editor |
| --- | --- | --- | --- |
| **Wheel turn** | Picks a workout | 5 seconds more or less on the clock (paused too), or a rep more or less | Moves along, or changes a value |
| **Start** | Begins the workout | On to what comes next: the set is done, or skip the clock (a timed set ignores it for its first second) | Picks up an exercise to move it; says yes to a question |
| **OK** | Begins the workout; held, opens the editor | Pauses and goes on | Opens a row's options, saves a value |
| **Back** | Leaves the app | The set before; on the first set, cancels the workout; while paused, back to the menu, keeping the workout | One screen back, undoing that screen; says no to a question |

A timed set counts down in green and moves on by itself, and a stray press of Start in its first second does
nothing, so it cannot skip the set. A counted set shows its reps and waits for Start: as it begins, a picture of
the Start/Pause button and "done" stand where the squares are, for two seconds. Rests count down in blue and show
what comes next. A thin line along the top fills as the whole workout goes by, while the small squares
count the sets of the exercise in hand. Where a line names a control (Start, OK, Back, Turn, Hold OK), the name is
in blue. At the end you see how long it took, a cheering figure, your streak of days for that workout and
the button that goes back to the menu; the back display adds the sets and reps done. The finish ignores the buttons
for its first second, so a quick second press on the last set does not skip it, and left alone for two minutes it
goes back to the menu by itself.

A workout is saved as it goes. To put one down on purpose, pause it and press Back: the menu comes back and the
workout is kept. If the app is closed partway instead (another app is started, or a BUSY session takes over), it is
kept too. Picking that workout again, or opening the app, within two hours offers to go on: the workout's name and
"Resume set 7". Start or OK goes on after a five-second count-in, with the time it had taken counted on; Back
forgets it. One workout is kept at a time: starting another takes its place.

The first launch shows six short cards, one control each. Each press moves on one card and does nothing else; Back
puts them away and stays in the app. A turn of the wheel or a press that goes no further (a clock at its last
second, reps or a value at their limit, an exercise moved to an end, OK on a question) nudges the words one pixel
and plays a soft low note; during a workout it also blinks the lights.

## Workouts and the editor

- **5 Minute**, **10 Minute**, **20 Minute**: interval workouts, timed to the second. Their exercises can be
  swapped or moved, which keeps the length; "Copy to add" makes a copy to change freely.
- **Strength**: counted sets with a timed rest after each.
- Up to six workouts of your own, up to 12 exercises each, from 15 exercises in five groups (Upper body, Legs,
  Core, Cardio, Cool down). For each exercise: sets, reps or time, and the rest after it; for the workout: rounds
  and the rest between rounds. "Name workout" shows how to name it: the bar cannot type, so the name goes in the
  Workout names setting, and the page gives the bar's address on your network and where to find the setting.
  Removing an exercise, deleting a workout or resetting one asks first ("Start: yes
  Back: no"): only Start/Pause says yes.

## Settings

Changed in the BUSY Bar's web page (Apps tab).

Changes show within five seconds, whatever the screen.

- **Sounds** (on): a beep on each of the last three seconds, a tone for work, rest and the end, and a soft low note
  when the wheel goes no further.
- **Workout names** (empty): names for the workouts you build on the bar, separated by commas: the first goes
  to Custom 1, the next to Custom 2, up to 16 letters each. For example `Leg day, Morning HIIT`.
- **Show tips** (Once): Once shows the first-launch tips the first time the app opens; Always shows them every time
  it opens.

## How it is built

The bar runs the app's JavaScript in its firmware; the app tells the bar what to draw and the firmware does the
rest. Clocks are firmware countdown elements and the figures are `.anim` files the firmware plays at 25 frames a
second, so the app itself wakes only for a beep, a clock running out, or a control.

`main.ts` reads as a table of contents: it holds the workouts and which screen is showing, and hands each control
to the part that owns it.

| Module | Its job |
| --- | --- |
| `src/main.ts` | Wires the parts together: the menu, the workout, the editor, and when to draw |
| `src/run.ts` | A workout being done: count-in, sets, rests and rounds, the clock and its beeps, pause, wheel and Back; saving it as it goes and offering it again |
| `src/course.ts` | The rules of a workout: the set after or before, the rest between, the time left (pure) |
| `src/editor.ts` | The on-bar editor, screen by screen |
| `src/input.ts` | What a control means: a short press, a hold, a turn of the wheel (pure) |
| `src/hints.ts` | The first launch's tips: one card per press, Back puts them away |
| `src/buttons.ts` | Pictures of the bar's own buttons on the tip cards: the Start/Pause plate, the wheel, Back |
| `src/help.ts` | Every help line of the back display, by screen |
| `src/menu-view.ts`, `src/workout-view.ts`, `src/end-view.ts`, `src/edit-view.ts` | What each screen shows, front and back (pure: state in, elements out) |
| `src/elements.ts` | The palette and the building blocks the screens share |
| `src/library.ts`, `src/workouts.ts` | The 15 exercises and the designed workouts; a plan turned into a workout ready to run |
| `src/screen.ts` | The one way to the displays: one request in flight, only changed elements sent; a clear the bar refuses (firmware 1.5.1, while a BUSY timer runs) never stops the drawing |
| `src/timer.ts` | Every timer of the app: one that forgets itself when it fires, so a fired timer is never cleared |
| `src/store.ts` | What is remembered: edited workouts, streaks, the workout under way, the hint (written only when they change) |
| `src/skew.ts` | Measures the bar's clock against the app's, so a clock on screen and its beeps agree |
| `src/sound.ts`, `src/config.ts` | Sounds, and the settings |
| `shared/device.ts` | The app's own client for the bar: the six calls it makes (draw, clear, play and stop a sound, read the settings, and the bar's address for naming a workout) |

**Memory.** The device library's client loads all 52 of the bar's API calls, about 27 KiB of code held for the
whole run. Sweat Break sends the same six requests with plain `fetch` in `shared/device.ts` and keeps the library
for its types only, so it runs in the bar's default 128 KiB heap.

## Tests

The rules of a workout (lengths, the order of sets, rests, saved plans, streaks), the meaning of each control and
held presses, the editor (driven as a person would, press by press, with its limits and questions), the guard on
Start in a timed set, the button hints, the first-launch tips, saving and resuming a workout, the finish's guard and
return, every help line and card measured against the bar's font, and the screen helper against a bar that refuses
clears have unit tests that run on Node alone, with no BUSY Bar:

```sh
npm test
```

## Art and sounds

Everything is drawn or computed by the scripts in `tools/`; nothing is downloaded or traced.

- `tools/make_art.py` draws every animation, pixel by pixel: each figure is a set of poses (head, neck, hips,
  arms, legs) that the script blends between, so the motion is smooth in a 12x14 space. It packs the frames
  with the BUSY Bar firmware's own encoder (`scripts/seq2anim.py` of the firmware repository) and needs Pillow:
  `BUSY_FIRMWARE_SCRIPTS=<firmware>/scripts python3 tools/make_art.py --sheets <folder>`.
- `tools/make_sounds.py` computes the beep, the three tones and the soft low note as raw 16-bit sound:
  `python3 tools/make_sounds.py`.
- The same script draws the two app icons, a trainer seen from the side: the 8x8 front in three materials, each in
  three tones lit from the top right, and the 11x11 back in one gray (`python3 tools/make_art.py --icons`).

## Build and install

The app builds on Node 24 (`.nvmrc`).

```sh
npm ci
npm test
npm run build         # dist/io.github.deepshift-dev.sweatbrk.tgz
npm run app:install   # on a BUSY Bar connected over USB
```

Or open the folder in the [BUSY Bar Emulator](https://github.com/busy-app/busybar-emulator) and press Refresh.
Emulator-tested on firmware 1.5.1 and 1.4.1.

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub.

## License

MIT: see [LICENSE](LICENSE).
