// Nutzer-Tests (automatisiert): ganze Abläufe aus Sicht echter Nutzer, inkl. Handy und Tastatur.
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');
const { chromium, writePage, open, lastPublished, stateOf } = require('./helpers');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

test('Journey: Zwei Personen teilen sich eine Woche auf zwei Geräten', async () => {
  // Anna richtet ein
  const a = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j1.html'), { uid: 'uid-anna' });
  await a.page.getByRole('button', { name: /Person A/ }).click();
  await a.page.locator('#settings').click();
  await a.page.fill('#name-p1', 'Anna'); await a.page.locator('#name-p1').dispatchEvent('change');
  await a.page.fill('#name-p2', 'Ben'); await a.page.locator('#name-p2').dispatchEvent('change');
  await a.page.locator('#close').click();
  await a.page.locator('[data-take="katzen"]').click();
  await a.page.locator('[data-claim="lunch"]').click();
  await a.page.locator('[data-task="litter"] .check').click();
  const afterAnna = await lastPublished(a.page);

  // Ben öffnet dieselbe Seite auf seinem Handy
  const b = await open(browser, writePage(afterAnna, 'tmp-j2.html'), { uid: 'uid-ben', viewport: { width: 390, height: 844 } });
  await b.page.waitForSelector('.gate');
  assert.equal(await b.page.getByRole('button', { name: /Anna/ }).isDisabled(), true, 'Annas Platz ist vergeben');
  await b.page.getByRole('button', { name: /Ben/ }).click();
  assert.match(await b.page.locator('[data-task="litter"] .entries').textContent(), /Anna/);
  assert.equal(await b.page.locator('[data-take="katzen"]').textContent(), 'Anna');
  await b.page.locator('[data-claim="dinner"]').click();
  await b.page.locator('[data-task="dw-out"] .check').click();
  await b.page.locator('[data-task="shop"] .check').click();
  const s = stateOf(await lastPublished(b.page));
  assert.equal(s.claims.lunch, 'p1'); assert.equal(s.claims.dinner, 'p2');
  const sc = H.scores(s, H.weekStart(new Date()));
  assert.deepEqual(sc, { p1: 2, p2: 3 }, 'Katzenklo 2 Pkt; Spülmaschine 1 + Picnic 2');
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test('Journey: Haushalt mit drei Personen, eine zieht wieder aus', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j3.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#settings').click();
  await page.fill('#newperson', 'Mitbewohnerin'); await page.locator('#addperson').click();
  await page.locator('#close').click();
  await page.locator('[data-claim="glass"]').click(); // ich
  await page.locator('[data-claim="glass"]').click(); // Person B
  await page.locator('[data-claim="glass"]').click(); // Mitbewohnerin
  assert.equal(await page.locator('[data-claim="glass"]').textContent(), 'M');
  await page.locator('#settings').click();
  await page.locator('[data-rmperson="p3"]').click();
  await page.locator('#close').click();
  assert.equal(await page.locator('[data-claim="glass"]').textContent(), 'wer?');
  assert.equal(await page.locator('.score').count(), 2);
  assert.deepEqual(errors, []);
});

test('Handy (390 px): nichts ragt seitlich heraus, alle Knöpfe groß genug', async () => {
  const { page } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j4.html'), { viewport: { width: 390, height: 844 } });
  await page.getByRole('button', { name: /Person A/ }).click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, 'seitlicher Überlauf: ' + overflow + 'px');
  const small = await page.$$eval('.check, .who, .chip, .pill, .take', els => els.map(e => e.getBoundingClientRect()).filter(r => r.height < 40 || r.width < 40).length);
  assert.equal(small, 0, 'zu kleine Tippflächen');
  await page.screenshot({ path: 'tests/shots/mobile.png', fullPage: false });
});

