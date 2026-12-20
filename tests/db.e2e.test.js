// Tests für die geteilte Datenbank: Stempel landen als eigene Dokumente, live und ohne gegenseitiges Überschreiben.
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');
const { chromium, writePage, open, stamp, dbStore } = require('./helpers');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

const page0 = () => writePage(H.buildDoc(H.defaultState()), 'tmp-db.html');

test('Leere Datenbank: App startet mit eingebetteter Liste und schreibt erst bei einer Aktion', async () => {
  const { page, errors } = await open(browser, page0(), { db: true, uid: 'uid-a' });
  await page.getByRole('button', { name: /Person A/ }).click();
  let store = await dbStore(page);
  assert.ok(store['config/main'], 'Anmeldung speichert die Konfiguration');
  assert.equal(store['config/main'].people[0].uid, 'uid-a');
  await stamp(page, 'dw-out');
  store = await dbStore(page);
  const keys = Object.keys(store).filter(k => k.startsWith('stamps/'));
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^stamps\/\d{4}-\d{2}-\d{2}_p1$/);
  assert.equal(store[keys[0]].items[0].t, 'dw-out');
  assert.equal(await page.locator('#save').isHidden(), true, 'kein „gespeichert“-Hinweis');
  assert.equal(await page.evaluate(() => window.__published.length), 0, 'Seite wird nicht mehr neu veröffentlicht');
  assert.deepEqual(errors, []);
});

test('Zwei Geräte: Stempel von B überschreibt die Stempel von A nicht', async () => {
  const a = await open(browser, page0(), { db: true, uid: 'uid-a' });
  await a.page.getByRole('button', { name: /Person A/ }).click();
  await stamp(a.page, 'dw-out'); await stamp(a.page, 'litter');
  const afterA = await dbStore(a.page);
  // B startet mit dem Stand von A (wie dieselbe Datenbank) und stempelt selbst
  const b = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-db2.html'), { db: true, uid: 'uid-b', dbSeed: afterA });
  await b.page.waitForSelector('.gate');
  await b.page.getByRole('button', { name: /Person B/ }).click();
  assert.equal(await b.page.locator('[data-task="dw-out"] .stamp').count(), 1, 'B sieht den Stempel von A');
  await stamp(b.page, 'dw-out');
  const after = await dbStore(b.page);
  const all = H.fromStampDocs(Object.entries(after).filter(([k]) => k.startsWith('stamps/')).map(([, v]) => v));
  assert.equal(all.filter(x => x.by === 'p1').length, 2, 'beide Stempel von A noch da');
  assert.equal(all.filter(x => x.by === 'p2').length, 1);
  assert.equal(after['config/main'].people[0].uid, 'uid-a');
  assert.equal(after['config/main'].people[1].uid, 'uid-b');
  assert.equal(await b.page.locator('.score .num').nth(1).textContent(), '1', 'Punkte von B sofort aktualisiert');
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test('Live: Änderung von außen (anderes Gerät) erscheint ohne Neuladen samt Punktestand', async () => {
  const { page, errors } = await open(browser, page0(), { db: true, uid: 'uid-a' });
  await page.getByRole('button', { name: /Person A/ }).click();
  await stamp(page, 'shower');
  assert.equal(await page.locator('.score .num').first().textContent(), '3');
  // Anderes Gerät schreibt einen Stempel von Person B in die Datenbank
  const today = H.ymd(new Date()), w = H.ymd(H.weekStart(new Date()));
  await page.evaluate(([k, body]) => window.__db.doc(k).set(body), ['stamps/' + w + '_p2', { by: 'p2', w, items: [{ t: 'toilet', d: today, at: '10:00' }] }]);
  await page.waitForFunction(() => document.querySelectorAll('[data-task="toilet"] .stamp').length === 1);
  assert.equal(await page.locator('.score .num').nth(1).textContent(), '3', 'Punkte von B live da');
  assert.equal(await page.locator('.score .num').first().textContent(), '3', 'eigene Punkte bleiben');
  assert.deepEqual(errors, []);
});

test('Stempel entfernen löscht ihn auch in der Datenbank', async () => {
  const { page } = await open(browser, page0(), { db: true, uid: 'uid-a' });
  await page.getByRole('button', { name: /Person A/ }).click();
  await stamp(page, 'shower');
  await page.locator('[data-task="shower"] .stamp').click();
  await page.locator('.hist [data-undo]').click();
  const store = await dbStore(page);
  assert.equal(Object.keys(store).filter(k => k.startsWith('stamps/')).length, 0);
});
