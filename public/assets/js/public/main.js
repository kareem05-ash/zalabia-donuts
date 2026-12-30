import { tag, applySearch } from './search.js';
import { LINKS } from '../shared/config.js';
import { TEXT } from '../shared/i18n.js';
import { fetchMenu, cachedMenu } from './menu.js';
import * as Cart from './cart.js';
import { initCart, renderCart, bumpCart } from './cart-ui.js';
import { PHOTOS } from '../../products/manifest.js';

let menu = null;
let failed = false;
let stale = false; // true while saved data is shown because the last request failed
let live = false;
let savedAt = 0;
let checkedAt = 0;
let busy = false;
let priceChanged = false;
const chosen = new Map(); // product id -> option code; survives language switches

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

let lang = 'ar';
try { if (localStorage.getItem('zd.lang') === 'en') lang = 'en'; } catch {}

const syncers = new Map(); // product id -> refresh that card's add button or counter
document.addEventListener('cartchange', () => syncers.forEach(sync => sync()));

function card(product, category, t) {
  const { id, prices, available } = product;
  const name = product.name[lang];
  const photo = el('div', { className: 'photo' }, PHOTOS.has(id)
    ? el('img', { src: product.image, alt: name, loading: 'lazy', width: 600, height: 600 })
    : t.photo);
  photo.querySelector('img')?.addEventListener('error', () => photo.replaceChildren(t.photo));
  const price = el('p', { className: 'price' });
  price.setAttribute('aria-live', 'polite');

  // Start on the cheapest option so the customer can add straight away.
  if (available && !chosen.has(id)) chosen.set(id, prices.reduce((a, b) => (b.price < a.price ? b : a)).option);
  const add = el('button', { type: 'button', className: 'add', textContent: t.add });
  const option = () => (prices.length === 1 ? prices[0].option : chosen.get(id));
  const less = el('button', { type: 'button', textContent: '−' });
  const more = el('button', { type: 'button', textContent: '+' });
  const qty = el('b');
  qty.setAttribute('aria-live', 'polite');
  less.setAttribute('aria-label', `${t.less}: ${name}`);
  more.setAttribute('aria-label', `${t.more}: ${name}`);
  const step = el('div', { className: 'step' }, less, qty, more);
  let addedAt = 0;
  // Shows the counter when the selected option is already in the cart.
  const sync = () => {
    const line = available && Cart.find(id, option());
    add.hidden = !!line;
    step.hidden = !line;
    add.disabled = !available || !option();
    if (line) { qty.textContent = line.qty; more.disabled = line.qty >= Cart.MAX_QTY; }
  };
  syncers.set(id, sync);
  const adjust = delta => {
    const line = Cart.find(id, option());
    if (!line || Date.now() - addedAt < 350) return; // ignores an accidental double tap on Add
    if (line.qty + delta < 1) Cart.remove(line); else Cart.change(line, delta);
    renderCart();
  };
  less.addEventListener('click', () => adjust(-1));
  more.addEventListener('click', () => { adjust(1); bumpCart(); });
  const showPrice = () => {
    sync();
    const picked = prices.find(p => p.option === chosen.get(id));
    if (prices.length === 1) price.textContent = `${prices[0].price} ${t.egp}`;
    else if (picked) price.textContent = `\u2068${menu.options[picked.option][lang]}\u2069: ${picked.price} ${t.egp}`;
    else price.textContent = `${t.from}${Math.min(...prices.map(p => p.price))} ${t.egp}`;
  };
  showPrice();

  const body = el('div', { className: 'body' }, el('h3', { textContent: name }));
  if (!available) body.append(el('p', { className: 'badge', textContent: t.unavailable }));
  if (prices.length > 1) {
    const group = el('fieldset', { disabled: !available },
      el('legend', { textContent: category.optionLabel[lang] }));
    for (const { option } of prices) {
      const input = el('input', { type: 'radio', name: id, value: option, checked: chosen.get(id) === option });
      input.addEventListener('change', () => { chosen.set(id, option); showPrice(); });
      group.append(el('label', {}, input, el('span', { textContent: menu.options[option][lang] })));
    }
    body.append(group);
  }
  add.addEventListener('click', () => {
    if (!available || !option()) return;
    addedAt = Date.now();
    Cart.add(id, option());
    renderCart();
    bumpCart();
  });
  body.append(price, add, step);
  return el('li', { className: available ? 'card' : 'card off' }, photo, body);
}

