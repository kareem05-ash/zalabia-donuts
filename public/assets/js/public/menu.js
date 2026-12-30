// Loads the menu from the Apps Script API, validates it and keeps the last good copy.
import { MENU_API } from '../shared/config.js';

const KEY = 'zd.menu.v1';
const RULES = {
  zalabia: ['S', 'M', 'L', 'XL'], waffle: ['FIXED'], pancake: ['P10', 'P15', 'P20', 'P25'],
  coffee: ['FIXED'], donuts: ['CLASSIC', 'STUFFED']
};
const named = x => [x?.ar, x?.en].every(s => typeof s === 'string' && s.trim());

// Throws if the structure is unusable; drops individual bad products and reports them.
export function validate(data) {
  const { categories, options, products } = data || {};
  if (!Array.isArray(categories) || !Array.isArray(products) || !options ||
    Object.entries(RULES).some(([id, codes]) => !categories.some(c => c.id === id && named(c.name) && (codes.length === 1 || named(c.optionLabel))) ||
      codes.some(code => !options[code]))) throw new Error('Menu structure is invalid');
  const count = {};
  products.forEach(p => { count[p?.id] = (count[p?.id] || 0) + 1; });
  const good = products.filter(p => {
    const codes = Object.hasOwn(RULES, p?.categoryId) && RULES[p.categoryId];
    return codes && /^[a-z0-9-]+$/.test(p.id) && typeof p.id === 'string' && count[p.id] === 1 && named(p.name) &&
      typeof p.available === 'boolean' && Array.isArray(p.prices) && p.prices.length === codes.length &&
      codes.every(code => p.prices.some(x => x?.option === code && Number.isInteger(x.price) && x.price >= 1 && x.price <= 10000));
  });
  if (!good.length) throw new Error('Menu has no valid products');
  const complete = good.length === products.length && !data.issues?.length;
  if (!complete) console.warn('Menu records skipped:', data.issues, products.filter(p => !good.includes(p)));
  const menu = { categories, options, products: good.map(p => ({ ...p, image: `/assets/products/${p.id}.webp` })) };
  return { menu, complete };
}

export async function fetchMenu() {
  if (!MENU_API) throw new Error('MENU_API is not set in config.js');
  const url = new URL(MENU_API, location.href);
  url.searchParams.set('action', 'menu');
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Menu request failed: ${res.status}`);
  const body = await res.json();
  if (body.ok !== true) throw new Error(body.error?.code || 'Bad response');
  const result = validate(body.data);
  // An incomplete response is shown but never replaces the last complete copy.
  if (result.complete) try { localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), data: body.data })); } catch {}
  return result;
}

export function cachedMenu() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return { menu: validate(saved.data).menu, savedAt: saved.savedAt };
  } catch { return null; }
}
