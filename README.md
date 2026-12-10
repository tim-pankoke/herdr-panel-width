# Herdr: side panel per tab

Makes the Herdr app's right side panel (Files / Changes) remember its state
per tab: whether it is open, which panel, and its width. Switch to a tab and
the panel goes back to how you left it there; open, close or drag it and that
tab keeps the change.

![Three tabs: tests with the panel closed, code with Files narrow, docs with Changes wide; switching tabs brings each back](demo.gif)

Built against herdr-app 0.1.21. Two parts:

- `mods/panel-width/`: its own mod, for the width.
- `mods/my-sheet-tabs/`: a clone of Herdr's `sheet-tabs` tab row, changed to
  remember the panel per tab instead of per space. A separate mod can't do
  this part: `sheet-tabs` restores the panel per space on every space switch,
  so jumping to another space's tab (an agent in the sidebar, a toast) would
  have two mods showing and hiding the panel in the same frame. The change is
  in `patches/my-sheet-tabs-panel-per-tab.patch`; the clone no longer gets
  Herdr's fixes to `sheet-tabs`. It is Herdr's code, under Herdr's Apache-2.0
  license (`mods/my-sheet-tabs/LICENSE`).

## Install

1. Clone the main layout (shipped layouts are read-only):
   `herdr-app do layout.clone '{"name":"main","as":"my-main"}'`
2. Copy the width mod: `cp -R mods/panel-width ~/.config/herdr-app/mods/`
3. Clone the tab row and apply the change:

   ```sh
   herdr-app do mod.clone '{"name":"sheet-tabs","as":"my-sheet-tabs"}'
   (cd ~/.config/herdr-app/mods/my-sheet-tabs && patch -p1 < "$OLDPWD/patches/my-sheet-tabs-panel-per-tab.patch")
   ```
4. In `~/.config/herdr-app/layouts/my-main.json`:
   - the `tabs` block: `"content": { "mod": "my-sheet-tabs" }`
   - the empty `sheet-right-margin` row gets the width mod as its only child.
     It draws nothing, and the margin stays 8 px:

     ```json
     "children": [
       { "id": "panel-width", "type": "block", "content": { "mod": "panel-width" } }
     ],
     ```
5. `herdr-app check` both mod folders, then `herdr-app status` (no errors).

To pick up a newer `sheet-tabs`: delete `mods/my-sheet-tabs`, clone again and
apply the patch (step 3). If it no longer applies, redo the change by hand:
`syncPanel` / `savePanel` / `choosePanel` keyed by the active tab's id.

## Behaviour

- Each tab keeps its panel (`files`, `changes` or closed) in my-sheet-tabs'
  `localStorage` (`tabPanels`) and its width in panel-width's
  (`panelWidths`). Each keeps at most 200 tabs; the ones changed longest ago
  go first.
- After a start or layout switch, the panel stays as the layout's saved
  clicks have it, and the shown tab takes that.
- A tab with nothing saved keeps what is shown and has it from then on.
- A tab switch with the panel closed still resizes it; no width is saved
  while it is closed.
- Both act from `render()`, so the change lands about 10 ms after the switch
  (at most one frame of the previous tab's panel).

## Tests

`node --test test/*.test.mjs`. `widths.test.mjs` drives `widths.js`, the
width decisions without Herdr. `tab-panels.test.mjs` loads the real
`my-sheet-tabs/main.js` with stub `herdr` / `gpui-kit` / `gpui-base` modules
(`test/stubs/`) and drives its `syncPanel`. Both follow how herdr-app 0.1.21
renders, as measured with a probe mod: one render per tab, space or
layout-click change, commands run during a render apply after it, and
`layout()` reports sizes unclamped as f32.
