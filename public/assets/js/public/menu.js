// Menu data source. Phase 5 replaces MENU_URL with the Apps Script endpoint (same JSON shape).
const MENU_URL = '/assets/data/menu.json';

export async function loadMenu() {
  const res = await fetch(MENU_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Menu request failed: ${res.status}`);
  const menu = await res.json();
  const valid = menu.categories?.length && menu.options && menu.products?.length &&
    menu.products.every(p => p.id && p.name?.ar && p.name?.en && typeof p.available === 'boolean' &&
      p.prices?.length && p.prices.every(x => menu.options[x.option] && Number.isInteger(x.price) && x.price > 0));
  if (!valid) throw new Error('Menu data is invalid');
  return menu;
}
