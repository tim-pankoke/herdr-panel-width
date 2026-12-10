// Loads the real my-sheet-tabs/main.js with stub `herdr` / `gpui-kit` /
// `gpui-base` modules and drives its syncPanel the way Herdr renders: every
// tab switch renders once, commands run during a render apply after it, and
// each applied batch renders again.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const stubs = Object.fromEntries(["herdr", "gpui-kit", "gpui-base"].map(name => [name, new URL(`./stubs/${name}.mjs`, import.meta.url).href]));
registerHooks({
  resolve: (specifier, context, next) => specifier in stubs ? { url: stubs[specifier], shortCircuit: true } : next(specifier, context),
});
globalThis.localStorage = {
  data: new Map(),
  getItem(key) { return this.data.get(key) ?? null; },
  setItem(key, value) { this.data.set(key, String(value)); },
};
const { default: Tabs } = await import("../mods/my-sheet-tabs/main.js");
const { calls } = await import("herdr");

const stored = () => JSON.parse(localStorage.getItem("tabPanels") ?? "{}");

function herdr({ tab = "A", panel = null, saved, enabled = ["files", "changes"] } = {}) {
  if (saved) localStorage.setItem("tabPanels", JSON.stringify(saved));
  const h = { tab, hidden: panel === null, active: panel ?? "files", row: new Tabs() };
  const cx = { timer: { after: () => ({ cancel() {} }) }, notify() {} };
  h.render = () => h.row.syncPanel(h.tab, { id: "panel", ...(h.hidden ? { hidden: true } : {}), size: { px: 368 } },
    { id: "panel-body", active: h.active }, enabled, cx);
  h.apply = () => {
    for (const [name, args] of calls.splice(0)) {
      if (name === "layout.select") h.active = args.child;
      else if (name === "layout.show") h.hidden = false;
      else if (name === "layout.hide") h.hidden = true;
    }
  };
  h.settle = () => { if (calls.length) { h.apply(); h.render(); } };
  h.switchTo = tab => { h.tab = tab; h.render(); };
  h.shown = () => h.hidden ? null : h.active;
  // The person opening or closing it, as the Files / Changes buttons do.
  h.choose = value => { h.row.choosePanel(h.tab, value, cx); h.settle(); };
  return h;
}

beforeEach(() => { localStorage.data.clear(); calls.length = 0; });

test("first render keeps what the layout shows and takes it for the tab", () => {
  const h = herdr({ tab: "A", panel: "files", saved: { A: null } });
  h.render();
  assert.deepEqual(calls, []);
  assert.deepEqual(stored(), { A: "files" });
});

test("each tab gets back the panel it had, open or closed", () => {
  const h = herdr({ tab: "A", panel: null });
  h.render();
  h.choose("files");
  h.switchTo("B"); h.settle();
  h.choose(null);
  h.switchTo("C"); h.settle();
  h.choose("changes");
  assert.deepEqual(stored(), { A: "files", B: null, C: "changes" });
  h.switchTo("A"); h.settle();
  assert.equal(h.shown(), "files");
  h.switchTo("B"); h.settle();
  assert.equal(h.shown(), null);
  h.switchTo("C"); h.settle();
  assert.equal(h.shown(), "changes");
  assert.deepEqual(stored(), { A: "files", B: null, C: "changes" });
});

test("a tab in another space is the same: its own panel, not its space's", () => {
  // X was the active tab when its space was left; Y is jumped to from an agent.
  const h = herdr({ tab: "A", panel: null, saved: { A: null, X: "changes", Y: "files" } });
  h.render();
  h.switchTo("Y"); h.settle();
  assert.equal(h.shown(), "files");
});

test("a tab with nothing saved keeps what is shown and has it from then on", () => {
  const h = herdr({ tab: "A", panel: "files", saved: { A: "files" } });
  h.render();
  h.switchTo("N");
  assert.deepEqual(calls, []);
  assert.equal(stored().N, "files");
});

test("A to B to A before B's restore lands ends on A's panel", () => {
  const h = herdr({ tab: "A", panel: null, saved: { A: null, B: "files" } });
  h.render();
  h.switchTo("B"); // select + show on their way
  h.switchTo("A"); // still closed on screen, but it won't be
  h.settle();
  assert.equal(h.shown(), null);
  assert.deepEqual(stored(), { A: null, B: "files" });
});

test("a choice for a panel this composition lacks is kept, and the panel closes", () => {
  const h = herdr({ tab: "A", panel: "files", saved: { A: "files", B: "changes" }, enabled: ["files"] });
  h.render();
  h.switchTo("B"); h.settle();
  assert.equal(h.shown(), null);
  assert.equal(stored().B, "changes");
});

test("keeps at most 200 tabs, dropping those changed longest ago", () => {
  const saved = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`t${i}`, null]));
  const h = herdr({ tab: "t0", panel: "files", saved });
  h.render(); // t0 changed: now the most recent
  h.switchTo("new");
  const ids = Object.keys(stored());
  assert.equal(ids.length, 200);
  assert.ok(ids.includes("t0") && ids.includes("new") && !ids.includes("t1"));
});
