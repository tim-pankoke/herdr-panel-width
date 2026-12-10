// The right side panel's width per tab, as decisions only: main.js feeds in
// what each render sees and does the resizing and saving it asks for.

// How long a resize we asked for may take to show in layout(). It shows on
// the next render (about 20 ms); this only matters if it never does.
const SETTLE_MS = 1000;
// Tabs remembered; the ones changed longest ago go first. Closed tabs are
// never pruned by id: a remote machine's tabs leave spaces() while it is away.
export const LIMIT = 200;

// layout() reports sizes as f32 (333.7 comes back as 333.70001220703125).
const same = (a, b) => Math.abs(a - b) < 0.5;
const clamp = (px, min, max) => Math.min(max ?? Infinity, Math.max(min ?? 0, px));

export function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export class PanelWidths {
  // saved: { [tabId]: px }. resize(px) changes the panel; save(widths) keeps them.
  constructor(saved, { resize, save, clock = Date.now }) {
    this.widths = new Map(Object.entries(saved ?? {}).filter(([, px]) => Number.isFinite(px)));
    this.resize = resize;
    this.save = save;
    this.clock = clock;
    this.tab = undefined;
    this.pending = null;
  }

  // One render: the shown tab's id and the panel node from layout().
  see(tab, panel) {
    if (!tab || !panel) return;
    const now = panel.size?.px;

    if (tab !== this.tab) {
      // The first tab seen follows the saved layout click, as the panel's
      // open/closed state does: no resize on start.
      const first = this.tab === undefined;
      const inFlight = this.pending !== null;
      this.tab = tab;
      this.pending = null;
      const want = this.widths.get(tab);
      if (!first && want !== undefined) {
        const px = clamp(want, panel.min, panel.max);
        // A resize for the tab just left may still land: ask again even when
        // the width already looks right, so the last request wins.
        if (inFlight || typeof now !== "number" || !same(px, now)) {
          this.pending = { px, until: this.clock() + SETTLE_MS };
          this.resize(px);
          return;
        }
      }
      // No width yet: the tab keeps the current one, and has it from now on.
    }

    // Until our resize shows, the width on screen is the last tab's: keep it out.
    if (this.pending) {
      if (typeof now === "number" && !same(now, this.pending.px) && this.clock() < this.pending.until) return;
      this.pending = null;
    }

    // A hidden panel can't be dragged; what it holds was set for it.
    if (panel.hidden || typeof now !== "number") return;
    const had = this.widths.get(tab);
    if (had !== undefined && same(had, now)) return;
    this.widths.delete(tab);
    this.widths.set(tab, now);
    for (const old of this.widths.keys()) {
      if (this.widths.size <= LIMIT) break;
      this.widths.delete(old);
    }
    this.save(Object.fromEntries(this.widths));
  }
}
