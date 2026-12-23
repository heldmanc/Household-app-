// Nutzer-Tests (automatisiert): ganze Abläufe aus Sicht echter Nutzer, inkl. Handy und Tastatur.
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');
const { chromium, writePage, open, lastPublished, stateOf, stamp } = require('./helpers');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

test('Journey: Zwei Personen teilen sich eine Woche auf zwei Geräten', async () => {
  // Anna richtet ein
  const a = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j1.html'), { uid: 'uid-anna' });
  await a.page.getByRole('button', { name: /Person A/ }).click();
  await a.page.locator('#menu').click(); await a.page.locator('#settings').click();
  await a.page.fill('#name-p1', 'Anna'); await a.page.locator('#name-p1').dispatchEvent('change');
  await a.page.fill('#name-p2', 'Ben'); await a.page.locator('#name-p2').dispatchEvent('change');
  await a.page.locator('#close').click();
  await a.page.locator('[data-take="katzen"]').click();
  await a.page.locator('[data-claim="lunch"]').click();
  await stamp(a.page, 'litter');
  const afterAnna = await lastPublished(a.page);

  // Ben öffnet dieselbe Seite auf seinem Handy
  const b = await open(browser, writePage(afterAnna, 'tmp-j2.html'), { uid: 'uid-ben', viewport: { width: 390, height: 844 } });
  await b.page.waitForSelector('.gate');
  assert.equal(await b.page.getByRole('button', { name: /Anna/ }).isDisabled(), true, 'Annas Platz ist vergeben');
  await b.page.getByRole('button', { name: /Ben/ }).click();
  assert.match(await b.page.locator('[data-task="litter"] .entries').textContent(), /Anna/);
  assert.match(await b.page.locator('[data-area="katzen"] .taken').textContent(), /Anna ist dran/);
  await b.page.locator('[data-claim="dinner"]').click();
  await stamp(b.page, 'dw-out');
  await stamp(b.page, 'shop');
  const s = stateOf(await lastPublished(b.page));
  assert.equal(s.claims.lunch, 'p1'); assert.equal(s.claims.dinner, 'p2');
  const sc = H.scores(s, H.weekStart(new Date()));
  assert.deepEqual(sc, { p1: 2, p2: 3 }, 'Katzenklo 2 Pkt; Spülmaschine 1 + Picnic 2');
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test('Journey: Haushalt mit drei Personen, eine zieht wieder aus', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j3.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.fill('#newperson', 'Mitbewohnerin'); await page.locator('#addperson').click();
  await page.locator('#close').click();
  await page.locator('[data-claim="glass"]').click(); // ich
  await page.locator('[data-claim="glass"]').click(); // Person B
  await page.locator('[data-claim="glass"]').click(); // Mitbewohnerin
  assert.match(await page.locator('[data-claim="glass"]').textContent(), /Mitbewohnerin/);
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.locator('[data-rmperson="p3"]').click();
  await page.locator('#close').click();
  assert.equal(await page.locator('[data-claim="glass"]').textContent(), '+ zuständig');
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
  await page.locator('[data-stamp="lunch"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('[data-task="lunch"] .stamp').length === 1);
  assert.equal(await page.locator('[data-task="lunch"] .stamp').count(), 1);
  await page.locator('#menu').focus(); await page.keyboard.press('Enter');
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
  for (let i = 0; i < 3; i++) await stamp(page, 'dw-out');
  assert.equal(await row.locator('.days').count(), 0, 'keine Tagespunkte');
  assert.equal(await row.locator('.stamp').count(), 3, 'drei Stempel');
  assert.match(await row.locator('.meta').textContent(), /Person A 3×/);
  await row.locator('.stamp').first().click(); await page.locator('.hist [data-undo]').first().click(); // Detail → einen entfernen
  assert.equal(await row.locator('.stamp').count(), 2);
  assert.match(await row.locator('.meta').textContent(), /Person A 2×/);
  assert.deepEqual(errors, []);
});

test('Journey: Kachel antippen stempelt jedes Mal, Stempel antippen nimmt einen zurück', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j8.html'), { uid: 'uid-x' });
  await page.getByRole('button', { name: /Person A/ }).click();
  const row = page.locator('[data-task="dinner"]');
  const n = c => page.waitForFunction(k => document.querySelectorAll('[data-task="dinner"] .stamp').length === k, c);
  await row.locator('.tname').click(); await n(1);       // Titel antippen
  await row.locator('.tname').click(); await n(2);       // nochmal = zweiter Stempel
  assert.equal(await page.locator('.score .num').first().textContent(), '6', 'jeder Stempel zählt (2 × 3 Punkte)');
  assert.equal(await row.locator('.days').count(), 0, 'keine Wochenpunkte mehr');
  await row.locator('.stamp').first().click();          // Detailansicht
  assert.equal(await page.locator('.hist li').count(), 2, 'Verlauf mit beiden Stempeln');
  assert.match(await page.locator('.hist li').first().textContent(), /Person A.*\d{2}:\d{2} Uhr/s, 'mit Datum und Uhrzeit');
  await page.locator('.hist [data-undo]').first().click(); await n(1); // aus Versehen → einen entfernen
  await page.keyboard.press('Escape');
  const html = await lastPublished(page);
  assert.equal(stateOf(html).done.length, 1, 'Stempel ist gespeichert');
  const again = await open(browser, writePage(html, 'tmp-j9.html'), { uid: 'uid-x' });
  await again.page.waitForSelector('.band');
  assert.equal(await again.page.locator('[data-task="dinner"] .stamp').count(), 1);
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

test('Journey: Bad übernehmen, fertig abhaken, danach wieder frei für alle', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j11.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('[data-take="bad"]').click();
  assert.equal(await page.locator('[data-finish="bad"]').count(), 1, '„✓ Fertig“ erscheint');
  assert.match(await page.locator('[data-task="shower"] .owner').textContent(), /Person A/);
  await page.locator('[data-finish="bad"]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-area="bad"] .stamp').length === 6);
  assert.equal(await page.locator('[data-take="bad"]').textContent(), 'Übernehmen', 'wieder frei');
  assert.equal(await page.locator('[data-area="bad"] .cnt').textContent(), '3/6', '2×-pro-Woche-Aufgaben stehen danach bei 1/2');
  assert.equal(await page.locator('.score .num').first().textContent(), String(3 + 1 + 2 + 3 + 1 + 1), 'Punkte aller Bad-Aufgaben');
  assert.deepEqual(errors, []);
});

test('Journey: Bereich, den jemand anderes übernommen hat, zeigt „ist dran“', async () => {
  const s = H.claimArea(H.renamePerson(H.defaultState(), 'p2', 'Ben'), 'bad', 'p2');
  const { page } = await open(browser, writePage(H.buildDoc(s), 'tmp-j12.html'));
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.match(await page.locator('[data-area="bad"] .taken').textContent(), /Ben ist dran/);
  assert.equal(await page.locator('[data-finish="bad"]').count(), 0);
  await stamp(page, 'shower'); // Mitmachen geht trotzdem
  assert.match(await page.locator('[data-area="bad"] .taken').textContent(), /Ben ist dran/, 'Bens Vorhaben bleibt');
});

test('Eigenständige App (ohne Claude): Stempel und Namen bleiben nach Neuladen auf dem Gerät', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-j13.html'), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  await stamp(page, 'shower');
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.fill('#name-p1', 'Christian'); await page.locator('#name-p1').dispatchEvent('change');
  await page.locator('#close').click();
  await page.reload(); await page.waitForSelector('.band');
  assert.equal(await page.locator('[data-task="shower"] .stamp').count(), 1, 'Stempel noch da');
  assert.match(await page.locator('.hello').textContent(), /Christian/);
  assert.equal(await page.locator('.score .num').first().textContent(), '3');
  assert.deepEqual(errors, []);
});

