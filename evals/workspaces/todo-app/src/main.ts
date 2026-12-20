import './style.css';

type Todo = { id: number; title: string; done: boolean };
type Filter = 'all' | 'active' | 'completed';

// Loaded from the dev server's API (see server.ts). The list itself lives in the page, so each new
// browser session starts from the same todos.
let todos: Todo[] = [];
let filter: Filter = 'all';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector(selector) as T;
const form = $<HTMLFormElement>('#new-todo');
const input = $<HTMLInputElement>('#title');
const list = $<HTMLUListElement>('#list');
const count = $<HTMLSpanElement>('#count');
const error = $<HTMLParagraphElement>('#error');
const filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-filter]');

function render() {
  const visible = todos.filter((t) => (filter === 'all' ? true : filter === 'active' ? !t.done : t.done));
  list.replaceChildren(
    ...visible.map((todo) => {
      const item = document.createElement('li');
      item.classList.toggle('done', todo.done);

      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = todo.done;
      checkbox.addEventListener('change', () => {
        todo.done = checkbox.checked;
        render();
      });
      const title = document.createElement('span');
      title.textContent = todo.title;
      label.append(checkbox, title);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Delete ${todo.title}`);
      remove.addEventListener('click', async () => {
        if (!confirm(`Delete "${todo.title}"?`)) return;
        const res = await fetch(`/api/todos/${todo.id}`, { method: 'DELETE' });
        if (!res.ok) return showError((await res.json()).error);
        showError('');
        todos = todos.filter((t) => t !== todo);
        render();
        showUndo(todo);
      });

      item.append(label, remove);
      return item;
    }),
  );

  if (!visible.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No todos yet';
    list.append(empty);
  }

  const noun = visible.length === 1 ? 'item' : 'items';
  count.textContent = `${visible.length} ${filter === 'all' ? '' : `${filter} `}${noun}`;
  for (const button of filterButtons) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
}

/** Offers Undo for three seconds of real time after a confirmed deletion. */
function showUndo(todo: Todo) {
  const durationMs = 3000;
  document.querySelector('#undo-toast')?.remove();
  const toast = document.createElement('div');
  toast.id = 'undo-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = 'To-do deleted.';
  toast.style.setProperty('--toast-duration', `${durationMs}ms`);
  const undo = document.createElement('button');
  undo.textContent = 'Undo';
  const dismiss = () => {
    undo.disabled = true;
    toast.classList.add('dismissing');
  };
  toast.addEventListener('animationend', (event) => {
    if (event.animationName === 'toast-exit') toast.remove();
  });
  undo.onclick = async () => {
    window.clearTimeout(timeout);
    dismiss();
    const res = await fetch('/api/todos/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: todo.id }),
    });
    if (!res.ok) return showError('Could not restore the to-do');
    todos.push(await res.json());
    render();
  };
  toast.append(undo);
  document.body.append(toast);
  const timeout = window.setTimeout(dismiss, durationMs);
}

function showError(message: string) {
  error.textContent = message;
  error.hidden = !message;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  const res = await fetch('/api/todos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  const body = await res.json();
  if (!res.ok) return showError(body.error);
  showError('');
  todos.push(body);
  input.value = '';
  render();
});

input.addEventListener('input', () => showError(''));

// Import adds a todo for each non-empty line of the text files, one request per line, skipping titles already on the
// list, and stops at the first error.
const importFile = $<HTMLInputElement>('#import-file');
$<HTMLButtonElement>('#import').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const files = [...(importFile.files ?? [])];
  importFile.value = '';
  if (!files.length) return;
  const titles = (await Promise.all(files.map((file) => file.text())))
    .flatMap((text) => text.split('\n'))
    .map((line) => line.trim())
    .filter(Boolean);
  showError('');
  for (const title of titles) {
    const res = await fetch('/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, skipDuplicate: true }),
    });
    const body = await res.json();
    if (!res.ok) {
      showError(body.error);
      break;
    }
    if (res.status === 201) todos.push(body);
  }
  render();
});

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter as Filter;
    render();
  });
}

async function load() {
  todos = await (await fetch('/api/todos')).json();
  render();
}

load();
