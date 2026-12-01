import './style.css';

type Todo = { id: number; title: string; done: boolean };
type Filter = 'all' | 'active' | 'completed';

// Seeded on every load, without persistence, so each recording starts from the same state.
let todos: Todo[] = [
  { id: 1, title: 'Buy milk', done: false },
  { id: 2, title: 'Book dentist appointment', done: true },
  { id: 3, title: 'Water the plants', done: false },
];
let nextId = 4;
let filter: Filter = 'all';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector(selector) as T;
const form = $<HTMLFormElement>('#new-todo');
const input = $<HTMLInputElement>('#title');
const list = $<HTMLUListElement>('#list');
const count = $<HTMLSpanElement>('#count');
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
      remove.addEventListener('click', () => {
        todos = todos.filter((t) => t !== todo);
        render();
      });

      item.append(label, remove);
      return item;
    }),
  );

  const noun = visible.length === 1 ? 'item' : 'items';
  count.textContent = `${visible.length} ${filter === 'all' ? '' : `${filter} `}${noun}`;
  for (const button of filterButtons) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  todos.push({ id: nextId++, title, done: false });
  input.value = '';
  render();
});

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter as Filter;
    render();
  });
}

render();
