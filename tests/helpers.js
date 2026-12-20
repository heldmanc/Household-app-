// Gemeinsame Helfer für Browser-Tests: echte Seite, nachgebildete Claude-Plattform.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Schreibt ein Dokument (wie es die App veröffentlicht) als Testseite neben app.js/logic.js.
function writePage(html, name = 'tmp-page.html') {
  const p = path.join(ROOT, name);
  fs.writeFileSync(p, html);
  return 'file://' + p;
}

// Simuliert die Plattform: artifact.publish und user.id. uid = null → ohne Konto.
function platformScript({ uid = 'uid-test', withPlatform = true, db = false, dbSeed = {} } = {}) {
  if (!withPlatform) return '';
  return `window.__published = [];
  ${db ? `window.__dbStore = ${JSON.stringify(dbSeed)}; window.__dbWrites = 0;
  ${mockDb.toString()}
  window.__db = mockDb(window.__dbStore);` : 'window.__db = null;'}
  window.claude = { use: name => Promise.resolve(
    name === 'artifact' ? { publish: async html => { window.__published.push(html); } } :
    name === 'db' ? window.__db :
    name === 'user' ? (${JSON.stringify(uid)} ? { id: async () => ${JSON.stringify(uid)} } : null) : null) };`;
}

// Kleine Nachbildung der Plattform-Datenbank (doc/collection, set/delete, onSnapshot live)
function mockDb(store) {
  const subs = [];
  const meta = { fromCache: false, hasPendingWrites: false };
  const snapDoc = path => ({ id: path.split('/').pop(), exists: path in store, data: () => store[path] && JSON.parse(JSON.stringify(store[path])), metadata: meta });
  const inColl = (c, p) => p.startsWith(c + '/') && p.split('/').length === c.split('/').length + 1;
  const snapColl = c => { const docs = Object.keys(store).filter(p => inColl(c, p)).sort().map(snapDoc); return { docs, size: docs.length, empty: !docs.length, metadata: meta, docChanges: () => [] }; };
  const notify = () => subs.forEach(s => setTimeout(() => s()));
  const doc = path => ({ id: path.split('/').pop(), path,
    get: async () => snapDoc(path),
    set: async body => { if (typeof body !== 'object' || Array.isArray(body)) throw { code: 'invalid_argument' }; store[path] = JSON.parse(JSON.stringify(body)); window.__dbWrites++; notify(); },
    delete: async () => { delete store[path]; window.__dbWrites++; notify(); },
    onSnapshot: next => { const f = () => next(snapDoc(path)); subs.push(f); setTimeout(f); return () => {}; } });
  const collection = c => ({ path: c, doc: id => doc(c + '/' + (id || Math.random().toString(36).slice(2))),
    get: async () => snapColl(c),
    onSnapshot: next => { const f = () => next(snapColl(c)); subs.push(f); setTimeout(f); return () => {}; } });
  return { doc, collection };
}

async function open(browser, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(platformScript(opts));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.goto(url);
  return { page, ctx, errors };
}

// Wartet, bis die entprellte Speicherung gelaufen ist, und gibt das letzte Dokument zurück.
async function lastPublished(page) {
  await page.waitForFunction(() => window.__published && window.__published.length > 0, null, { timeout: 5000 });
  await page.waitForTimeout(800);
  return page.evaluate(() => window.__published[window.__published.length - 1]);
}

const stateOf = html => JSON.parse(html.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1]);

// Einstempeln wie ein Nutzer: „wer?“ antippen und warten, bis der Stempel erscheint.
async function stamp(page, taskId) {
  const sel = `[data-task="${taskId}"] .stamp`;
  const before = await page.locator(sel).count();
  await page.locator(`[data-stamp="${taskId}"]`).click();
  await page.waitForFunction(([s, n]) => document.querySelectorAll(s).length > n, [sel, before]);
}

async function dbStore(page) {
  await page.waitForTimeout(300);
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__dbStore)));
}

module.exports = { stamp, dbStore, chromium, writePage, open, lastPublished, stateOf, ROOT };
