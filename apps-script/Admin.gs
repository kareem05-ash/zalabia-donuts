// Authenticated admin API (POST only). Secrets live in Script Properties, never in Git.
const IDLE_MS = 30 * 60000, MAX_MS = 8 * 3600000, ROUNDS = 1000;
const props = () => PropertiesService.getScriptProperties();
const hex = bytes => bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
const hmac = (value, key) => hex(Utilities.computeHmacSha256Signature(value, key, Utilities.Charset.UTF_8));
function hashPassword(password, salt, pepper) {
  let h = salt;
  for (let i = 0; i < ROUNDS; i++) h = hmac(h + password, pepper);
  return h;
}
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
// Set ADMIN_USERNAME and ADMIN_PASSWORD in Project Settings > Script Properties, then run this once.
function setupAdmin() {
  const p = props(), user = p.getProperty('ADMIN_USERNAME'), pass = p.getProperty('ADMIN_PASSWORD');
  if (!user || !pass || pass.length < 16) throw new Error('Set ADMIN_USERNAME and an ADMIN_PASSWORD of 16+ characters.');
  const salt = Utilities.getUuid(), pepper = Utilities.getUuid() + Utilities.getUuid();
  p.setProperties({ ADMIN_SALT: salt, ADMIN_PEPPER: pepper, ADMIN_HASH: hashPassword(pass, salt, pepper) });
  ['ADMIN_PASSWORD', 'SESSION', 'FAILS'].forEach(k => p.deleteProperty(k));
}

function doPost(e) {
  let body;
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    let req;
    try {
      const raw = e.postData.contents;
      if (raw.length <= 4000) req = JSON.parse(raw);
    } catch (x) {}
    if (!req || ['login', 'list', 'update', 'logout'].indexOf(req.action) < 0) body = fail('BAD_REQUEST', 'Bad request');
    else if (!(locked = lock.tryLock(10000))) body = fail('BUSY', 'Try again');
    else body = req.action === 'login' ? login(req) : withSession(req);
  } catch (error) {
    console.error(error.message);
    body = fail('SERVER_ERROR', 'Request failed');
  } finally {
    if (locked) lock.releaseLock();
  }
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

function login(req) {
  const p = props(), now = Date.now();
  const fails = JSON.parse(p.getProperty('FAILS') || '{"n":0,"until":0}');
  if (now < fails.until) return fail('RATE_LIMITED', 'Wait before trying again');
  const u = req.username, pw = req.password, hash = p.getProperty('ADMIN_HASH');
  const ok = hash && typeof u === 'string' && typeof pw === 'string' && u.length <= 64 && pw.length <= 128 &&
    same(hashPassword(pw, p.getProperty('ADMIN_SALT'), p.getProperty('ADMIN_PEPPER')), hash) &
    same(u, p.getProperty('ADMIN_USERNAME'));
  if (!ok) {
    fails.n++;
    if (fails.n >= 5) fails.until = now + Math.min(15, Math.pow(2, fails.n - 5)) * 60000;
    p.setProperty('FAILS', JSON.stringify(fails));
    return fail('AUTH_FAILED', 'Wrong username or password');
  }
  const token = hmac(Utilities.getUuid() + Utilities.getUuid(), p.getProperty('ADMIN_PEPPER'));
  p.deleteProperty('FAILS');
  p.setProperty('SESSION', JSON.stringify({ h: hmac(token, p.getProperty('ADMIN_PEPPER')), created: now, last: now, seq: 0 }));
  return { ok: true, data: { token: token } };
}

function withSession(req) {
  const p = props(), now = Date.now(), s = JSON.parse(p.getProperty('SESSION') || 'null');
  if (!s || typeof req.token !== 'string' || !same(hmac(req.token, p.getProperty('ADMIN_PEPPER')), s.h)) return fail('SESSION_INVALID', 'Sign in again');
  if (now - s.last > IDLE_MS || now - s.created > MAX_MS) {
    p.deleteProperty('SESSION');
    return fail('SESSION_EXPIRED', 'Sign in again');
  }
  if (req.action === 'logout') { p.deleteProperty('SESSION'); return { ok: true, data: {} }; }
  s.last = now;
  let result;
  if (req.action === 'list') result = { ok: true, data: Object.assign(buildMenu(), { lastSeq: s.seq }) };
  else {
    // An exact retry of the last write gets the stored reply and writes nothing.
    const digest = hmac(JSON.stringify(req), p.getProperty('ADMIN_PEPPER'));
    if (digest === s.digest) return s.result;
    if (!Number.isInteger(req.seq) || req.seq <= s.seq) return fail('REPLAY', 'Request already used');
    result = updateProduct(req);
    if (result.ok) { s.seq = req.seq; s.digest = digest; s.result = result; }
  }
  p.setProperty('SESSION', JSON.stringify(s));
  return result;
}

function table(book, name) {
  const sheet = book.getSheetByName(name), rows = sheet.getDataRange().getValues(), head = rows.shift();
  return {
    find: (col, value) => rows.map((r, i) => ({ row: i + 2, get: c => r[head.indexOf(c)] })).filter(o => String(o.get(col)).trim() === value),
    set: (row, col, value) => {
      if (head.indexOf(col) < 0) throw new Error('Missing column ' + col);
      sheet.getRange(row, head.indexOf(col) + 1).setValue(value);
    }
  };
}

// Validates everything first, then writes. One product per request.
function updateProduct(req) {
  const book = SpreadsheetApp.openById(props().getProperty('SPREADSHEET_ID'));
  const products = table(book, 'Products'), prices = table(book, 'Prices'), config = table(book, 'Config');
  const version = config.find('key', 'menu_version')[0];
  if (!version || req.expectedVersion !== version.get('value')) return fail('VERSION_CONFLICT', 'Menu changed; reload');
  const d = req.product || {};
  const found = typeof d.id === 'string' ? products.find('product_id', d.id) : [];
  const rule = found.length === 1 && RULES[found[0].get('category_id')];
  const name = v => typeof v === 'string' && v === v.trim() && v.length >= 1 && v.length <= 60 && !/^[=+\-@']|[\u0000-\u001f]/.test(v);
  if (!rule || !name(d.nameAr) || !name(d.nameEn) || typeof d.available !== 'boolean' || !d.prices ||
      Object.keys(d.prices).length !== rule[1].length) return fail('VALIDATION', 'Invalid product data');
  const cells = rule[1].map(code => ({ price: d.prices[code], rows: prices.find('product_id', d.id).filter(x => x.get('option_code') === code) }));
  if (cells.some(c => c.rows.length !== 1 || !Number.isInteger(c.price) || c.price < 1 || c.price > 10000)) return fail('VALIDATION', 'Prices must be whole numbers from 1 to 10000');
  const row = found[0].row;
  products.set(row, 'name_ar', d.nameAr);
  products.set(row, 'name_en', d.nameEn);
  products.set(row, 'available', d.available);
  products.set(row, 'updated_at', new Date().toISOString());
  cells.forEach(c => prices.set(c.rows[0].row, 'price_egp', c.price));
  const next = Number(version.get('value')) + 1;
  config.set(version.row, 'value', next);
  CacheService.getScriptCache().remove('menu');
  return { ok: true, data: { menuVersion: next } };
}

// Testing aid: run from the editor to force the current session past its idle limit.
function expireSessionNow() {
  const s = JSON.parse(props().getProperty('SESSION') || 'null');
  if (s) { s.last = 0; props().setProperty('SESSION', JSON.stringify(s)); }
}
