# Bug hunt — answer key

Instructor only. The `bug-hunt` branch has exactly these four bugs. Interns should find
each one with DevTools, not by reading the code.

| # | What interns see | Tab that finds it | The bug | The fix |
|---|---|---|---|---|
| 1 | The Work card is grey instead of orange | **Elements**: select the Work card; in Styles, the card's `background` rule is crossed out, beaten by `.grid .card.work` | A more specific selector near the end of `styles.css`: `.grid .card.work { background: #888 }` | Delete that rule |
| 2 | Every card title reads "undefined" | **Console** (no error, so look further) → **Sources**: breakpoint in `createCard()`; hover `activity.titel` → `undefined`, while `activity.title` is `"Work"` | `activity.titel` instead of `activity.title` in `render.js` | Spell it `title` |
| 3 | The tasks panel stays empty, with no error message | **Network**: the tasks request is red, status `404`, URL `https://dummyjson.com/todo?limit=5` | The URL is missing the `s` in `/todos`, and the code skips the `res.ok` check, so the 404 body is used as data and the list is empty | Fix the URL to `/todos`, and check `res.ok` (throw, so the error state shows) |
| 4 | The chosen timeframe resets on reload | **Application** → Local Storage: `prefs` is the text `[object Object]` | `localStorage.setItem('prefs', { timeframe })` without `JSON.stringify` | `localStorage.setItem('prefs', JSON.stringify({ timeframe }))` |

## Talking points

- **Bug 1:** specificity. `.grid .card.work` (0,3,0) beats `.card` (0,1,0). Elements shows
  the loser crossed out, which is the whole clue.
- **Bug 2:** a typo in a property name doesn't throw in JavaScript, it just gives
  `undefined`. That's why the Console is empty, and why a breakpoint is the right tool.
- **Bug 3:** `fetch()` doesn't reject on 404. If nobody checks `res.ok`, the error is
  silent. The Network tab is the only place it shows.
- **Bug 4:** storage only holds strings. The raw value in Application is the truth, and
  `"[object Object]"` is the giveaway.
