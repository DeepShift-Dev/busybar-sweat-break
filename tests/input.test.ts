// What a control means (src/input.ts). npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { asPress, decode } from "../src/input.ts";

test("a button counts once; a held Start or Back is a slow press, and only OK has a hold of its own", () => {
  assert.deepEqual(decode({ key: "start", action: "short" }), { kind: "start" });
  assert.deepEqual(decode({ key: "ok", action: "short" }), { kind: "ok" });
  assert.deepEqual(decode({ key: "back", action: "short" }), { kind: "back" });
  assert.deepEqual(decode({ key: "ok", action: "long" }), { kind: "hold" });
  assert.deepEqual(decode({ key: "start", action: "long" }), { kind: "start" });
  assert.deepEqual(decode({ key: "back", action: "long" }), { kind: "back" });
  for (const action of ["press", "release", "repeat"]) assert.equal(decode({ key: "ok", action }), null);
  assert.deepEqual(asPress({ kind: "hold" }), { kind: "ok" }, "where OK has no hold, a held OK is a press");
});

test("every click of the wheel counts, either way", () => {
  assert.deepEqual(decode({ key: "encoder", action: "clockwise", delta: 1 }), { kind: "turn", delta: 1 });
  assert.deepEqual(decode({ key: "encoder", action: "counterclockwise", delta: -1 }), { kind: "turn", delta: -1 });
});
