import { announce } from './bus.js';

// Everything the screen shows comes from this one object.
let state = {
  user: { name: 'Jeremy Robson' },
  status: 'loading', // 'loading' | 'ready' | 'error'
  timeframe: 'weekly',
  activities: [],
  editingId: null, // the activity whose hours are being edited, if any
  formErrors: {}, // problems with the "Add activity" form, by field name

  tasks: [],
  tasksStatus: 'loading', // 'loading' | 'ready' | 'error'
  tasksError: '',
  busyTaskIds: [], // tasks waiting for the server to answer
  isAddingTask: false,
  taskNotice: '', // a one-line message under the list, e.g. a failed toggle

  weather: { status: 'loading', temperature: null, label: '', time: '', error: '' },
  session: { status: 'out', firstName: '', image: '', error: '' }, // the token is NOT here: see app.js
};

// Return the current state. Treat it as read-only: change it with setState().
export function getState() {
  return state;
}

// Replace some keys of the state, then announce which keys changed and why.
export function setState(changes, reason = 'update') {
  const previous = state;
  state = { ...state, ...changes };
  const changedKeys = Object.keys(changes).filter((key) => previous[key] !== state[key]);
  announce('state:change', { reason, changedKeys, state });
}
