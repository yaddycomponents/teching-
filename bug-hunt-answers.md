# Bug hunt — answer key

Instructor only. The `bug-hunt` branch has exactly these four bugs. Interns should find
each one with DevTools, not by reading the code.

| # | What interns see | Tab that finds it | The bug | The fix |
|---|---|---|---|---|
| 1 | The Work card is grey instead of dark like the others | **Elements**: select the Work card; in Styles, `.card { background: var(--surface) }` is crossed out, beaten by `.grid .card.work` | A more specific selector near the end of `styles.css`: `.grid .card.work { background: #888 }` | Delete that rule |
| 2 | Every card title reads "undefined" | **Console** shows nothing for this one, so → **Sources**: breakpoint in `createCard()` in `render.js`; hover `activity.titel` → `undefined`, while `activity.title` is `"Work"` | `` `${activity.titel}` `` instead of `activity.title` | Spell it `title` |
| 3 | The tasks panel stays empty, with no error message on the page | **Network**: the tasks request is red, status `404`, URL `https://dummyjson.com/tods?limit=5`. The Console shows the 404 and `Unexpected token '<' … is not valid JSON`: the "data" was a 404 HTML page | The URL is missing the `o` in `/todos`, and `fetchTodos()` calls `fetch()` directly and skips the `res.ok` check | Fix the URL to `/todos`, and use `request()` (or check `res.ok`) so a failure throws a clear error |
| 4 | The chosen timeframe resets on reload | **Application** → Local Storage: `prefs` is the text `[object Object]` | `localStorage.setItem('prefs', { timeframe })` without `JSON.stringify` | `localStorage.setItem('prefs', JSON.stringify({ timeframe }))` |

## Talking points

- **Bug 1:** specificity. `.grid .card.work` (0,3,0) beats `.card` (0,1,0). Elements shows
  the loser crossed out, which is the whole clue.
- **Bug 2:** a typo in a property name doesn't throw in JavaScript, it just gives
  `undefined`. That's why the Console is empty, and why a breakpoint is the right tool.
  Bonus: `textContent = undefined` would show an empty title (the DOM treats it like
  `null`); the template literal turns it into the text "undefined".
- **Bug 3:** `fetch()` doesn't reject on 404. With no `res.ok` check, the code tries to
  read the 404 page as JSON and the panel just stays empty. The Network tab shows the
  real cause; the Console's JSON error is only the symptom. (The spec's original typo,
  `/todo`, doesn't work: DummyJSON accepts it as an alias of `/todos`.)
- **Bug 4:** storage only holds strings. The raw value in Application is the truth, and
  `"[object Object]"` is the giveaway. Reading it back fails quietly because
  `loadSavedTimeframe()` catches the `JSON.parse` error and falls back to weekly.
