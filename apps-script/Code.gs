// Read-only public menu API. Deploy as a Web app: execute as Me, access Anyone.
const RULES = {
  zalabia: ['size', ['S', 'M', 'L', 'XL']],
  waffle: ['fixed', ['FIXED']],
  pancake: ['pieces', ['P10', 'P15', 'P20', 'P25']],
  coffee: ['fixed', ['FIXED']],
  donuts: ['donut', ['CLASSIC', 'STUFFED']]
};

function doGet(e) {
  let body;
  try {
    if ((e && e.parameter && e.parameter.action) !== 'menu') body = fail('BAD_REQUEST', 'Use ?action=menu');
    else {
      const cache = CacheService.getScriptCache();
      const hit = cache.get('menu');
      if (hit) body = JSON.parse(hit);
      else {
        body = { ok: true, data: buildMenu() };
        cache.put('menu', JSON.stringify(body), 60);
      }
    }
  } catch (error) {
    console.error(error);
    body = fail('SERVER_ERROR', 'The menu could not be read.');
  }
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
function fail(code, message) { return { ok: false, error: { code: code, message: message } }; }

function buildMenu() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  const book = SpreadsheetApp.openById(id);
  const read = name => {
    const rows = book.getSheetByName(name).getDataRange().getValues();
    const head = rows.shift();
    return rows.map((r, i) => Object.assign({ row: i + 2 }, Object.fromEntries(head.map((h, c) => [h, r[c]]))))
      .filter(o => head.some(h => o[h] !== ''));
  };
  const text = v => String(v === undefined ? '' : v).trim();
  const sorted = list => list.sort((a, b) => a.sort_order - b.sort_order);
  const categories = sorted(read('Categories')).map(c => ({
    id: text(c.category_id),
    name: { ar: text(c.name_ar), en: text(c.name_en) },
    optionLabel: text(c.option_label_en) ? { ar: text(c.option_label_ar), en: text(c.option_label_en) } : null
  }));
  if (Object.keys(RULES).some(k => !categories.some(c => c.id === k && c.name.ar && c.name.en))) throw new Error('Categories tab is incomplete');
  const options = {};
  read('Options').forEach(o => { options[text(o.option_code)] = { ar: text(o.label_ar), en: text(o.label_en) }; });
  if (Object.values(RULES).some(r => r[1].some(code => !options[code]))) throw new Error('Options tab is incomplete');

  const rows = read('Products');
  const prices = read('Prices');
  const count = {};
  rows.forEach(p => { count[text(p.product_id)] = (count[text(p.product_id)] || 0) + 1; });
  const issues = [];
  const products = [];
  sorted(rows).forEach(p => {
    const pid = text(p.product_id), category = text(p.category_id);
    const skip = reason => { issues.push({ row: p.row, id: pid, reason: reason }); };
    if (!/^[a-z0-9-]+$/.test(pid)) return skip('missing or invalid product_id');
    if (count[pid] > 1) return skip('duplicate product_id');
    if (!RULES.hasOwnProperty(category)) return skip('unknown category_id');
    const name = { ar: text(p.name_ar), en: text(p.name_en) };
    if (!name.ar || !name.en) return skip('missing name');
    const flag = text(p.available).toUpperCase();
    if (flag !== 'TRUE' && flag !== 'FALSE') return skip('available must be TRUE or FALSE');
    const mine = prices.filter(x => text(x.product_id) === pid);
    const codes = RULES[category][1];
    const list = codes.map(code => {
      const found = mine.filter(x => text(x.option_code) === code);
      const value = found.length === 1 ? found[0].price_egp : null;
      return Number.isInteger(value) && value >= 1 && value <= 10000 ? { option: code, price: value } : null;
    });
    if (mine.length !== codes.length || list.indexOf(null) !== -1) return skip('missing, extra, duplicate or invalid price');
    products.push({ id: pid, categoryId: category, type: RULES[category][0], name: name, available: flag === 'TRUE', prices: list });
  });
  if (!products.length) throw new Error('No valid products');
  if (issues.length) console.warn(JSON.stringify(issues));
  const version = read('Config').filter(c => c.key === 'menu_version')[0];
  return { menuVersion: version ? version.value : 0, generatedAt: new Date().toISOString(), categories: categories, options: options, products: products, issues: issues };
}

// Run from the editor after editing the sheet to publish immediately and list bad rows.
function checkMenu() {
  CacheService.getScriptCache().remove('menu');
  const menu = buildMenu();
  console.log(menu.products.length + ' valid products. Issues: ' + JSON.stringify(menu.issues));
}
