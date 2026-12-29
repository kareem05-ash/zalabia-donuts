// Cart state. Only product ID, option code and quantity are stored; prices always come from the menu.
const STORE = 'zd.cart.v1';
export const MAX_QTY = 99;
export let lines = [];
export let dropped = false; // true when unreadable saved data was discarded

export function load() {
  lines = []; dropped = false;
  let raw;
  try { raw = localStorage.getItem(STORE); } catch { return; }
  if (!raw) return;
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) throw new Error('not a list');
    for (const x of saved) {
      if (typeof x?.id !== 'string' || typeof x.option !== 'string' || !Number.isInteger(x.qty) || x.qty < 1) { dropped = true; continue; }
      const same = find(x.id, x.option);
      if (same) same.qty = Math.min(MAX_QTY, same.qty + x.qty);
      else lines.push({ id: x.id, option: x.option, qty: Math.min(MAX_QTY, x.qty) });
    }
  } catch { dropped = true; }
  if (dropped) save();
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(lines)); } catch {} }

export const find = (id, option) => lines.find(l => l.id === id && l.option === option);
export function add(id, option) {
  const line = find(id, option);
  if (line) line.qty = Math.min(MAX_QTY, line.qty + 1);
  else lines.push({ id, option, qty: 1 });
  save();
}
export function change(line, step) { line.qty = Math.min(MAX_QTY, Math.max(1, line.qty + step)); save(); }
export function remove(line) { lines = lines.filter(l => l !== line); save(); }
export function clear() { lines = []; save(); }

// Joins the cart with the current menu and flags anything that cannot be ordered.
export function resolve(menu) {
  const rows = lines.map(line => {
    const product = menu.products.find(p => p.id === line.id);
    const price = product?.prices.find(p => p.option === line.option)?.price;
    const problem = !product ? 'gone' : !product.available ? 'unavailable' : !(price > 0) ? 'option' : null;
    return { line, product, problem, price: problem ? 0 : price, total: problem ? 0 : price * line.qty };
  });
  return {
    rows,
    total: rows.reduce((sum, r) => sum + r.total, 0),
    count: lines.reduce((sum, l) => sum + l.qty, 0),
    valid: rows.length > 0 && rows.every(r => !r.problem)
  };
}
