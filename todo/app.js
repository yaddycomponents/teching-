// The todo app: create, read, update and delete, each one a request to the server.
// The page is never rebuilt. Each change makes one small DOM write: append an <li>,
// toggle a class, set textContent, remove an <li>. Watch them in DevTools.
import { api } from './api.js';

const list = document.querySelector('#todo-list');
const form = document.querySelector('#new-todo');
const input = form.elements.title;
const counter = document.querySelector('#counter');
const status = document.querySelector('#status');
const template = document.querySelector('#todo-template');

const todos = new Map(); // id → the todo as the server last sent it
const items = new Map(); // id → its <li>, kept even while it's out of the page
let filter = 'all'; // all, active or done
let hideWith = 'display'; // display, visibility, opacity or remove

// ── read ─────────────────────────────────────────────────

// Ask the server for every todo, then build one <li> each.
async function loadTodos() {
  setStatus('Loading…');
  try {
    const all = await api.list();
    all.forEach((todo) => todos.set(todo.id, todo));
    const lis = all.map(createItem);
    list.append(...lis);
    lis.forEach(applyFilter);
    setStatus('');
  } catch (error) {
    setStatus(`Couldn't load your todos: ${error.message}`, true);
  }
  updateCounter();
}

// One <li> for one todo, cloned from the <template> in todo.html.
function createItem(todo) {
  const li = template.content.firstElementChild.cloneNode(true);
  li.dataset.id = todo.id;
  li.classList.toggle('is-done', todo.done);
  li.querySelector('.todo__check').checked = todo.done;
  li.querySelector('.todo__title').textContent = todo.title;
  items.set(todo.id, li);
  return li;
}

// ── create ───────────────────────────────────────────────

// Send the new title; when the server answers 201, add its <li> at the end.
async function handleSubmit(event) {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  input.disabled = true;
  setStatus('Saving…');
  try {
    const todo = await api.create(title);
    todos.set(todo.id, todo);
    const li = createItem(todo);
    list.append(li);
    applyFilter(li);
    input.value = '';
    setStatus('');
  } catch (error) {
    setStatus(`Couldn't add it: ${error.message}`, true);
  }
  input.disabled = false;
  input.focus();
  updateCounter();
}

// ── update ───────────────────────────────────────────────

// Tick or untick: PATCH { done }, then toggle the class. Undo the tick if it fails.
async function toggleDone(li, checkbox) {
  const id = Number(li.dataset.id);
  checkbox.disabled = true;
  try {
    const todo = await api.update(id, { done: checkbox.checked });
    todos.set(id, todo);
    li.classList.toggle('is-done', todo.done);
    applyFilter(li);
  } catch (error) {
    checkbox.checked = !checkbox.checked;
    setStatus(`Couldn't save that: ${error.message}`, true);
  }
  checkbox.disabled = false;
  updateCounter();
}

// Swap the title for a text field. Enter saves, Escape cancels.
function startEditing(li) {
  const title = li.querySelector('.todo__title');
  const field = Object.assign(document.createElement('input'), { className: 'todo__edit', value: title.textContent });
  field.setAttribute('aria-label', 'Edit todo');
  title.replaceWith(field);
  field.focus();
  field.select();

  const finish = async (save) => {
    field.removeEventListener('blur', onBlur);
    const value = field.value.trim();
    if (save && value && value !== title.textContent) {
      field.disabled = true;
      try {
        const todo = await api.update(Number(li.dataset.id), { title: value });
        todos.set(todo.id, todo);
        title.textContent = todo.title;
      } catch (error) {
        setStatus(`Couldn't rename it: ${error.message}`, true);
      }
    }
    field.replaceWith(title);
  };
  const onBlur = () => finish(true);
  field.addEventListener('blur', onBlur);
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
  });
}

// ── delete ───────────────────────────────────────────────

// DELETE it; when the server answers 204, take the <li> out of the page.
async function deleteTodo(li) {
  const id = Number(li.dataset.id);
  li.classList.add('is-busy');
  try {
    await api.remove(id);
    li.remove();
    todos.delete(id);
    items.delete(id);
  } catch (error) {
    li.classList.remove('is-busy');
    setStatus(`Couldn't delete it: ${error.message}`, true);
  }
  updateCounter();
}

// ── hiding: the filter ───────────────────────────────────

// Show or hide one <li> for the current filter, in the current way of hiding.
function applyFilter(li) {
  const todo = todos.get(Number(li.dataset.id));
  const hide = (filter === 'active' && todo.done) || (filter === 'done' && !todo.done);

  setStyle(li, 'display', hide && hideWith === 'display' ? 'none' : '');
  setStyle(li, 'visibility', hide && hideWith === 'visibility' ? 'hidden' : '');
  setStyle(li, 'opacity', hide && hideWith === 'opacity' ? '0' : '');
  if (hideWith === 'remove' && hide) li.remove();
  else if (!li.isConnected) putBack(li);
}

// Only write a style when it changes, so DevTools shows real changes only.
function setStyle(li, property, value) {
  if (li.style[property] !== value) li.style[property] = value;
}

// Put a removed <li> back in its place: before the next todo that's in the page.
function putBack(li) {
  const ids = [...items.keys()];
  const after = ids.slice(ids.indexOf(Number(li.dataset.id)) + 1);
  const next = after.map((id) => items.get(id)).find((item) => item.isConnected);
  list.insertBefore(li, next ?? null);
}

// All, Active or Done.
function setFilter(value) {
  filter = value;
  document.querySelectorAll('[data-filter]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
  items.forEach(applyFilter);
}

// Called by the DevTools dock: switch how hidden todos are hidden.
export function setHideMethod(value) {
  hideWith = value;
  items.forEach(applyFilter);
}

export function getFilter() {
  return filter;
}

// ── small things ─────────────────────────────────────────

function updateCounter() {
  const left = [...todos.values()].filter((todo) => !todo.done).length;
  counter.textContent = `${left} ${left === 1 ? 'item' : 'items'} left`;
}

function setStatus(text, isError = false) {
  status.textContent = text;
  status.classList.toggle('is-error', isError);
}

// One listener on the list handles every todo, even ones added later.
function handleListClick(event) {
  const li = event.target.closest('.todo');
  if (!li || li.classList.contains('is-busy')) return;
  if (event.target.closest('.todo__delete')) deleteTodo(li);
  if (event.target.closest('.todo__rename')) startEditing(li);
}

function handleListChange(event) {
  if (event.target.matches('.todo__check')) toggleDone(event.target.closest('.todo'), event.target);
}

form.addEventListener('submit', handleSubmit);
list.addEventListener('click', handleListClick);
list.addEventListener('change', handleListChange);
list.addEventListener('dblclick', (event) => {
  const li = event.target.closest('.todo');
  if (li && event.target.closest('.todo__title')) startEditing(li);
});
document.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => setFilter(button.dataset.filter)));

loadTodos();
