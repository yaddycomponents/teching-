# Day 1 notes

Copy this file to `NOTES.md` and answer under each question. Short answers are fine:
one or two sentences, in your own words. Where a question says "look", write what you
actually saw, not what you expected.

Name:

---

## Part 1 — How a page gets to your screen

1. Open the app with the dock on and pick **load_timeline**. Which step took the longest?
   Now open the deployed URL and look again. What changed, and why?
2. Open **where_it_runs**. Which computer runs `app.js`: the server or your laptop?
   Give one thing on the page that proves it.
3. In `demos/blocking-script.html`, what is the difference between the normal mode and
   `?mode=defer`? Which `DOMContentLoaded` time was bigger?
4. List the steps between "the HTML arrived" and "pixels on the screen", in order.
   (`demos/rendering-pipeline.html` helps.) Why does the render tree leave out an
   element with `display: none`?

## Part 2 — DevTools

1. In **Elements**, a CSS rule is shown ~~crossed out~~. What does that mean, and how do
   you find the rule that won?
2. What can a breakpoint in **Sources** show you that `console.log` can't?
3. In **Network**, a request shows status `404`. Did `fetch()` throw an error? How do you know?
4. In **Application → Local Storage**, what type is every value? What happens if you
   save an object without `JSON.stringify`?

## Part 3 — Build it

No questions: this part is the code. Commit your work.

## Part 4 — Talking to servers

1. `fetch()` resolved, but the server answered `500`. Why does `fetchActivities()` in
   `js/api.js` check `res.ok` instead of trusting `fetch()`?
2. Before you click the button in `demos/event-loop.html`, write down the order you
   expect `1 sync`, `2 sync`, `3 microtask` and `4 timeout` to print. Were you right?
   Why does the microtask beat the timeout?
3. Add a task, then toggle it, with the Network tab open. Why is there no `PUT` request?
   What would happen if we sent one?
4. In `demos/cors.html`, the request to example.com fails. Who blocked it: the server,
   the browser, or our code? Where did you see the reason?
5. Why does the tasks panel have three extra states (loading, empty, error) and not
   just the list?

## Part 5 — Storage and rendering

1. Pick Monthly, then refresh. Then type an unfinished task, refresh, and open the app
   in a new tab. Which survived where? Explain with localStorage vs sessionStorage.
2. Why do we keep the login token in a variable and not in localStorage?
   What do we lose by doing that?
3. In **dom_changes**, switch between *batched* and *naive* and change the timeframe.
   How many DOM writes did each one make? Why does the number matter?
4. In `demos/repaint.html`, turn on DevTools → Rendering → Paint flashing. What did
   *Layout thrash* do that *Update all at once* didn't?

## React in one line

After seeing the same dashboard in `react-demo/`: in one sentence, what does React do
for you that `render()` and `replaceChildren()` did by hand?
