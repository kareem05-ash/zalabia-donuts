import { MENU_API } from '../shared/config.js';
const T = {
  ar: { title: 'لوحة التحكم', hello: 'أهلًا', sub: 'عدّل الأسماء والأسعار والتوفر من هنا.', cancel: 'إلغاء', ok: 'تأكيد', welcome: 'تم تسجيل الدخول', bye: 'تم تسجيل الخروج', loaded: 'تم تحديث القائمة', failed: 'لم يتم الحفظ.', price: 'السعر (ج.م)', user: 'اسم المستخدم', pass: 'كلمة المرور', login: 'دخول', logout: 'خروج', reload: 'إعادة التحميل', search: 'بحث', all: 'كل الأقسام', total: 'المنتجات', on: 'متاح', off: 'غير متاح', cats: 'الأقسام', nameAr: 'الاسم بالعربية', nameEn: 'الاسم بالإنجليزية', save: 'حفظ', busy: 'جارٍ التنفيذ…', saved: 'تم الحفظ', discard: 'توجد تغييرات غير محفوظة. هل تريد تجاهلها؟', confirm: 'تأكيد الحفظ؟', bad: 'راجع الأسماء والأسعار (أرقام صحيحة من 1 إلى 10000).', rows: 'صفوف بها مشاكل في الشيت:', NETWORK: 'تعذر الاتصال. حاول مرة أخرى.', AUTH_FAILED: 'اسم المستخدم أو كلمة المرور غير صحيحة.', RATE_LIMITED: 'محاولات كثيرة. انتظر قليلًا.', SESSION_INVALID: 'سجل الدخول من جديد.', SESSION_EXPIRED: 'انتهت الجلسة. سجل الدخول من جديد.', VERSION_CONFLICT: 'تغيرت القائمة. اضغط إعادة التحميل.', VALIDATION: 'بيانات غير صالحة.', other: 'حدث خطأ. أعد التحميل وحاول مرة أخرى.' },
  en: { title: 'Admin dashboard', hello: 'Hello', sub: 'Edit names, prices and availability here.', cancel: 'Cancel', ok: 'Confirm', welcome: 'Signed in', bye: 'Signed out', loaded: 'Menu reloaded', failed: 'Not saved.', price: 'Price (EGP)', user: 'Username', pass: 'Password', login: 'Sign in', logout: 'Sign out', reload: 'Reload', search: 'Search', all: 'All categories', total: 'Products', on: 'Available', off: 'Unavailable', cats: 'Categories', nameAr: 'Arabic name', nameEn: 'English name', save: 'Save', busy: 'Working…', saved: 'Saved', discard: 'Discard unsaved changes?', confirm: 'Save these changes?', bad: 'Check names and prices (whole numbers 1–10000).', rows: 'Sheet rows with problems:', NETWORK: 'Connection failed. Try again.', AUTH_FAILED: 'Wrong username or password.', RATE_LIMITED: 'Too many attempts. Please wait.', SESSION_INVALID: 'Please sign in again.', SESSION_EXPIRED: 'Session expired. Sign in again.', VERSION_CONFLICT: 'The menu changed. Press Reload.', VALIDATION: 'Invalid data.', other: 'Something went wrong. Reload and try again.' }
};
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const tr = key => { const n = el('span'); n.dataset.t = key; n.textContent = T[lang][key]; return n; };
let lang = 'ar', menu, seq = 0, pending, busy = false, token = sessionStorage.getItem('zd.admin');
const dirty = () => document.querySelector('.card.dirty');

let timer;
// type: 'ok' hides itself, 'bad' stays until the next action.
function say(key, type = '', extra = '') {
  const m = $('msg');
  clearTimeout(timer);
  m.textContent = key ? `${T[lang][key] || T[lang].other} ${extra}`.trim() : '';
  m.className = type;
  if (type === 'ok') timer = setTimeout(() => say(''), 4000);
}
function ask(message) {
  const d = $('ask');
  d.querySelector('p').textContent = message;
  d.returnValue = 'no';
  d.showModal();
  return new Promise(done => d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }));
}
function greet() {
  const name = sessionStorage.getItem('zd.adminUser');
  $('hello').textContent = name ? `${T[lang].hello}${lang === 'ar' ? '،' : ','} \u2068${name}\u2069 👋` : `${T[lang].hello} 👋`;
}
async function api(body) {
  let json;
  try {
    const res = await fetch(MENU_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    json = await res.json();
  } catch { throw new Error('NETWORK'); }
  if (!json.ok) throw new Error(json.error.code);
  return json.data;
}
async function run(job) {
  if (busy) return;
  busy = true; document.body.ariaBusy = 'true'; say('busy');
  try { await job(); } catch (error) {
    if (error.message.startsWith('SESSION_')) signedOut();
    say(error.message, 'bad', job.failNote ? T[lang].failed : '');
  }
  busy = false; document.body.ariaBusy = 'false';
}
function show(inside) { $('app').hidden = $('logout').hidden = !inside; $('login').hidden = inside; }
function signedOut() { token = null; sessionStorage.removeItem('zd.admin'); show(false); }
function translate() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  $('lang').textContent = lang === 'ar' ? 'English' : 'العربية';
  document.querySelectorAll('[data-t]').forEach(n => { n.textContent = T[lang][n.dataset.t]; });
  document.querySelectorAll('[data-en]').forEach(n => { n.textContent = n.dataset[lang]; });
  $('search').placeholder = T[lang].search;
  greet();
}
function stats() {
  const on = menu.products.filter(p => p.available).length;
  $('stats').replaceChildren(...[['total', menu.products.length], ['on', on], ['off', menu.products.length - on], ['cats', menu.categories.length]]
    .map(([k, v]) => el('div', {}, el('dt', {}, tr(k)), el('dd', { textContent: v }))));
}
const named = (tag, name) => { const n = el(tag, { textContent: name[lang] }); Object.assign(n.dataset, name); return n; };

