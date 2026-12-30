// Offline: node tests/admin.test.mjs (runs the real .gs files against fake Google services).
// Live proof of concept on a TEST deployment: API=.../exec ADMIN_USER=.. ADMIN_PASS=.. node tests/admin.test.mjs
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
const live = process.env.API, user = live ? process.env.ADMIN_USER : 'owner', pass = live ? process.env.ADMIN_PASS : 'test-only-password-123';
export function fake() {
  const store = { SPREADSHEET_ID: 'x', ADMIN_USERNAME: 'owner', ADMIN_PASSWORD: 'test-only-password-123' }, sheets = {};
  const p = { getProperty: k => store[k] ?? null, setProperty: (k, v) => { store[k] = v; }, setProperties: o => Object.assign(store, o), deleteProperty: k => { delete store[k]; } };
  const sheet = n => ({ getDataRange: () => ({ getValues: () => sheets[n].map(r => [...r]) }), getRange: (r, c) => ({ setValue: v => { sheets[n][r - 1][c - 1] = v; } }) });
  const ctx = vm.createContext({ console,
    PropertiesService: { getScriptProperties: () => p },
    SpreadsheetApp: { openById: () => ({ getSheetByName: sheet }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: { Charset: {}, getUuid: () => crypto.randomUUID(), computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', k).update(v).digest()] } });
  const dir = new URL('../apps-script/', import.meta.url);
  for (const f of ['Code.gs', 'Setup.gs', 'Admin.gs']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), ctx);
  Object.assign(sheets, structuredClone(vm.runInContext('SEED', ctx)));
  vm.runInContext('setupAdmin()', ctx);
  return { store, sheets, run: c => vm.runInContext(c, ctx), post: body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })) };
}
async function main() {
  const f = live ? null : fake();
  const post = async b => live ? (await fetch(live, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(b) })).json() : f.post(b);
  let failed = 0;
  const check = (name, got, want) => { const ok = got === want; failed += !ok; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : `(got ${got})`); };
  const code = r => r.ok ? 'OK' : r.error.code;
  const signIn = async () => (await post({ action: 'login', username: user, password: pass })).data?.token;
  check('empty credentials', code(await post({ action: 'login', username: '', password: '' })), 'AUTH_FAILED');
  check('wrong password', code(await post({ action: 'login', username: user, password: 'wrong' })), 'AUTH_FAILED');
  const token = await signIn();
  check('correct login', typeof token, 'string');
  const list = async t => post({ action: 'list', token: t });
  const menu = (await list(token)).data, p = menu.products[0];
  const product = { id: p.id, nameAr: p.name.ar, nameEn: p.name.en, available: !p.available, prices: Object.fromEntries(p.prices.map(x => [x.option, x.price])) };
  const req = { action: 'update', token, seq: menu.lastSeq + 1, expectedVersion: menu.menuVersion, product };
  check('no token', code(await post({ ...req, token: undefined })), 'SESSION_INVALID');
  check('altered token', code(await post({ ...req, token: token + 'x' })), 'SESSION_INVALID');
  check('unknown id', code(await post({ ...req, product: { ...product, id: 'nope' } })), 'VALIDATION');
  for (const bad of [-1, 0, 1.5, '50', 10001, null]) check(`bad price ${JSON.stringify(bad)}`, code(await post({ ...req, product: { ...product, prices: { ...product.prices, S: bad } } })), 'VALIDATION');
  check('formula name', code(await post({ ...req, product: { ...product, nameEn: '=1+1' } })), 'VALIDATION');
  check('authorized update', code(await post(req)), 'OK');
  check('same request again', code(await post(req)), 'OK');
  check('applied once', (await list(token)).data.menuVersion, menu.menuVersion + 1);
  check('reused seq', code(await post({ ...req, product: { ...product, available: p.available } })), 'REPLAY');
  check('stale version', code(await post({ ...req, seq: req.seq + 1 })), 'VERSION_CONFLICT');
  check('restore original', code(await post({ ...req, seq: req.seq + 2, expectedVersion: menu.menuVersion + 1, product: { ...product, available: p.available } })), 'OK');
  await post({ action: 'logout', token });
  check('after logout', code(await post(req)), 'SESSION_INVALID');
  const first = await signIn(); await signIn();
  check('old token after new login', code(await list(first)), 'SESSION_INVALID');
  if (f) {
    for (const [name, field, age] of [['idle expiry', 'last', 31 * 60000], ['absolute expiry', 'created', 9 * 3600000]]) {
      const t = await signIn(), s = JSON.parse(f.store.SESSION);
      s[field] -= age; f.store.SESSION = JSON.stringify(s);
      check(name, code(await post({ ...req, token: t })), 'SESSION_EXPIRED');
    }
    // Every pricing type
    const t = await signIn(); let n = 0;
    for (const id of ['zal-sugar', 'pan-nutella', 'don-lotus', 'waf-oreo', 'cof-mocha']) {
      const m = (await list(t)).data, x = m.products.find(y => y.id === id);
      const prices = Object.fromEntries(x.prices.map(y => [y.option, y.price + 1]));
      await post({ action: 'update', token: t, seq: ++n, expectedVersion: m.menuVersion, product: { id, nameAr: 'اختبار', nameEn: 'Test', available: false, prices } });
      const saved = f.run('buildMenu()').products.find(y => y.id === id);
      check(`${id} saved and public`, JSON.stringify([saved.name.en, saved.available, saved.prices.map(y => y.price)]), JSON.stringify(['Test', false, Object.values(prices)]));
    }
    check('no plaintext password stored', f.store.ADMIN_PASSWORD, undefined);
    for (let i = 0; i < 5; i++) await post({ action: 'login', username: user, password: 'wrong' });
    check('throttled', code(await post({ action: 'login', username: user, password: pass })), 'RATE_LIMITED');
    check('oversized body', code(await post('x'.repeat(5000))), 'BAD_REQUEST');
  }
  console.log(failed ? `${failed} FAILED` : 'All passed');
  process.exitCode = failed ? 1 : 0;
}
if (process.argv[1].endsWith('admin.test.mjs')) await main();
