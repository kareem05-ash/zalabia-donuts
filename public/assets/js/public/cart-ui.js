import * as Cart from './cart.js';
import { buildMessage, orderUrl, productTitle, mapsUrl, MAX_URL } from './whatsapp.js';
import { TEXT } from '../shared/i18n.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
let ctx = () => ({ menu: null, lang: 'ar' });
let lastMessage = '';
let sent = false; // true after WhatsApp was opened, until the customer chooses what to do next
let coords = null; // kept in memory only, never saved
let locState = 'idle';

function showLocation() {
  const t = TEXT[ctx().lang];
  $('locStatus').textContent = t.loc[locState];
  $('mapLink').hidden = !coords;
  if (coords) $('mapLink').href = mapsUrl(coords);
  $('locate').disabled = locState === 'busy';
}

// The browser asks the customer for permission; a refusal falls back to the typed address.
function locate() {
  if (locState === 'busy') return;
  if (!navigator.geolocation) { locState = 'fail'; return showLocation(); }
  locState = 'busy'; showLocation(); showError('');
  navigator.geolocation.getCurrentPosition(
    p => { coords = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }; locState = 'ok'; showLocation(); showError(''); },
    () => { locState = coords ? 'ok' : 'fail'; showLocation(); },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

export function renderCart() {
  document.dispatchEvent(new Event('cartchange'));
  const { menu, lang } = ctx();
  const t = TEXT[lang];
  const cart = menu ? Cart.resolve(menu) : null;
  const count = Cart.lines.reduce((s, l) => s + l.qty, 0);
  $('count').textContent = count;
  $('cartBtn').setAttribute('aria-label', `${t.cart} (${count})`);
  $('cartBar').hidden = !count;
  $('cartBar').textContent = `${t.viewCart} (${count})${cart ? ` — ${cart.total} ${t.egp}` : ''}`;
  showLocation();
  $('empty').hidden = !!count;
  $('filled').hidden = !count || sent;
  $('success').hidden = !count || !sent;
  $('dropped').hidden = !Cart.dropped;
  if (!cart) { $('rows').replaceChildren(make('li', { textContent: t.loading })); $('send').disabled = true; return; }

  const focused = document.activeElement?.dataset?.key;
  $('rows').replaceChildren(...cart.rows.map(({ line, product, price, total, problem }) => {
    const title = product ? productTitle(product, lang) : line.id;
    const button = (act, text, label, run, disabled = false) => {
      const b = make('button', { type: 'button', textContent: text, disabled });
      b.dataset.key = `${act}|${line.id}|${line.option}`;
      b.setAttribute('aria-label', `${label}: ${title}`);
      b.addEventListener('click', () => { run(); renderCart(); });
      return b;
    };
    const option = product && line.option !== 'FIXED' && menu.options[line.option]?.[lang];
    const thumb = make('img', { className: 'thumb', src: product?.image || '/assets/brand/icon.png', alt: '', width: 64, height: 64 });
    thumb.addEventListener('error', () => { thumb.style.visibility = 'hidden'; });
    return make('li', { className: problem ? 'line bad' : 'line' },
      thumb,
      make('strong', { textContent: title }),
      make('span', { textContent: option ? `${menu.categories.find(c => c.id === product.categoryId).optionLabel[lang]}: ${option}` : '' }),
      make('span', { textContent: problem ? t.problem[problem] : `${price} ${t.egp} × ${line.qty} = ${total} ${t.egp}` }),
      make('div', { className: 'qty' },
        button('dec', '−', t.less, () => Cart.change(line, -1), !!problem || line.qty <= 1),
        make('b', { textContent: line.qty }),
        button('inc', '+', t.more, () => Cart.change(line, 1), !!problem || line.qty >= Cart.MAX_QTY),
        button('del', t.remove, t.remove, () => Cart.remove(line))));
  }));
  if (focused) document.querySelector(`[data-key="${CSS.escape(focused)}"]:not(:disabled)`)?.focus();
  $('subtotal').textContent = $('grand').textContent = `${cart.total} ${t.egp}`;
  $('send').disabled = !cart.valid;
  $('invalid').hidden = !cart.rows.some(r => r.problem);
}

// Shop hours in Cairo: Saturday to Thursday, 10:00 to midnight.
function isClosed() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date()).map(p => [p.type, p.value]));
  return parts.weekday === 'Fri' || Number(parts.hour) < 10;
}

function showError(key) {
  const { lang } = ctx();
  $('error').textContent = key ? TEXT[lang][key] : '';
  $('error').dataset.i18n = key || '';
}

function send(event) {
  event.preventDefault();
  const { menu, lang } = ctx();
  const form = new FormData($('order'));
  const value = key => String(form.get(key) || '').trim();
  const order = { method: value('method'), coords, address: value('address'), name: value('name'), notes: value('notes') };
  $('copy').hidden = true;
  Cart.load(); // another tab may have changed the cart
  renderCart();
  const cart = menu && Cart.resolve(menu);
  if (!cart?.valid) return showError(Cart.lines.length ? 'fixItems' : 'emptyCart');
  if (!order.name) { $('order').elements.name.focus(); return showError('needName'); }
  if (!order.method) return showError('needMethod');
  if (order.method === 'delivery' && !order.coords && !order.address) return showError(locState === 'busy' ? 'locating' : 'needAddress');
  showError('');
  let url;
  try { lastMessage = buildMessage(cart, menu, lang, order); url = orderUrl(lastMessage); }
  catch (error) { console.warn(error); return showError('failed'); }
  if (url.length > MAX_URL) { $('copy').hidden = false; return showError('tooLong'); }
  window.open(url, '_blank', 'noopener');
  $('retryLink').href = url;
  sent = true;
  renderCart();
  $('cart').scrollTop = 0;
  $('done').focus();
}

function syncForm() {
  const form = $('order');
  const delivery = form.elements.method.value === 'delivery';
  $('deliveryBox').hidden = !delivery;
  $('copy').hidden = true;
  showError('');
}

export function bumpCart() {
  const button = $('cartBtn');
  button.classList.remove('bump');
  void button.offsetWidth; // restarts the animation
  button.classList.add('bump');
}

export function initCart(context, onOpen) {
  ctx = context;
  Cart.load();
  const open = () => { onOpen(); $('closedNote').hidden = !isClosed(); renderCart(); $('cart').showModal(); };
  $('cartBtn').addEventListener('click', open);
  $('cartBar').addEventListener('click', open);
  $('close').addEventListener('click', () => $('cart').close());
  $('browse').addEventListener('click', () => $('cart').close());
  $('clear').addEventListener('click', () => {
    if (confirm(TEXT[ctx().lang].confirmClear)) { Cart.clear(); $('order').reset(); coords = null; locState = 'idle'; syncForm(); renderCart(); }
  });
  $('order').addEventListener('input', syncForm);
  // Asks for the location as soon as delivery is chosen.
  $('order').addEventListener('change', e => { if (e.target.name === 'method' && e.target.value === 'delivery' && !coords) locate(); });
  $('locate').addEventListener('click', locate);
  $('order').addEventListener('submit', send);
  const reset = () => { Cart.clear(); $('order').reset(); coords = null; locState = 'idle'; syncForm(); };
  $('done').addEventListener('click', () => { sent = false; reset(); renderCart(); $('cart').close(); });
  $('more').addEventListener('click', () => $('cart').close());
  $('cart').addEventListener('close', () => { sent = false; renderCart(); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lastMessage); showError('copied'); } catch { showError('failed'); }
  });
  addEventListener('storage', e => { if (e.key === 'zd.cart.v1') { Cart.load(); renderCart(); } });
}