function card(p) {
  const input = (value, props) => el('input', { ...props, defaultValue: value, required: true });
  const ar = input(p.name.ar, { maxLength: 60, dir: 'rtl' }), en = input(p.name.en, { maxLength: 60, dir: 'ltr' });
  const available = el('input', { type: 'checkbox', defaultChecked: p.available });
  const prices = p.prices.map(x => ({ ...x, input: input(x.price, { type: 'number', min: 1, max: 10000, step: 1 }) }));
  const save = el('button', { className: 'btn', disabled: true }, tr('save'));
  const form = el('form', { className: 'card', noValidate: true },
    el('header', {}, el('img', { src: `/assets/products/${p.id}.webp`, alt: '', width: 56, height: 56, loading: 'lazy' }), named('h3', p.name)),
    el('div', { className: 'grid' }, el('label', {}, tr('nameAr'), ar), el('label', {}, tr('nameEn'), en),
      ...prices.map(x => el('label', {}, menu.options[x.option].en ? named('span', menu.options[x.option]) : tr('price'), x.input))),
    el('label', { className: 'check' }, available, tr('on')), save);
  form.dataset.cat = p.categoryId;
  form.addEventListener('input', () => {
    const changed = [...form.querySelectorAll('input')].some(i => i.type === 'checkbox' ? i.checked !== i.defaultChecked : i.value !== i.defaultValue);
    form.classList.toggle('dirty', changed); save.disabled = !changed;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const product = { id: p.id, nameAr: ar.value.trim(), nameEn: en.value.trim(), available: available.checked, prices: Object.fromEntries(prices.map(x => [x.option, Number(x.input.value)])) };
    if (!form.checkValidity() || !product.nameAr || !product.nameEn || !Object.values(product.prices).every(Number.isInteger)) return say('bad', 'bad');
    const changes = prices.filter(x => x.price !== product.prices[x.option]).map(x => `${menu.options[x.option][lang]} ${x.price} → ${product.prices[x.option]}`);
    if (!await ask([T[lang].confirm, p.name[lang], ...changes].join('\n'))) return;
    const job = async () => {
      // Reuse the same request after a lost reply, so it cannot apply twice.
      const key = JSON.stringify(product);
      if (pending?.key !== key) pending = { key, body: { action: 'update', token, seq: ++seq, expectedVersion: menu.menuVersion, product } };
      save.classList.add('saving'); save.disabled = true;
      let data;
      try { data = await api(pending.body); }
      finally { save.classList.remove('saving'); save.disabled = false; }
      pending = null; menu.menuVersion = data.menuVersion;
      Object.assign(p, { name: { ar: product.nameAr, en: product.nameEn }, available: product.available, prices: p.prices.map(x => ({ option: x.option, price: product.prices[x.option] })) });
      form.replaceWith(card(p)); stats(); filter(); say('saved', 'ok', p.name[lang]);
    };
    job.failNote = true;
    run(job);
  });
  return form;
}
function filter() {
  const q = $('search').value.trim().toLowerCase(), cat = $('filter').value;
  document.querySelectorAll('.card').forEach(c => {
    const names = [...c.querySelectorAll('input[maxlength]')].map(i => i.value).join(' ').toLowerCase();
    c.hidden = !((!cat || c.dataset.cat === cat) && names.includes(q));
  });
  document.querySelectorAll('#list section').forEach(s => { s.hidden = !s.querySelector('.card:not([hidden])'); });
}
async function load() {
  menu = await api({ action: 'list', token });
  seq = menu.lastSeq; pending = null; show(true); stats();
  const chosen = $('filter').value;
  const all = el('option', { value: '' }, T[lang].all); all.dataset.t = 'all';
  $('filter').replaceChildren(all, ...menu.categories.map(c => Object.assign(named('option', c.name), { value: c.id })));
  $('filter').value = chosen;
  $('list').replaceChildren(...menu.categories.map(c => el('section', {}, named('h2', c.name), ...menu.products.filter(p => p.categoryId === c.id).map(card))));
  filter();
  say(menu.issues.length ? 'rows' : '', menu.issues.length ? 'bad' : '', menu.issues.map(i => i.row).join(', '));
}

$('login').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const data = await api({ action: 'login', username: $('user').value, password: $('pass').value });
    token = data.token; sessionStorage.setItem('zd.admin', token); sessionStorage.setItem('zd.adminUser', $('user').value); $('pass').value = ''; greet();
    // Keep unsaved edits after an expired session; the version check still protects the sheet.
    if (dirty()) { seq = 0; pending = null; show(true); say('welcome', 'ok'); } else { await load(); if (!menu.issues.length) say('welcome', 'ok'); }
  });
});
$('logout').addEventListener('click', async () => {
  if (dirty() && !await ask(T[lang].discard)) return;
  run(async () => { await api({ action: 'logout', token }); signedOut(); sessionStorage.removeItem('zd.adminUser'); $('list').replaceChildren(); say('bye', 'ok'); });
});
$('reload').addEventListener('click', async () => {
  if (dirty() && !await ask(T[lang].discard)) return;
  run(async () => { await load(); if (!menu.issues.length) say('loaded', 'ok'); });
});
$('lang').addEventListener('click', () => { lang = lang === 'ar' ? 'en' : 'ar'; translate(); say(''); });
$('search').addEventListener('input', filter);
$('filter').addEventListener('change', filter);
addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
translate();
if (token) run(load);
