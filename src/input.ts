// What a control means. A button counts once: a short press, or a press held past 0.3 s, which the BUSY Bar sends as
// a hold and follows with no short press. Only OK has a hold of its own (it opens the editor from the menu): a held
// Start or Back is a slow press and does what a quick one does, so no press is lost. The wheel counts every click.
// Pure, so the rules can be tested away from the bar.

export type Intent =
  | { readonly kind: "turn"; readonly delta: number }
  | { readonly kind: "start" }
  | { readonly kind: "ok" }
  | { readonly kind: "hold" }
  | { readonly kind: "back" };

/** The part of a BUSY Bar input event the app reads. */
export interface InputEvent {
  readonly key: "encoder" | "ok" | "start" | "back";
  readonly action: string;
  readonly delta?: number;
}

/** The intent of an event; null for the parts of a press that do nothing by themselves (press, release, repeat). */
export function decode(event: InputEvent): Intent | null {
  if (event.key === "encoder") return { kind: "turn", delta: event.delta ?? 0 };
  if (event.action === "long") return event.key === "ok" ? { kind: "hold" } : { kind: event.key };
  if (event.action !== "short") return null;
  return { kind: event.key };
}

/** A hold of OK as a press of OK: on every screen but the menu, OK has no hold of its own. */
export function asPress(intent: Intent): Intent {
  return intent.kind === "hold" ? { kind: "ok" } : intent;
}
