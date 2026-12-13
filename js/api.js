// Talks to the server. No DOM code here: it only fetches data and returns it.

// Load the activities from data.json, next to index.html.
export async function fetchActivities() {
  const res = await fetch('data.json');
  // fetch() does NOT fail on a 404 or a 500, so check the status yourself.
  if (!res.ok) {
    throw new Error(`Request failed: ${res.status}`);
  }
  return res.json();
}

// Load today's five tasks.
export async function fetchTodos() {
  const res = await fetch('https://dummyjson.com/tods?limit=5');
  const data = await res.json();
  return data.todos;
}