test('Nur mit Tastatur bedienbar', async () => {
  const { page } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j5.html'));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // erste Person wählen
  await page.waitForSelector('.band');
  await page.locator('[data-task="lunch"] .check').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('[data-task="lunch"] .stamp').count(), 1);
  await page.locator('#settings').focus(); await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#overlay').count(), 0);
});

test('Dunkles Design ist lesbar (Kontrast Text/Hintergrund)', async () => {
  const { page, ctx } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j6.html'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: /Person A/ }).click();
  const ratio = await page.evaluate(() => {
    const rgb = c => c.match(/\d+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    const L = c => { const [r, g, b] = rgb(c); return .2126 * r + .7152 * g + .0722 * b; };
    const el = document.querySelector('.tname'), cs = getComputedStyle(el);
    const bg = getComputedStyle(document.querySelector('.area')).backgroundColor;
    const [a, b] = [L(cs.color), L(bg)].sort((x, y) => y - x);
    return (a + .05) / (b + .05);
  });
  assert.ok(ratio >= 4.5, 'Kontrast ' + ratio.toFixed(2));
  await page.screenshot({ path: 'tests/shots/dark.png' });
});

test('Journey: Spülmaschine mehrmals am Tag ausräumen, Strichliste pro Person', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j7.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  const row = page.locator('[data-task="dw-out"]');
  for (let i = 0; i < 3; i++) await row.locator('.check').click();
  assert.equal(await row.locator('.days').count(), 0, 'keine Tagespunkte');
  assert.equal(await row.locator('.stamp').count(), 3, 'drei Stempel');
  assert.match(await row.locator('.meta').textContent(), /Person A 3×/);
  await row.locator('.stamp').first().click(); // einmal zurück
  assert.equal(await row.locator('.stamp').count(), 2);
  assert.match(await row.locator('.meta').textContent(), /Person A 2×/);
  assert.deepEqual(errors, []);
});

test('Journey: ganze Kachel antippen setzt Stempel, nochmal antippen macht sie wieder leer', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j8.html'), { uid: 'uid-x' });
  await page.getByRole('button', { name: /Person A/ }).click();
  const row = page.locator('[data-task="shower"]');
  await row.locator('.tname').click();                  // Titel, nicht die Pfote
  assert.equal(await row.locator('.stamp').count(), 1);
  assert.equal(await page.locator('.score .num').first().textContent(), '3', 'Punkte sofort sichtbar');
  await row.locator('.meta').click();                   // aus Versehen nochmal
  assert.equal(await row.locator('.stamp').count(), 0, 'wieder leer');
  await row.click({ position: { x: 200, y: 10 } });     // und wieder an
  assert.equal(await row.locator('.stamp').count(), 1);
  const html = await lastPublished(page);
  assert.equal(stateOf(html).done.length, 1, 'Stempel ist gespeichert');
  // Nach dem Neuladen (so wie nach dem Speichern) ist der Stempel noch da
  const again = await open(browser, writePage(html, 'tmp-j9.html'), { uid: 'uid-x' });
  await again.page.waitForSelector('.band');
  assert.equal(await again.page.locator('[data-task="shower"] .stamp').count(), 1);
  assert.equal(await again.page.locator('.score .num').first().textContent(), '3');
  assert.deepEqual([...errors, ...again.errors], []);
});

test('Journey: Spülmaschine über „wer?“ mehrmals eintragen, Knopf wird danach wieder leer', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j10.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  const btn = () => page.locator('[data-stamp="dw-out"]');
  await btn().click();
  assert.equal(await btn().locator('svg, img, .emo').count() > 0, true, 'zeigt kurz mich');
  await page.waitForFunction(() => document.querySelectorAll('[data-task="dw-out"] .stamp').length === 1);
  assert.equal(await btn().textContent(), 'wer?', 'wieder leer');
  await btn().click();
  await page.waitForFunction(() => document.querySelectorAll('[data-task="dw-out"] .stamp').length === 2);
  assert.equal(await btn().textContent(), 'wer?');
  assert.deepEqual(errors, []);
});
