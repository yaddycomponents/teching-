# Day 1 notes — model answers

These are the instructor's answers to `NOTES.template.md`. Interns' answers will be
shorter and in their own words; look for the idea, not the wording.

---

## Part 1 — How a page gets to your screen

1. **Longest step.** On Live Server most steps are under a few ms: DNS and connect are
   ~0 because the server is on the same laptop. The biggest bars are usually the files
   (fonts from Google, `data.json`) and parsing. On the deployed URL, DNS, connect (with
   TLS) and TTFB grow to tens or hundreds of ms, because the request now crosses a real
   network to a real server.
2. **Who runs `app.js`.** The laptop. The server only sent the file. Proof: the
   *JS frames run on this laptop* counter keeps ticking, the browser column shows *this*
   laptop's CPU cores and screen size, and the server's `server` header shows a plain
   file server (`SimpleHTTP` or Live Server), not something that runs our code.
3. **Blocking vs `defer`.** A normal `<script src>` stops the HTML parser until it has
   downloaded and run, so content below it appears ~3 s late and `DOMContentLoaded`
   waits ~3 s. With `defer` the parser keeps going, all content appears at once, and the
   script runs after parsing. `DOMContentLoaded` was bigger in the normal mode (the
   deferred script still runs before `DOMContentLoaded`, but the page is already visible).
4. **Pipeline.** HTML → DOM, CSS → CSSOM, DOM + CSSOM → render tree, layout (sizes and
   positions), paint (pixels into layers), composite (layers onto the screen). The render
   tree only holds what will be drawn; `display: none` means "draw nothing", so it is in
   the DOM but not in the render tree.

## Part 2 — DevTools

1. **Crossed-out rule.** Another rule for the same property won: it is more specific, or
   later with the same specificity, or `!important`. Look for the same property higher up
   in the Styles pane (not crossed out), or use the **Computed** tab and expand the
   property to see which rule set it.
2. **Breakpoint vs `console.log`.** A breakpoint pauses the code, so you can see every
   variable in scope at that moment, step line by line, and see the call stack, without
   guessing in advance what to log or editing the code.
3. **`404` and `fetch()`.** No. `fetch()` only rejects when there is no response at all
   (offline, DNS, CORS). A 404 is a response, so `fetch()` resolves; `res.ok` is `false`.
   The Console shows no thrown error from `fetch()` itself; the Network row is red.
4. **Storage types.** Every value is a string. Saving an object calls its `toString()`,
   so it is stored as the text `"[object Object]"` and the data is gone. Use
   `JSON.stringify` to save and `JSON.parse` to read.

## Part 4 — Talking to servers

1. **`res.ok`.** Because `fetch()` treats any answer, even `500`, as success. If we
   didn't check `res.ok`, we'd try to use an error page as data. `request()` throws
   `Request failed: 500` so every caller can show an error state.
2. **Event loop order.** `1 sync`, `2 sync`, `3 microtask`, `4 timeout`. Synchronous code
   runs to the end first. Then the browser empties the **microtask** queue (promise
   callbacks) before it takes the next **task** (the timeout). That's also why `await`
   doesn't freeze the page: the function pauses, the stack empties, and the browser keeps
   handling clicks and painting until the promise settles.
3. **No `PUT` for added tasks.** DummyJSON only *pretends* to save: a todo made with
   `POST /todos/add` never exists on the server. A `PUT` or `DELETE` on its id would come
   back `404`. So we tag those todos `isLocal: true` and change them in state only.
4. **Who blocked CORS.** The browser. The request reached example.com and an answer came
   back, but it had no `Access-Control-Allow-Origin` header for our origin, so the browser
   refused to hand the answer to our JavaScript. The reason is in the Console (red CORS
   message); our code only saw a `TypeError: Failed to fetch`.
5. **Three extra states.** Because a network request has more outcomes than "here's the
   data": it takes time (loading), it can succeed with nothing (empty) or fail (error).
   Without them the user sees a blank panel and can't tell which happened, or retry.

## Part 5 — Storage and rendering

1. **What survived.** The timeframe (localStorage) survived the refresh **and** the new
   tab: localStorage is shared by every tab of the site and lasts until cleared. The task
   draft (sessionStorage) survived the refresh but not the new tab: sessionStorage belongs
   to one tab. (Duplicating a tab copies it; opening a new one doesn't.)
2. **Token in memory.** Anything in localStorage can be read by any script on the page,
   including one an attacker injects (XSS), and it stays after the tab closes. A variable
   disappears with the page. We lose the login on every refresh. Real apps keep the token
   in an `httpOnly` cookie, which JavaScript can't read at all.
3. **DOM writes.** Batched: **1** write (`replaceChildren` swaps all 6 cards at once).
   Naive: **7** writes (one to empty the grid, then one per card). Every write is a change
   the browser has to process; spread across many writes (especially mixed with reads),
   it can mean extra style, layout and paint work.
4. **Layout thrash.** It read `offsetHeight` right after each write, which forced the
   browser to recalculate layout immediately, once per box, instead of once at the end.
   *Update all at once* wrote everything first and let the browser lay out and paint once.

## React in one line

React works out the smallest DOM changes from your state for you: you describe what the
UI should look like, and it does the `render()` + `replaceChildren()` work (and keeps
focus and input values) without you writing it.
