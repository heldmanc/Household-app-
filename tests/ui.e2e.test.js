// Frontend-Tests: jede Funktion der Oberfläche einmal im echten Browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');
const { chromium, writePage, open, lastPublished, stateOf, stamp } = require('./helpers');

let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

const fresh = () => writePage(H.buildDoc(H.defaultState()));

test('Ohne Konto: Auswahl der Person, dann Wochenansicht mit allen Bereichen', async () => {
  const { page, errors } = await open(browser, fresh(), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.equal(await page.locator('section.area').count(), 8);
  assert.match(await page.locator('.hello').textContent(), /Person A/);
  assert.equal(await page.locator('#save').isHidden(), true, 'kein Speicher-Hinweis ohne Problem');
  assert.deepEqual(errors, []);
});

test('Pfote antippen hakt ab, zählt Punkte, Namens-Bubble macht rückgängig', async () => {
  const { page, errors } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  const row = page.locator('[data-task="toilet"]');
  await stamp(page, 'toilet');
  assert.match(await row.locator('.frac').textContent(), /1\/2/);
  assert.equal(await page.locator('.score .num').first().textContent(), '3', 'Toilette = 3 Punkte');
  await stamp(page, 'toilet');
  assert.equal(await row.getAttribute('class').then(c => c.includes('done')), true);
  await row.locator('.stamp').first().click();
  await page.locator('.hist [data-undo]').first().click();
  assert.match(await row.locator('.frac').textContent(), /1\/2/);
  const s = stateOf(await lastPublished(page));
  assert.equal(s.done.filter(x => x.t === 'toilet').length, 1);
  assert.deepEqual(errors, []);
});

test('Anmeldung über Konto wird gespeichert und beim nächsten Öffnen erkannt', async () => {
  const { page } = await open(browser, fresh(), { uid: 'uid-anna' });
  await page.getByRole('button', { name: /Person B/ }).click();
  const html = await lastPublished(page);
  assert.equal(stateOf(html).people[1].uid, 'uid-anna');
  const again = await open(browser, writePage(html, 'tmp-page2.html'), { uid: 'uid-anna' });
  await again.page.waitForSelector('.band');
  assert.match(await again.page.locator('.hello').textContent(), /Person B/);
  // Andere Person sieht B als vergeben
  const other = await open(browser, writePage(html, 'tmp-page3.html'), { uid: 'uid-ben' });
  await other.page.waitForSelector('.gate');
  assert.equal(await other.page.getByRole('button', { name: /Person B/ }).isDisabled(), true);
});

test('Zuständigkeit: „wer?“ wechselt, Bereich übernehmen setzt alle', async () => {
  const { page } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  const who = page.locator('[data-claim="lunch"]');
  await who.click(); assert.match(await who.textContent(), /Person A/);
  await page.locator('[data-take="kueche"]').click();
  assert.equal(await page.locator('[data-finish="kueche"]').count(), 1, '„✓ Fertig“ da');
  assert.equal(await page.locator('[data-take="kueche"]').textContent(), 'Abgeben');
  const s = stateOf(await lastPublished(page));
  assert.equal(s.claims.fridge, 'p1'); assert.equal(s.claims.lunch, 'p1');
  await page.locator('[data-filter="mine"]').click();
  assert.equal(await page.locator('section.area').count(), 2);
});

test('Einstellungen: Personen hinzufügen/umbenennen, Aufgaben anlegen/löschen', async () => {
  const { page, errors } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.fill('#newperson', 'Oma');
  await page.locator('#addperson').click();
  await page.fill('#name-p1', 'Anna'); await page.locator('#name-p1').dispatchEvent('change');
  await page.fill('#newtask', 'Spiegel putzen');
  await page.selectOption('#newarea', 'bad'); await page.selectOption('#newfreq', 'x2');
  await page.locator('#addtask').click();
  await page.locator('[data-node="muell"] summary').click();
  await page.locator('[data-rmtask="paper"]').click();
  await page.locator('#close').click();
  assert.equal(await page.locator('.score').count(), 3);
  assert.equal(await page.locator('[data-task="spiegel-putzen"]').count(), 1);
  assert.equal(await page.locator('[data-task="paper"]').count(), 0);
  const s = stateOf(await lastPublished(page));
  assert.equal(s.people[0].name, 'Anna'); assert.equal(s.people[2].name, 'Oma');
  assert.deepEqual(errors, []);
});

test('Sicherheit: eingeschleustes HTML in Namen wird nur als Text gezeigt', async () => {
  let s = H.renamePerson(H.defaultState(), 'p1', '<img src=x onerror=alert(1)>');
  s = H.addTask(s, 'bad', '<b>fett</b>', 'w');
  const { page, errors } = await open(browser, writePage(H.buildDoc(s)));
  await page.locator('.pcard').first().click();
  assert.equal(await page.locator('.band img').count(), 0);
  assert.match(await page.locator('.hello b').textContent(), /<img/);
  assert.deepEqual(errors, []);
});

test('Mein Profil: Namen ändern, Emoji wählen, eigenes Bild hochladen', async () => {
  const fs = require('fs'), path = require('path');
  const png = path.join(__dirname, 'fixture-avatar.png');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const { page, errors } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#menu').click(); await page.locator('#profile').click();
  await page.fill('#myname', 'Kiki'); await page.locator('#myname').dispatchEvent('change');
  await page.locator('[data-emoji="🦊"]').click();
  assert.match(await page.locator('.pbig').textContent(), /🦊/);
  assert.match(await page.locator('.score').first().textContent(), /🦊/);
  let s = stateOf(await lastPublished(page));
  assert.equal(s.people[0].name, 'Kiki'); assert.equal(s.people[0].emoji, '🦊');
  await page.setInputFiles('#pfile', png);
  await page.waitForSelector('.pbig img.pic');
  await page.waitForTimeout(900);
  s = stateOf(await page.evaluate(() => window.__published.at(-1)));
  assert.match(s.people[0].img, /^data:image\/png;base64,/);
  assert.equal(s.people[0].emoji, undefined);
  await page.locator('#pcat').click();
  assert.equal(await page.locator('.pbig img.pic').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#overlay').count(), 0);
  assert.match(await page.locator('.hello').textContent(), /Kiki/);
  fs.unlinkSync(png);
  assert.deepEqual(errors, []);
});

test('Aufwand: Punkte ändern wirkt sofort auf Punktestand, Symbole sichtbar', async () => {
  const { page, errors } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.match(await page.locator('[data-task="litter"] .tname').textContent(), /💩/);
  assert.match(await page.locator('[data-area="katzen"] .fold').textContent(), /🐱/);
  await stamp(page, 'shower');
  assert.equal(await page.locator('.score .num').first().textContent(), '3');
  await page.locator('#menu').click(); await page.locator('#cfg').click();
  await page.selectOption('[data-min="shower"]', '45');           // 4 Punkte
  await page.locator('[data-dis="shower"][data-v="3"]').click();   // unbeliebt → 5
  assert.equal(await page.locator('[data-cfg="shower"] .badge').textContent(), '5 Pkt');
  await page.locator('#cfgclose').click();
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.fill('#newicon', '🪞'); await page.fill('#newtask', 'Spiegel');
  await page.selectOption('#newpts', '4'); await page.locator('#addtask').click();
  await page.locator('#close').click();
  assert.equal(await page.locator('.score .num').first().textContent(), '5');
  assert.match(await page.locator('[data-task="spiegel"] .tname').textContent(), /🪞/);
  assert.match(await page.locator('[data-task="spiegel"] .meta').textContent(), /4 Pkt/);
  const s = stateOf(await lastPublished(page));
  assert.equal(s.tasks.find(t => t.id === 'shower').pts, 5);
  assert.deepEqual(errors, []);
});

test('Konfigurator: Vorschlag wiederherstellen', async () => {
  const { page, errors } = await open(browser, fresh());
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#menu').click(); await page.locator('#cfg').click();
  await page.locator('[data-dis="litter"][data-v="1"]').click();
  assert.equal(await page.locator('[data-cfg="litter"] .badge').textContent(), '1 Pkt');
  await page.locator('#cfgreset').click();
  assert.equal(await page.locator('[data-cfg="litter"] .badge').textContent(), '2 Pkt');
  assert.equal(await page.locator('[data-dis="litter"][data-v="3"]').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#overlay').count(), 0);
  assert.deepEqual(errors, []);
});

test('Diagnose: Fehler wird protokolliert, Hinweis erscheint einmal, Bericht-Link ist vorausgefüllt', async () => {
  const { page } = await open(browser, fresh(), { db: true, uid: 'uid-a' });
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.equal(await page.locator('.errbar').count(), 0, 'ohne Fehler kein Hinweis');
  // Datenbank lehnt Schreiben ab → Fehler sichtbar und im Protokoll
  await page.evaluate(() => { window.__db.doc = (p => { const d = p; return path => ({ ...d(path), set: async () => { throw { code: 'unavailable', message: 'Testausfall' }; } }); })(window.__db.doc); });
  await page.locator('[data-stamp="shower"]').click();
  await page.waitForFunction(() => /fehlgeschlagen/.test(document.querySelector('#save').textContent));
  await page.locator('#menu').click(); await page.locator('#settings').click(); await page.locator('#close').click(); // neu zeichnen
  assert.equal(await page.locator('.errbar').count(), 1, 'Hinweis „Es gab einen Fehler“');
  const href = await page.locator('#errya').getAttribute('href');
  assert.match(href, /^https:\/\/github\.com\/heldmanc\/Household-app-\/issues\/new\?labels=diagnose&title=Diagnose%20/);
  assert.match(decodeURIComponent(href), /\[speichern\] unavailable: Testausfall/);
  assert.doesNotMatch(decodeURIComponent(href), /Dusche|Person A/, 'keine Inhalte im Bericht');
  await page.locator('#errno').click();
  assert.equal(await page.locator('.errbar').count(), 0, 'nach „Nein“ weg');
  await page.locator('#menu').click(); await page.locator('#settings').click();
  assert.match(await page.locator('#diag').textContent(), /Unser Haushalt \d+\.\d+\.\d+[\s\S]*Testausfall/);
  assert.equal(await page.locator('#report').count(), 1);
});

test('Stempel-Reihe: nur der letzte mit Name und Zeit, frühere als Badges in Reihenfolge', async () => {
  let s = H.defaultState();
  const today = H.ymd(new Date());
  s = H.addDone(s, 'dw-out', 'p1', today, '08:00');
  s = H.addDone(s, 'dw-out', 'p2', today, '12:00');
  s = H.addDone(s, 'dw-out', 'p1', today, '19:00');
  const { page, errors } = await open(browser, writePage(H.buildDoc(s)));
  await page.getByRole('button', { name: /Person A/ }).click();
  const row = page.locator('[data-task="dw-out"]');
  assert.equal(await row.locator('.stamp.mini').count(), 2);
  assert.equal(await row.locator('.stamp.last').count(), 1);
  assert.match(await row.locator('.stamp.last').textContent(), /Person A · \w\w 19:00/);
  assert.equal((await row.locator('.stamp.mini').allTextContents()).join('').trim(), '', 'Badges ohne Text/Zeit');
  const labels = await row.locator('.stamp.mini').evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
  assert.match(labels[0], /Person A.*08:00/); assert.match(labels[1], /Person B.*12:00/);
  await row.locator('.stamp.mini').first().click();
  assert.equal(await page.locator('.hist li').count(), 3, 'Badge öffnet Detailansicht');
  assert.deepEqual(errors, []);
});

test('Kompakter Kopf: Profilbild oben rechts, Punkte insgesamt als Chips, Erklärung als Modal', async () => {
  let s = H.addDone(H.defaultState(), 'shower', 'p1', '2025-03-03');      // alter Stempel zählt insgesamt
  const { page, errors } = await open(browser, writePage(H.buildDoc(s)));
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.equal(await page.locator('.week, #prev, .fair, .track').count(), 0, 'Datum, Balken und Text weg');
  await stamp(page, 'litter');
  assert.equal(await page.locator('.score .num').first().textContent(), '5', 'insgesamt 3 + 2');
  assert.match(await page.locator('.score .wk').first().getAttribute('aria-label'), /\+2 diese Woche/);
  assert.equal(await page.locator('.score.lead').count(), 1, 'Krone für die Führung');
  await page.locator('#menu').click(); await page.locator('#profile').click();
  assert.equal(await page.locator('#ph').count(), 1, 'Profilbild öffnet Profil');
  await page.keyboard.press('Escape');
  await page.locator('#menu').click(); await page.locator('#explain').click();
  assert.match(await page.locator('#eh').textContent(), /So funktioniert/);
  assert.match(await page.locator('.sheet').textContent(), /Punkte[\s\S]*Übernehmen[\s\S]*Haushalts-Check/);
  await page.locator('#eclose').click();
  assert.equal(await page.locator('#overlay').count(), 0);
  assert.deepEqual(errors, []);
});

test('Bereiche auf- und zuklappen, einzeln und alle, bleibt gemerkt', async () => {
  const { page, errors } = await open(browser, fresh(), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('[data-fold="alltag"]').click();
  assert.equal(await page.locator('[data-area="alltag"] .task').count(), 0, 'Alltag zu');
  assert.ok(await page.locator('[data-area="kueche"] .task').count() > 0, 'Küche offen');
  assert.equal(await page.locator('[data-fold="alltag"]').getAttribute('aria-expanded'), 'false');
  await page.reload(); await page.waitForSelector('.band');
  assert.equal(await page.locator('[data-area="alltag"] .task').count(), 0, 'nach Neuladen weiter zu');
  await page.locator('#foldall').click();
  assert.equal(await page.locator('.area .task').count(), 0, 'alle zu');
  await page.locator('#foldall').click();
  assert.ok(await page.locator('[data-area="alltag"] .task').count() > 0, 'alle auf');
  assert.deepEqual(errors, []);
});

test('Haushalts-Check: Termin wählen, Erinnerung, „Besprochen“ plant den nächsten', async () => {
  const t = new Date(), y = H.ymd(H.addDays(t, -1));
  const { page, errors } = await open(browser, writePage(H.buildDoc(H.setReview(H.defaultState(), y))));
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.match(await page.locator('.checkin').textContent(), /Fällig: Haushalts-Check/);
  await page.locator('#reviewdone').click();
  assert.equal(await page.locator('.checkin').count(), 0);
  assert.match(await page.locator('#review').getAttribute('aria-label'), /Haushalts-Check/);
  await page.locator('#review').click();
  assert.equal(await page.locator('#rdate').inputValue(), H.ymd(H.addDays(t, 28)));
  await page.locator('[data-rin="7"]').click();
  assert.match(await page.locator('.sheet a[href^="https://calendar.google.com/"]').getAttribute('href'), /Haushalts-Check/);
  await page.locator('#rclose').click();
  assert.equal(await page.locator('.checkin').count(), 0, 'in 7 Tagen noch keine Erinnerung');
  assert.deepEqual(errors, []);
});

test('Name der App: in den Einstellungen änderbar, Zähler steht direkt unter dem Titel', async () => {
  const { page, errors } = await open(browser, fresh(), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  assert.match(await page.locator('.tblock .openline').textContent(), /offen diese Woche/);
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.fill('#apptitle', 'Katzenhaus'); await page.locator('#apptitle').dispatchEvent('change');
  await page.locator('#close').click();
  assert.match(await page.locator('h1').textContent(), /^Katzenhaus/);
  await page.reload(); await page.waitForSelector('.band');
  assert.match(await page.locator('h1').textContent(), /^Katzenhaus/, 'bleibt gespeichert');
  assert.deepEqual(errors, []);
});

test('App-Einstellungen: Baum aus Bereichen und Aufgaben bearbeiten', async () => {
  const { page, errors } = await open(browser, fresh(), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  await page.locator('#menu').click(); await page.locator('#settings').click();
  await page.locator('[data-node="wohnen"] summary').click();
  await page.fill('[data-tname="plants"]', 'Pflanzen gießen 🌱'); await page.locator('[data-tname="plants"]').dispatchEvent('change');
  assert.equal(await page.locator('[data-node="wohnen"]').getAttribute('open'), '', 'Ordner bleibt offen');
  await page.fill('#newareaname', 'Balkon'); await page.fill('#newareaicon', '🌿'); await page.locator('#addarea').click();
  await page.selectOption('[data-tarea="plants"]', 'balkon');
  await page.selectOption('[data-tfreq="plants"]', 'x2');
  assert.equal(await page.locator('[data-rmarea="kueche"]').isDisabled(), true, 'volle Bereiche nicht löschbar');
  await page.locator('[data-node="eingang"] summary').click();
  await page.fill('[data-aname="eingang"]', 'Flur'); await page.locator('[data-aname="eingang"]').dispatchEvent('change');
  await page.locator('#close').click();
  assert.equal(await page.locator('[data-area="balkon"] [data-task="plants"]').count(), 1, 'verschoben');
  assert.match(await page.locator('[data-task="plants"] .tname').textContent(), /Pflanzen gießen 🌱/);
  assert.match(await page.locator('[data-task="plants"] .meta').textContent(), /2× pro Woche/);
  assert.match(await page.locator('[data-area="eingang"] .fold').textContent(), /Flur/);
  assert.match(await page.locator('[data-area="balkon"] .fold').textContent(), /🌿/);
  assert.deepEqual(errors, []);
});

test('Expand/Collapse-Icon ist mittig', async () => {
  const { page } = await open(browser, fresh(), { withPlatform: false });
  await page.getByRole('button', { name: /Person A/ }).click();
  const [b, i] = await Promise.all([page.locator('#foldall').boundingBox(), page.locator('#foldall svg').boundingBox()]);
  assert.ok(Math.abs((b.x + b.width / 2) - (i.x + i.width / 2)) < 1.5 && Math.abs((b.y + b.height / 2) - (i.y + i.height / 2)) < 1.5, 'zentriert');
});
