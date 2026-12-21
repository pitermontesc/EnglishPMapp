// The app's shared state and actions, for the modules split out of main.js. main.js fills it in at start-up
// (getters for its state, references to its functions), so a module reads app.session or calls app.say()
// without importing main.js, and nothing is copied: the getters always return the current value.
export const app = {};