test('Journey: Vertippt bei „Fertig“: sofort und später zurücknehmen, auch mit Abgleich', async () => {
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.defaultState()), 'tmp-undo.html'), { uid: 'uid-anna', db: true, viewport: { width: 360, height: 740 } });
  await page.getByRole('button', { name: /Person A/ }).click();
  const total = () => page.locator('.score .num').first().textContent();
  const fertig = async () => { await page.locator('[data-finish="bad"]').click(); await page.waitForFunction(() => document.querySelector('.score .num').textContent !== '0'); };
  await page.locator('[data-take="bad"]').click(); await fertig();
  await page.waitForTimeout(600); // Abgleich zeichnet neu, der Knopf muss bleiben
  const box = await page.locator('#undo').boundingBox();
  assert.ok(box.height >= 40 && box.x >= 0 && box.x + box.width <= 360, 'Knopf passt aufs Handy');
  assert.equal(await page.evaluate(() => { const r = q => document.querySelector('[data-area="bad"] ' + q).getBoundingClientRect(), l = r('.load'), k = r('[data-unfinish]'); return l.right <= k.left || l.bottom <= k.top; }), true, 'Knopf überdeckt die Punkte nicht');
  if (process.env.BILD) await page.screenshot({ path: process.env.BILD });
  await page.locator('#undo').click();
  assert.equal(await total(), '0'); assert.equal(await page.locator('[data-finish="bad"]').count(), 1, 'wieder bei mir');
  await fertig(); await page.waitForTimeout(8300);
  assert.equal(await page.locator('#toast.show').count(), 0);
  await page.locator('[data-unfinish="bad"]').click();
  assert.equal(await total(), '0'); assert.equal(await page.locator('[data-unfinish="bad"]').count(), 0);
  await stamp(page, 'litter'); await page.locator('#undo').click();
  assert.equal(await page.locator('[data-task="litter"] .stamp').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 360), true);
  assert.deepEqual(errors, []);
});
