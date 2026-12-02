// The app's announcement channel.
// App modules dispatch events here; the teaching layer (js/teach/) listens.
// It works like DevTools: the app doesn't know anyone is watching.
export const bus = new EventTarget();

// Announce that something happened, with details any listener might want.
export function announce(type, detail = {}) {
  bus.dispatchEvent(new CustomEvent(type, { detail }));
}
