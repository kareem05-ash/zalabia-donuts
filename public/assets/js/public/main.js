import { LINKS } from '../shared/config.js';
import { TEXT } from '../shared/i18n.js';
import { PHOTOS } from '../../products/manifest.js';

// Temporary layout sample (real names and prices). Phase 3 replaces it with the full menu.
// Item: [id, Arabic, English, price, hasOptions]
const SAMPLE = [
  ['zalabia', 'زلابيا', 'Zalabia', [['zal-nutella', 'نوتيلا', 'Nutella', 40, true], ['zal-lotus', 'لوتس', 'Lotus', 40, true]]],
  ['waffle', 'وافل', 'Waffle', [['waf-nutella', 'نوتيلا', 'Nutella', 45], ['waf-oreo', 'أوريو', 'Oreo', 50]]],
  ['pancake', 'ميني بان كيك', 'Mini Pancake', [['pan-nutella', 'نوتيلا', 'Nutella', 50, true], ['pan-lotus', 'لوتس', 'Lotus', 50, true]]],
  ['coffee', 'ركن القهوة', 'Coffee Corner', [['cof-turkish', 'قهوة تركي', 'Turkish Coffee', 25], ['cof-espresso', 'اسبريسو', 'Espresso', 40]]],
  ['donuts', 'دونتس', 'Donuts', [['don-nutella', 'نوتيلا', 'Nutella', 35, true], ['don-lotus', 'لوتس', 'Lotus', 35, true]]]
];

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

let lang = 'ar';
try { if (localStorage.getItem('zd.lang') === 'en') lang = 'en'; } catch {}

function card([id, ar, en, price, hasOptions], t) {
  const name = lang === 'ar' ? ar : en;
  const photo = el('div', { className: 'photo' });
  photo.append(PHOTOS.has(id)
    ? el('img', { src: `/assets/products/${id}.webp`, alt: name, loading: 'lazy', width: 600, height: 600 })
    : t.photo);
  const cost = `${hasOptions ? t.from : ''}${price} ${t.egp}`;
  return el('li', { className: 'card' }, photo,
    el('div', {}, el('h3', { textContent: name }), el('p', { className: 'price', textContent: cost })));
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
  const title = c => (lang === 'ar' ? c[1] : c[2]);
  $('tabList').replaceChildren(...SAMPLE.map(c => el('li', {}, el('a', { href: `#${c[0]}`, textContent: title(c) }))));
  $('sections').replaceChildren(...SAMPLE.map(c => el('section', { className: 'cat', id: c[0] },
    el('h2', { textContent: title(c) }),
    el('ul', { className: 'grid' }, ...c[3].map(p => card(p, t))))));
  $('links').replaceChildren(...Object.entries(LINKS)
    .filter(([, url]) => url.startsWith('https://'))
    .map(([key, url]) => el('li', {}, el('a', {
      className: key === 'whatsapp' ? 'btn main' : 'btn', href: url, textContent: t[key],
      target: '_blank', rel: 'noopener noreferrer'
    }))));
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
render();
