import { LINKS } from '../shared/config.js';

// Our own conservative cap on link length, so a long order is never silently cut off.
export const MAX_URL = 16000;
const RULE = '━━━━━━━━━━━━━━';

const WORDS = {
  ar: { title: 'فاتورة طلب', shop: 'زلابيا & دونتس', ref: 'رقم الفاتورة', date: 'التاريخ', egp: 'ج.م', sub: 'المجموع الفرعي', fee: 'رسوم التوصيل', tbd: 'يحددها المحل', total: 'الإجمالي', plus: ' + التوصيل',
    pickup: 'استلام من المحل', delivery: 'توصيل', name: 'الاسم', method: 'الاستلام', location: 'الموقع على الخريطة', approx: 'دقة تقريبية بالمتر', address: 'العنوان', notes: 'ملاحظات', thanks: 'شكراً لطلبكم 🍩', locale: 'ar-EG-u-nu-latn' },
  en: { title: 'ORDER INVOICE', shop: 'Zalabia & Donuts', ref: 'Invoice no.', date: 'Date', egp: 'EGP', sub: 'Subtotal', fee: 'Delivery fee', tbd: 'set by the shop', total: 'TOTAL', plus: ' + delivery',
    pickup: 'Pickup', delivery: 'Delivery', name: 'Name', method: 'Order type', location: 'Location', approx: 'Accuracy in metres', address: 'Address', notes: 'Notes', thanks: 'Thank you for your order 🍩', locale: 'en-GB' }
};

export function productTitle(product, lang) {
  const kind = {
    zalabia: ['زلابيا', 'Zalabia'], waffle: ['وافل', 'Waffle'], pancake: ['ميني بان كيك', 'Mini Pancake'], donuts: ['دونتس', 'Donut']
  }[product.categoryId];
  if (!kind) return product.name[lang];
  return lang === 'ar' ? `${kind[0]} ${product.name.ar}` : `${product.name.en} ${kind[1]}`;
}

export const mapsUrl = c => `https://www.google.com/maps?q=${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;

export function buildMessage(cart, menu, lang, order, now = new Date()) {
  if (!cart.valid) throw new Error('Cart is not valid');
  const w = WORDS[lang];
  const money = n => `${n} ${w.egp}`;
  const stamp = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(now).map(p => [p.type, p.value]));
  const ref = `ZD-${stamp.year}${stamp.month}${stamp.day}-${stamp.hour}${stamp.minute}${stamp.second}`;
  const date = new Intl.DateTimeFormat(w.locale, { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }).format(now);

  const items = cart.rows.map(({ line, product, price, total }, i) => {
    const category = menu.categories.find(c => c.id === product.categoryId);
    const option = line.option !== 'FIXED' && `${category.optionLabel[lang]}: ${menu.options[line.option][lang]}`;
    return [`*${i + 1}. ${productTitle(product, lang)}*`, option, `${line.qty} × ${money(price)} = *${money(total)}*`].filter(Boolean).join('\n');
  });
  const delivery = order.method === 'delivery';
  const customer = [
    order.name && `👤 ${w.name}: ${order.name}`,
    `🛍️ ${w.method}: ${delivery ? w.delivery : w.pickup}`,
    delivery && order.coords && `📍 ${w.location}:\n${mapsUrl(order.coords)}`,
    delivery && order.coords?.accuracy > 100 && `(${w.approx}: ${Math.round(order.coords.accuracy)})`,
    delivery && order.address && `🏠 ${w.address}: ${order.address}`,
    order.notes && `📝 ${w.notes}: ${order.notes}`
  ].filter(Boolean).join('\n');

  return [
    `🧾 *${w.title}*\n*${w.shop}*`, RULE,
    `${w.ref}: ${ref}\n${w.date}: ${date}`, RULE,
    items.join('\n\n'), RULE,
    [`${w.sub}: ${money(cart.total)}`, delivery && `${w.fee}: ${w.tbd}`, `*${w.total}: ${money(cart.total)}${delivery ? w.plus : ''}*`].filter(Boolean).join('\n'), RULE,
    customer, '', w.thanks
  ].join('\n');
}

export const orderUrl = message => `${LINKS.whatsapp}?text=${encodeURIComponent(message)}`;
