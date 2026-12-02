// The screen helper (src/screen.ts) against a stand-in bar: one request swaps the screen, and a bar that refuses
// clears, as firmware 1.5.1 does (409) while a BUSY or custom timer runs, never stops the drawing. npm test
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { AWAY_X, createScreen, type Displays, type Element } from "../src/screen.ts";

const text = (id: string, value: string): Element => ({ id, type: "text", text: value, font: "small", color: "#FFFFFFFF", x: 1, y: 0 });

/** A pretend bar: what it holds, by element id, whether it refuses clears right now, and each request in order. */
function bar() {
  const held = new Map<string, Element>();
  const state = { refuse: false, draws: 0 };
  const log: string[] = [];
  const displays: Displays = {
    async DisplayDraw(params) {
      state.draws += 1;
      log.push(`draw ${(params.elements ?? []).map((element) => `${element.id}@${element.x}`).join(" ")}`);
      for (const element of params.elements ?? []) held.set(element.id, element);
    },
    async DisplayClear(params) {
      log.push(`clear ${(params.element_ids ?? ["all"]).join(" ")}`);
      if (state.refuse) throw new Error("409: a timer is running");
      if (params.element_ids === undefined) held.clear();
      else for (const id of params.element_ids) held.delete(id);
    },
  };
  /** The ids that can be seen: held and on the display. */
  const visible = () => [...held.values()].filter((element) => (element.x ?? 0) >= 0).map((element) => element.id).sort();
  return { held, state, log, displays, visible };
}

/** Lets the screen finish what it is sending. */
const settle = () => new Promise((done) => setTimeout(done, 0));

test("a screen changes in one request: the gone elements go off the display with the new ones, then are cleared", async () => {
  const pretend = bar();
  const screen = createScreen("app", pretend.displays, () => undefined);
  screen.show([text("a", "1"), text("b", "2")]);
  await settle();
  pretend.log.length = 0;
  screen.show([text("a", "1"), text("c", "3")]);
  await settle();
  assert.deepEqual(pretend.log, [`draw b@${AWAY_X} c@1`, "clear b"], "no clear before the draw");
  assert.deepEqual(pretend.visible(), ["a", "c"]);
  screen.close();
});

test("a refused clear does not stop drawing: the old element stays off the display and is not asked for again", async () => {
  const pretend = bar();
  const errors: unknown[] = [];
  const screen = createScreen("app", pretend.displays, (err) => errors.push(err));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  pretend.state.refuse = true;
  screen.show([text("a", "three")]);
  await settle();
  assert.equal(pretend.held.get("a")?.text, "three", "the new frame is drawn");
  assert.deepEqual(pretend.visible(), ["a"], "the old element is out of sight");
  screen.show([text("a", "four")]);
  await settle();
  assert.equal(pretend.held.get("a")?.text, "four", "drawing goes on");
  assert.equal(errors.length, 1, "the refusal is reported once, not at every frame");
  // It comes back when a frame has it again.
  pretend.state.refuse = false;
  screen.show([text("a", "four"), text("b", "five")]);
  await settle();
  assert.deepEqual(pretend.visible(), ["a", "b"]);
  screen.close();
});

test("elements the bar has already taken away count as cleared, and are not asked for again", async () => {
  const pretend = bar();
  const asked: string[][] = [];
  const errors: unknown[] = [];
  const gone: Displays = {
    DisplayDraw: pretend.displays.DisplayDraw,
    async DisplayClear(params) {
      asked.push(params.element_ids ?? []);
      throw new Error("element_ids is non-existent");
    },
  };
  const screen = createScreen("app", gone, (err) => errors.push(err));
  screen.show([text("a", "one"), text("b", "two")]);
  await settle();
  screen.show([text("a", "one")]);
  await settle();
  screen.show([text("a", "three")]);
  await settle();
  assert.deepEqual(asked, [["b"]]);
  assert.equal(errors.length, 0);
  screen.close();
});

test("after a short Back the next frame is sent whole, with nothing cleared before it", async () => {
  const pretend = bar();
  const screen = createScreen("app", pretend.displays, () => undefined);
  screen.show([text("a", "1"), text("b", "2")]);
  await settle();
  pretend.log.length = 0;
  screen.reset();
  screen.show([text("a", "1"), text("c", "3")]);
  await settle();
  assert.deepEqual(pretend.log, [`draw b@${AWAY_X} a@1 c@1`, "clear b"]);
  screen.close();
});

test("a frame too big for one request loses the old screen in the first one", async () => {
  const pretend = bar();
  const screen = createScreen("app", pretend.displays, () => undefined);
  const many = (prefix: string, n: number) => Array.from({ length: n }, (_v, i) => text(`${prefix}${i}`, String(i)));
  screen.show(many("a", 15));
  await settle();
  pretend.log.length = 0;
  screen.show(many("b", 15));
  await settle();
  const first = pretend.log[0].split(" ").slice(1);
  assert.equal(first.length, 20);
  assert.ok(first.slice(0, 15).every((part) => part.endsWith(`@${AWAY_X}`)), "every old element goes in the first draw");
  assert.deepEqual(pretend.visible(), many("b", 15).map((element) => element.id).sort());
  screen.close();
});

test("a refused draw is tried again after a pause that grows, said once, with the newest frame", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let refuse = true;
    const tries: number[] = [];
    const drawn: string[] = [];
    const errors: unknown[] = [];
    let now = 0;
    const displays: Displays = {
      async DisplayDraw(params) {
        tries.push(now);
        if (refuse) throw new Error("HTTP 409");
        (params.elements ?? []).forEach((element) => drawn.push(String(element.text)));
      },
      async DisplayClear() {
        throw new Error("HTTP 409");
      },
    };
    const screen = createScreen("app", displays, (err) => errors.push(err));
    const wait = async (ms: number) => {
      now += ms;
      mock.timers.tick(ms);
      for (let i = 0; i < 5; i += 1) await Promise.resolve();
    };
    screen.show([text("a", "1")]);
    await wait(0);
    assert.equal(errors.length, 1, "the failed draw is said");
    for (const ms of [500, 1000, 2000, 4000, 8000, 8000]) await wait(ms);
    assert.deepEqual(tries, [0, 500, 1500, 3500, 7500, 15500, 23500], "half a second, doubling, at most eight");
    // The clean start's refused clear is said once too, and nothing after that, however long it goes on.
    assert.equal(errors.length, 2);
    // A newer frame waits for the pause and goes in place of the old one.
    screen.show([text("a", "2")]);
    await wait(0);
    assert.equal(tries.length, 7, "nothing is sent during the pause");
    refuse = false;
    await wait(8000);
    assert.deepEqual(drawn, ["2"]);
    screen.close();
  } finally {
    mock.timers.reset();
  }
});
