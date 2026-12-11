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
const SIZE_DIAMETERS: Record<Size, string> = { small: '25 cm', large: '33 cm' };
/** Stepper icons, drawn as SVG so they sit exactly in the middle of the button, unlike text glyphs. */
const ICON_PATHS = { minus: 'M2 7h10', plus: 'M2 7h10M7 2v10' };
const icon = (d: string) =>
  `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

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
      const img = el('img', { src: pizza.image, alt: '' });
      image.append(img);

      const title = el('h2', { textContent: pizza.name });
      if (pizza.veggie) title.append(el('span', { className: 'tag', textContent: 'Veggie' }));

      const sizes = el('div', { className: 'sizes' });
      sizes.setAttribute('role', 'group');
      sizes.setAttribute('aria-label', 'Size');
      const sizeButtons = (Object.keys(SIZE_LABELS) as Size[]).map((value) => {
        const button = el('button', { type: 'button', className: 'size' });
        const name = el('span', { className: 'size-name', textContent: `${SIZE_LABELS[value]} ` });
        name.append(el('span', { className: 'size-diameter', textContent: SIZE_DIAMETERS[value] }));
        button.append(
          el('span', { className: 'radio' }),
          name,
          el('span', { className: 'size-price', textContent: money(pizza.prices[value]) }),
        );
        button.addEventListener('click', () => {
          size = value;
          update();
        });
        return { value, button };
      });
      sizes.append(...sizeButtons.map((s) => s.button));

      const qtyValue = el('output', { className: 'qty-value' });
      qtyValue.setAttribute('aria-label', 'Quantity');
      const minus = el('button', { type: 'button', innerHTML: icon(ICON_PATHS.minus) });
      minus.setAttribute('aria-label', 'Decrease quantity');
      minus.addEventListener('click', () => {
        qty = Math.max(1, qty - 1);
        update();
      });
      const plus = el('button', { type: 'button', innerHTML: icon(ICON_PATHS.plus) });
      plus.setAttribute('aria-label', 'Increase quantity');
      plus.addEventListener('click', () => {
        qty = Math.min(9, qty + 1);
        update();
      });
      const stepper = el('div', { className: 'stepper' });
      stepper.append(minus, qtyValue, plus);

      const add = el('button', { type: 'button', className: 'primary add' });
      add.addEventListener('click', () => {
        addToCart(pizza, size, qty);
        flyToCart(img);
        qty = 1;
        update();
        add.classList.add('added');
        setTimeout(() => add.classList.remove('added'), 600);
      });

      const controls = el('div', { className: 'controls' });
      controls.append(stepper, add);

      const body = el('div', { className: 'pizza-body' });
      body.append(title, el('p', { textContent: pizza.description }), sizes, controls);
      card.append(image, body);

      function update() {
        for (const s of sizeButtons) s.button.setAttribute('aria-pressed', String(s.value === size));
        qtyValue.textContent = String(qty);
        minus.disabled = qty === 1;
        add.replaceChildren(
          'Add to cart · ',
          el('span', { className: 'price', textContent: money(pizza.prices[size] * qty) }),
        );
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

function bumpCartCount() {
  cartCount.classList.remove('bump');
  void cartCount.offsetWidth;
  cartCount.classList.add('bump');
}

/** Flies a copy of the product image along an arc into the cart badge, then bumps the badge. */
function flyToCart(source: HTMLImageElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return bumpCartCount();
  const from = source.getBoundingClientRect();
  const to = cartCount.getBoundingClientRect();
  const fly = el('img', { src: source.src, alt: '', className: 'fly' });
  Object.assign(fly.style, {
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
  });
  document.body.append(fly);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = to.height / from.height;
  const lift = Math.min(120, Math.abs(dy) / 2 + 40);
  const animation = fly.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
      {
        transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(0.55) rotate(180deg)`,
        opacity: 1,
        offset: 0.45,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(360deg)`, opacity: 0.4 },
    ],
    { duration: 750, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
  );
  animation.onfinish = () => {
    fly.remove();
    bumpCartCount();
  };
}

function renderCart() {
  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  cartCount.textContent = String(count);
  cartCount.classList.toggle('empty', !count);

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
  for (const fly of document.querySelectorAll('.fly')) for (const a of fly.getAnimations()) a.finish();
  let view: keyof typeof views =
    location.hash === '#/checkout' ? 'checkout' : location.hash === '#/done' ? 'done' : 'menu';
  if (view === 'done' && !orderNumber.textContent) view = 'menu';
  for (const [name, section] of Object.entries(views)) section.hidden = name !== view;
  window.scrollTo(0, 0);
}

const themeSelect = $<HTMLSelectElement>('#theme');
const applyTheme = () => {
  document.documentElement.dataset.theme = themeSelect.value;
};
themeSelect.addEventListener('change', applyTheme);

window.addEventListener('hashchange', route);
applyTheme();
renderMenu();
renderCart();
route();
