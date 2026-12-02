// The app's sounds, made by tools/make_sounds.py: a short beep for each of the last three seconds of a clock, a
// tone for what begins when it runs out, and a soft low note for a turn or press that goes no further.
import { device } from "@shared/device";

/** What begins: work, a rest, or the end of the workout. */
export type Cue = "go" | "rest" | "done";

/** How long each sound lasts, in ms: the lengths tools/make_sounds.py prints. */
const LASTS: Record<Cue | "beep" | "edge", number> = { beep: 120, go: 500, rest: 550, done: 890, edge: 90 };
/** A sound this close to its end is left to end: a stop that comes too late is refused. */
const NEARLY_OVER_MS = 80;

export interface Player {
  /** One of the beeps that count down a clock's last three seconds. */
  beep(): void;
  /** The tone for what begins. */
  tone(cue: Cue): void;
  /** The soft low note: a turn or press that goes no further. */
  edge(): void;
  /** Stops the sound, if one is still playing. */
  stop(): void;
}

export function createPlayer(app: string, enabled: () => boolean, report: (err: unknown) => void): Player {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;

  const play = (name: Cue | "beep" | "edge"): void => {
    if (!enabled()) return;
    until = Date.now() + LASTS[name];
    void device.AudioPlay({ application_name: app, path: `sounds/${name}.snd` }).catch(report);
  };

  return {
    beep(): void {
      play("beep");
    },
    tone(cue: Cue): void {
      play(cue);
    },
    edge(): void {
      play("edge");
    },
    stop(): void {
      // The BUSY Bar refuses a stop when no sound plays: ask only while one does.
      if (Date.now() >= until - NEARLY_OVER_MS) return;
      until = 0;
      void device.AudioStop().catch(() => undefined);
    },
  };
}
