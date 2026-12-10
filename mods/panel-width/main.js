import { View, div } from "gpui-kit";
import { spaces, layout, run, checking } from "herdr";
import { PanelWidths, findNode } from "./widths.js";

// Gives the right side panel (Files / Changes) its own width in each tab.
// It draws nothing: the layout puts it in the sheet's right margin so it
// renders whenever the shown tab or the layout's clicks change.

const PANEL = "panel";
const KEY = "panelWidths";
// A drag renders every frame: write the store once it rests.
const SAVE_DELAY = 300;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved;
  } catch {}
  return {};
}

export default class PanelWidth extends View {
  init() {
    if (checking()) return;
    this.unsaved = null;
    this.saving = null;
    this.widths = new PanelWidths(load(), {
      resize: px => run("layout.resize", { id: PANEL, px }),
      save: widths => { this.unsaved = widths; },
    });
  }

  flush() {
    if (!this.unsaved) return;
    localStorage.setItem(KEY, JSON.stringify(this.unsaved));
    this.unsaved = null;
  }

  render(cx) {
    if (this.widths) {
      const tab = spaces().find(s => s.active)?.tabs.find(t => t.active)?.id;
      this.widths.see(tab, findNode(layout(), PANEL));
      if (this.unsaved && !this.saving) {
        this.saving = cx.timer.after(SAVE_DELAY, () => {
          this.saving = null;
          this.flush();
        });
      }
    }
    return div();
  }

  async close() {
    this.flush();
  }
}