function renderMenu(t) {
  if (!menu) {
    const box = el('div', { className: 'status' }, el('p', { textContent: failed ? t.loadError : t.loading }));
    if (failed) box.append(el('button', { type: 'button', className: 'btn', textContent: t.retry, onclick: load }));
    $('tabList').replaceChildren();
    $('sections').replaceChildren(box);
    applySearch(lang);
    return;
  }
  $('tabList').replaceChildren(...menu.categories.map(c =>
    el('li', {}, el('a', { href: `#${c.id}`, textContent: c.name[lang] }))));
  $('sections').replaceChildren(...menu.categories.map(c => el('section', { className: 'cat', id: c.id },
    el('h2', { textContent: c.name[lang] }),
    ...(c.id === 'donuts' ? [el('p', { className: 'explain', textContent: t.donutNote })] : []),
    el('ul', { className: 'grid' }, ...menu.products.filter(p => p.categoryId === c.id).map(p => tag(card(p, c, t), p, c))))));
  applySearch(lang);
}

function renderStatus() {
  const t = TEXT[lang];
  const date = new Date(savedAt).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' });
  const message = menu && stale ? `${t.stale} ${date}` : menu && !live ? t.updating : priceChanged ? t.priceChanged : '';
  $('banner').hidden = !message;
  $('bannerText').textContent = message;
  $('bannerRetry').hidden = !stale;
  $('bannerRetry').textContent = t.retry;
  $('staleNote').hidden = !stale && live;
  $('staleNote').textContent = stale ? `${t.stale} ${date}` : t.updating;
}

function apply(next) {
  if (JSON.stringify(next) === JSON.stringify(menu)) return;
  const first = !menu;
  if (menu) {
    const before = Cart.resolve(menu).rows, after = Cart.resolve(next).rows;
    priceChanged = before.some((r, i) => r.price && after[i].price && r.price !== after[i].price);
  }
  menu = next;
  render();
  // Sections did not exist when the page opened, so follow a #category link now.
  if (first && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

async function load() {
  if (busy) return;
  busy = true;
  if (!menu) { failed = false; render(); }
  try {
    const result = await fetchMenu();
    stale = false; live = true; savedAt = Date.now();
    apply(result.menu);
  } catch (error) {
    console.warn(error);
    if (menu) { stale = true; live = false; }
    else { failed = true; render(); }
  }
  busy = false;
  checkedAt = Date.now();
  renderStatus();
}

// Refreshes when the data is older than maxAge and the page is visible.
function refresh(maxAge) {
  if (document.visibilityState === 'visible' && Date.now() - checkedAt >= maxAge) load();
}

function render() {
  const t = TEXT[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t.title;
  document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t[n.dataset.i18n]; });
  $('lang').textContent = t.switchTo;
  $('lang').lang = lang === 'ar' ? 'en' : 'ar';
  $('tabs').setAttribute('aria-label', t.sections);
  $('toTop').setAttribute('aria-label', t.toTop);
  $('toBottom').setAttribute('aria-label', t.toBottom);
  renderMenu(t);
  renderCart();
  $('links').replaceChildren(...Object.entries(LINKS)
    .filter(([, url]) => url.startsWith('https://'))
    .map(([key, url]) => el('li', {}, el('a', { className: `btn social ${key}`, href: url, target: '_blank', rel: 'noopener noreferrer' },
      el('i', { ariaHidden: 'true' }), el('span', { textContent: t[key] })))));
  renderStatus();
  markCurrent();
}

// Highlights the tab of the section currently under the sticky bar.
function markCurrent() {
  let current = '';
  const limit = innerHeight * 0.35; // low enough for the last section, which cannot scroll to the top
  document.querySelectorAll('.cat').forEach(s => { if (s.getBoundingClientRect().top < limit) current = s.id; });
  if ($('contact').getBoundingClientRect().top < limit) current = '';
  document.querySelectorAll('#tabList a').forEach(a => {
    const on = a.hash === `#${current}`;
    if (on && !a.hasAttribute('aria-current')) {
      const list = $('tabList'), r = a.getBoundingClientRect(), box = list.getBoundingClientRect();
      list.scrollBy({ left: r.left + r.width / 2 - box.left - box.width / 2 });
    }
    on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  });
}

$('lang').addEventListener('click', () => {
  lang = lang === 'ar' ? 'en' : 'ar';
  try { localStorage.setItem('zd.lang', lang); } catch {}
  render();
});
addEventListener('scroll', markCurrent, { passive: true });
$('bannerRetry').addEventListener('click', load);
initCart(() => ({ menu, lang }), () => refresh(60_000));
const saved = cachedMenu();
if (saved) { menu = saved.menu; savedAt = saved.savedAt; }
render();
load();
setInterval(() => refresh(300_000 - 1000), 30_000);
document.addEventListener('visibilitychange', () => refresh(300_000));
addEventListener('online', load);

// Scroll shortcuts: shown once the visitor has scrolled; the down arrow hides at the footer.
function showJump() {
  $('jump').hidden = scrollY < 300;
  $('toBottom').hidden = innerHeight + scrollY >= document.documentElement.scrollHeight - 80;
}
$('toTop').addEventListener('click', () => scrollTo({ top: 0 }));
$('toBottom').addEventListener('click', () => scrollTo({ top: document.documentElement.scrollHeight }));
addEventListener('scroll', showJump, { passive: true });
showJump();
