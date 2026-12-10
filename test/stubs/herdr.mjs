// Just enough of the `herdr` module to load the tab row; commands are recorded.
export const calls = [];
export const run = (name, args) => { calls.push([name, args]); return null; };
export const checking = () => false;
const none = () => null;
export const spaces = () => [], panes = () => [], theme = () => ({}), settings = () => ({ zoom: 1 }), layoutOptions = () => ({});
export const openOverlay = none, closeOverlay = none, props = none, window = none, shared = none, setShared = none, layout = none;
