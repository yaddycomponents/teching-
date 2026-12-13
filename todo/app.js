// Todos: read, add, tick and delete. Each one is a request to the server,
// then one small change to the page. The page is never rebuilt.
import { api } from './api.js'; // a pretend server that runs inside this page

const list = document.querySelector('#todo-list');
const form = document.querySelector('#new-todo');
const counter = document.querySelector('#counter');
const template = document.querySelector('#todo-template');

let filter = 'all'; // all, active or done

// READ: ask the server for every todo, then add one <li> each.
async function loadTodos() {
  const todos = await api.list();
  todos.forEach(addItem);
  updateCounter();
}

// Copy the <template> from todo.html, fill it in, and add it to the list.
function addItem(todo) {
  const li = template.content.firstElementChild.cloneNode(true);
  li.dataset.id = todo.id;
  li.querySelector('.todo__title').textContent = todo.title;
  li.querySelector('.todo__check').checked = todo.done;
  li.classList.toggle('is-done', todo.done);
  list.append(li);
  applyFilter(li);
}

// CREATE: send the new title, then add the todo the server sends back.
async function handleSubmit(event) {
  event.preventDefault();
  const title = form.elements.title.value.trim();
  if (!title) return;
  const todo = await api.create(title);
  addItem(todo);
  form.reset();
  updateCounter();
}

// UPDATE: save the tick, then cross the todo out (or not).
async function toggleDone(li, done) {
  const todo = await api.update(li.dataset.id, { done });
  li.classList.toggle('is-done', todo.done);
  applyFilter(li);
  updateCounter();
}

// DELETE: delete it on the server, then take the <li> out of the page.
async function deleteItem(li) {
  await api.remove(li.dataset.id);
  li.remove();
  updateCounter();
}

// Hide the todos that don't match the filter. The class does it: see css/list.css.
function applyFilter(li) {
  const done = li.classList.contains('is-done');
  const hide = (filter === 'active' && done) || (filter === 'done' && !done);
  li.classList.toggle('is-hidden', hide);
}

// "2 left"
function updateCounter() {
  const left = list.querySelectorAll('.todo:not(.is-done)').length;
  counter.textContent = `${left} left`;
}

// One listener on the list handles every todo, even ones added later.
list.addEventListener('change', (event) => {
  if (event.target.matches('.todo__check')) toggleDone(event.target.closest('.todo'), event.target.checked);
});
list.addEventListener('click', (event) => {
  if (event.target.closest('.todo__delete')) deleteItem(event.target.closest('.todo'));
});

// All, Active, Done.
document.querySelector('.filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  filter = button.dataset.filter;
  for (const other of document.querySelectorAll('[data-filter]')) {
    other.setAttribute('aria-pressed', String(other === button));
  }
  list.querySelectorAll('.todo').forEach(applyFilter);
});

form.addEventListener('submit', handleSubmit);
loadTodos();
