// The first-launch tips (src/hints.ts): each control moves on one card and does nothing else, a wheel turn counts
// once in 0.6 s, Back puts them away, and they count as seen only after the last card or Back. npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { TURN_GUARD_MS, createHints } from "../src/hints.ts";

function tips(cards = 4) {
  let now = 0;
  let seen = 0;
  const hints = createHints(cards, () => undefined, () => (seen += 1), () => now);
  return { hints, seen: () => seen, wait: (ms: number) => (now += ms) };
}

test("a press moves on one card; after the last, the tips are seen", () => {
  const { hints, seen } = tips(3);
  hints.start();
  assert.equal(hints.card, 0);
  hints.step(false);
  hints.step(false);
  assert.equal(hints.card, 2);
  assert.equal(seen(), 0);
  hints.step(false);
  assert.equal(hints.card, -1);
  assert.equal(seen(), 1);
  hints.stop();
});

test("one wheel turn counts once: clicks within 0.6 s of a card do nothing", () => {
  const { hints, wait } = tips();
  hints.start();
  wait(TURN_GUARD_MS + 1);
  hints.step(true);
  hints.step(true);
  hints.step(true);
  assert.equal(hints.card, 1);
  wait(TURN_GUARD_MS + 1);
  hints.step(true);
  assert.equal(hints.card, 2);
  hints.stop();
});

test("Back puts them away as seen; closing the app partway does not count them seen", () => {
  const one = tips();
  one.hints.start();
  one.hints.end();
  assert.equal(one.hints.card, -1);
  assert.equal(one.seen(), 1);
  const two = tips();
  two.hints.start();
  two.hints.stop();
  assert.equal(two.seen(), 0);
});
