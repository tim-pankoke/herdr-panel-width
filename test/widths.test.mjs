// Drives PanelWidths the way Herdr does, as measured with a probe mod in
// herdr-app 0.1.21: every tab switch, space switch and layout click renders
// once; a command run during a render is applied after it and renders again;
// layout() reports the panel's px unclamped, as f32.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PanelWidths, LIMIT } from "../mods/panel-width/widths.js";

function herdr({ tab = "A", px = 368, hidden = false, saved = {} } = {}) {
  const h = { tab, px, hidden, queue: [], resizes: [], saves: [], t: 0 };
  h.widths = new PanelWidths(saved, {
    resize: px => { h.resizes.push(px); h.queue.push(() => { h.px = Math.fround(px); }); },
    save: widths => h.saves.push(widths),
    clock: () => h.t,
  });
  h.panel = () => ({ id: "panel", min: 280, max: 900, ...(h.hidden ? { hidden: true } : {}), size: { px: h.px } });
  h.render = () => h.widths.see(h.tab, h.panel());
  // Apply queued commands one at a time, rendering after each.
  h.settle = () => { while (h.queue.length) { h.queue.shift()(); h.render(); } };
  h.switchTo = tab => { h.tab = tab; h.render(); };
  h.drag = (...steps) => { for (const px of steps) { h.px = px; h.render(); } };
  h.stored = () => h.saves.at(-1) ?? saved;
  return h;
}

test("first render keeps the layout's saved width and takes it for the tab", () => {
  const h = herdr({ tab: "A", px: 500, saved: { A: 300 } });
  h.render();
  assert.deepEqual(h.resizes, []);
  assert.deepEqual(h.stored(), { A: 500 });
});

test("switching tabs restores each tab's width without saving the old one for it", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("B");
  assert.deepEqual(h.resizes, [700]);
  h.settle();
  assert.equal(h.px, 700);
  h.switchTo("A");
  h.settle();
  assert.equal(h.px, 300);
  assert.deepEqual(h.resizes, [700, 300]);
  assert.deepEqual(h.saves, []);
});

test("dragging saves the width for the shown tab only", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 700 } });
  h.render();
  h.drag(310, 340, 420);
  assert.deepEqual(h.stored(), { B: 700, A: 420 });
  h.switchTo("B");
  h.settle();
  h.drag(650);
  assert.deepEqual(h.stored(), { A: 420, B: 650 });
  h.switchTo("A");
  h.settle();
  assert.equal(h.px, 420);
});

test("A to B to A before B's resize lands ends on A's width", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("B");
  h.switchTo("A"); // the panel still shows 300, but 700 is on its way
  assert.deepEqual(h.resizes, [700, 300]);
  h.settle();
  assert.equal(h.px, 300);
  assert.deepEqual(h.saves, []);
});

test("both queued resizes applied together, then one render", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("B");
  h.switchTo("A");
  while (h.queue.length) h.queue.shift()();
  h.render();
  assert.equal(h.px, 300);
  assert.deepEqual(h.saves, []);
});

test("a hidden panel follows the tab but never saves", () => {
  const h = herdr({ tab: "A", px: 300, hidden: true, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("B");
  h.settle();
  assert.equal(h.px, 700);
  h.px = 555; h.render(); // whoever resized a hidden panel, it wasn't a drag
  assert.deepEqual(h.saves, []);
  h.switchTo("A");
  h.settle();
  assert.equal(h.px, 300);
});

test("a space switch: the panel opens a render later, and the old width is never saved", () => {
  // Space 2's tab X is wider and its panel was closed; sheet-tabs hides it a render after the switch.
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, X: 600 } });
  h.render();
  h.switchTo("X");
  h.queue.push(() => { h.hidden = true; });
  h.settle();
  assert.equal(h.px, 600);
  // Back: sheet-tabs' show lands before our resize, so one render shows the panel at X's width.
  h.tab = "A";
  h.queue.push(() => { h.hidden = false; });
  h.render();
  assert.equal(h.queue.length, 2); // [show, resize to 300]
  h.settle();
  assert.equal(h.px, 300);
  assert.deepEqual(h.saves, []);
});

test("a tab without a width keeps the current one and has it from then on", () => {
  const h = herdr({ tab: "B", px: 700, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("C");
  assert.deepEqual(h.resizes, []);
  assert.deepEqual(h.stored(), { A: 300, B: 700, C: 700 });
  h.switchTo("A");
  h.settle();
  h.switchTo("C");
  h.settle();
  assert.equal(h.px, 700);
});

test("a new tab opened while the panel is hidden gets a width once it is shown", () => {
  const h = herdr({ tab: "A", px: 300, hidden: true, saved: { A: 300 } });
  h.render();
  h.switchTo("C");
  assert.deepEqual(h.saves, []);
  h.hidden = false; h.render();
  assert.deepEqual(h.stored(), { A: 300, C: 300 });
});

test("a resize that never shows up stops being waited for after a second", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 700 } });
  h.render();
  h.switchTo("B");
  h.queue.length = 0; // lost
  h.t += 500; h.render();
  assert.deepEqual(h.saves, []);
  h.t += 600; h.render();
  assert.deepEqual(h.stored(), { A: 300, B: 300 });
});

test("restored widths are kept within the panel's min and max", () => {
  const h = herdr({ tab: "A", px: 300, saved: { A: 300, B: 1200, C: 100 } });
  h.render();
  h.switchTo("B");
  h.settle();
  h.switchTo("C");
  h.settle();
  assert.deepEqual(h.resizes, [900, 280]);
});

test("f32 sizes from layout() count as equal", () => {
  const h = herdr({ tab: "B", px: Math.fround(333.7), saved: { A: 333.70001220703125 } });
  h.render();
  h.switchTo("A");
  assert.deepEqual(h.resizes, []);
});

test(`keeps at most ${LIMIT} tabs, dropping those changed longest ago`, () => {
  const saved = Object.fromEntries(Array.from({ length: LIMIT }, (_, i) => [`t${i}`, 300]));
  const h = herdr({ tab: "t0", px: 350, saved });
  h.render(); // t0 changed: now the most recent
  h.switchTo("new");
  const stored = h.stored();
  assert.equal(Object.keys(stored).length, LIMIT);
  assert.equal(stored.t0, 350);
  assert.equal(stored.new, 350);
  assert.equal(stored.t1, undefined);
});

test("ignores renders without a tab or a panel, and bad saved values", () => {
  const h = herdr({ saved: { A: "wide", B: null, C: 300 } });
  h.widths.see(undefined, h.panel());
  h.widths.see("A", null);
  assert.deepEqual([...h.widths.widths], [["C", 300]]);
  assert.deepEqual(h.saves, []);
});
