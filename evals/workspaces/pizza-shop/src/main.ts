import './style.css';
import bbqChickenImg from './pizzas/bbq-chicken.svg';
import margheritaImg from './pizzas/margherita.svg';
import pepperoniImg from './pizzas/pepperoni.svg';

type Size = 'small' | 'large';
type Pizza = {
  id: string;
  name: string;
  description: string;
  image: string;
  veggie?: boolean;
  prices: Record<Size, number>;
};
type CartLine = { pizza: Pizza; size: Size; qty: number };

const PIZZAS: Pizza[] = [
  {
    id: 'margherita',
    name: 'Margherita',
    description: 'Tomato sauce, fresh mozzarella and basil.',
    image: margheritaImg,
    veggie: true,
    prices: { small: 9, large: 13 },
  },
  {
    id: 'pepperoni',
    name: 'Pepperoni',
    description: 'Tomato sauce, mozzarella and spicy pepperoni.',
    image: pepperoniImg,
    prices: { small: 11, large: 15 },
  },
  {
    id: 'bbq-chicken',
    name: 'BBQ Chicken',
    description: 'BBQ sauce, grilled chicken, red onion and cilantro.',
    image: bbqChickenImg,
    prices: { small: 12, large: 16 },
  },
];

const SIZE_LABELS: Record<Size, string> = { small: 'Small', large: 'Large' };

// The cart lives only in the page: no server, so every browser session starts empty.
let cart: CartLine[] = [];
let nextOrderNumber = 1042;

const $ = <T extends HTMLElement>(selector: string) => document.querySelector(selector) as T;
const menu = $<HTMLDivElement>('#menu');
const cartList = $<HTMLUListElement>('#cart');
const cartCount = $<HTMLSpanElement>('#cart-count');
const total = $<HTMLElement>('#total');
const placeOrder = $<HTMLButtonElement>('#place-order');
const orderNumber = $<HTMLElement>('#order-number');
const views = { menu: $('#menu-view'), checkout: $('#checkout-view'), done: $('#done-view') };

const money = (value: number) => `$${value}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) {
  return Object.assign(document.createElement(tag), props);
}

function renderMenu() {
  menu.replaceChildren(
    ...PIZZAS.map((pizza) => {
      let size: Size = 'small';
      let qty = 1;

      const card = el('article', { className: 'pizza' });
      card.setAttribute('aria-label', pizza.name);

      const image = el('div', { className: 'pizza-image' });
      image.append(el('img', { src: pizza.image, alt: '' }));

      const title = el('h2', { textContent: pizza.name });
      if (pizza.veggie) title.append(el('span', { className: 'tag', textContent: 'Veggie' }));

      const sizes = el('div', { className: 'sizes' });
      sizes.setAttribute('role', 'group');
      sizes.setAttribute('aria-label', 'Size');
      const sizeButtons = (Object.keys(SIZE_LABELS) as Size[]).map((value) => {
        const button = el('button', { type: 'button' });
        button.append(SIZE_LABELS[value], el('small', { textContent: money(pizza.prices[value]) }));
        button.addEventListener('click', () => {
          size = value;
          update();
        });
        return { value, button };
      });
      sizes.append(...sizeButtons.map((s) => s.button));

      const qtyValue = el('output', { className: 'qty-value' });
      qtyValue.setAttribute('aria-label', 'Quantity');
      const minus = el('button', { type: 'button', textContent: '−' });
      minus.setAttribute('aria-label', 'Decrease quantity');
      minus.addEventListener('click', () => {
        qty = Math.max(1, qty - 1);
        update();
      });
      const plus = el('button', { type: 'button', textContent: '+' });
      plus.setAttribute('aria-label', 'Increase quantity');
      plus.addEventListener('click', () => {
        qty = Math.min(9, qty + 1);
        update();
      });
      const stepper = el('div', { className: 'stepper' });
      stepper.append(minus, qtyValue, plus);

      const add = el('button', { type: 'button', className: 'primary' });
      add.addEventListener('click', () => {
        addToCart(pizza, size, qty);
        qty = 1;
        update();
        add.classList.add('added');
        setTimeout(() => add.classList.remove('added'), 600);
      });

      const actions = el('div', { className: 'actions' });
      actions.append(stepper, add);

      const body = el('div', { className: 'pizza-body' });
      body.append(title, el('p', { textContent: pizza.description }), sizes, actions);
      card.append(image, body);

      function update() {
        for (const s of sizeButtons) s.button.setAttribute('aria-pressed', String(s.value === size));
        qtyValue.textContent = String(qty);
        minus.disabled = qty === 1;
        add.textContent = `Add to cart · ${money(pizza.prices[size] * qty)}`;
      }
      update();
      return card;
    }),
  );
}

function addToCart(pizza: Pizza, size: Size, qty: number) {
  const line = cart.find((l) => l.pizza === pizza && l.size === size);
  if (line) line.qty += qty;
  else cart.push({ pizza, size, qty });
  renderCart();
}

function renderCart() {
  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  cartCount.textContent = String(count);
  cartCount.classList.toggle('empty', !count);
  cartCount.classList.remove('bump');
  void cartCount.offsetWidth;
  if (count) cartCount.classList.add('bump');

  cartList.replaceChildren(
    ...cart.map((line) => {
      const item = el('li');
      const thumb = el('img', { src: line.pizza.image, alt: '', className: 'thumb' });
      const info = el('div', { className: 'line-info' });
      info.append(
        el('strong', { textContent: line.pizza.name }),
        el('span', { textContent: `${SIZE_LABELS[line.size]} · ${line.qty} × ${money(line.pizza.prices[line.size])}` }),
      );
      const price = el('span', {
        className: 'line-price',
        textContent: money(line.pizza.prices[line.size] * line.qty),
      });
      const remove = el('button', { type: 'button', className: 'remove', textContent: '×' });
      remove.setAttribute('aria-label', `Remove ${line.pizza.name} (${SIZE_LABELS[line.size]})`);
      remove.addEventListener('click', () => {
        cart = cart.filter((l) => l !== line);
        renderCart();
      });
      item.append(thumb, info, price, remove);
      return item;
    }),
  );
  if (!cart.length) cartList.append(el('li', { className: 'empty', textContent: 'Your cart is empty' }));

  total.textContent = money(cart.reduce((sum, line) => sum + line.pizza.prices[line.size] * line.qty, 0));
  placeOrder.disabled = !cart.length;
}

placeOrder.addEventListener('click', () => {
  placeOrder.disabled = true;
  placeOrder.classList.add('loading');
  placeOrder.textContent = 'Placing order…';
  // A short pause, as if the order went to a real kitchen.
  setTimeout(() => {
    orderNumber.textContent = `#${nextOrderNumber++}`;
    cart = [];
    renderCart();
    placeOrder.classList.remove('loading');
    placeOrder.textContent = 'Place order';
    location.hash = '#/done';
  }, 1000);
});

function route() {
  let view: keyof typeof views =
    location.hash === '#/checkout' ? 'checkout' : location.hash === '#/done' ? 'done' : 'menu';
  if (view === 'done' && !orderNumber.textContent) view = 'menu';
  for (const [name, section] of Object.entries(views)) section.hidden = name !== view;
  window.scrollTo(0, 0);
}

const themeButtons = document.querySelectorAll<HTMLButtonElement>('.themes button');

function setTheme(theme: string) {
  document.documentElement.dataset.theme = theme;
  for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
}

for (const button of themeButtons) button.addEventListener('click', () => setTheme(button.dataset.theme as string));

window.addEventListener('hashchange', route);
setTheme('cool');
renderMenu();
renderCart();
route();
