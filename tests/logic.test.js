// Logik-/"Backend"-Tests: Datenmodell, Rhythmen, Speichern. Ausführen: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');

const MON = new Date(2026, 11, 14); // Mo 14.12.2026
const task = (s, id) => s.tasks.find(t => t.id === id);

test('Woche beginnt am Montag, auch über den Jahreswechsel', () => {
  assert.equal(H.ymd(H.weekStart(new Date(2026, 11, 19))), '2026-12-14');
  assert.equal(H.ymd(H.weekStart(new Date(2026, 11, 20))), '2026-12-14'); // Sonntag
  assert.equal(H.ymd(H.weekStart(new Date(2027, 0, 1))), '2026-12-28');
  assert.equal(H.isoWeek(MON), 51);
  assert.equal(H.isoWeek(new Date(2027, 0, 4)), 1);
});

test('Standardliste enthält alle besprochenen Bereiche und Aufgaben', () => {
  const s = H.defaultState();
  assert.equal(s.areas.length, 8);
  for (const id of ['litter', 'fountain', 'toilet', 'laundry', 'glass', 'lunch', 'dinner', 'shop', 'dw-out', 'towels'])
    assert.ok(task(s, id), id + ' fehlt');
  assert.equal(task(s, 'fountain').freq, 'e2w');
  assert.equal(task(s, 'toilet').freq, 'x2');
  assert.equal(task(s, 'litter').freq, 'daily');
  s.tasks.forEach(t => assert.ok(s.areas.some(a => a.id === t.area), 'Bereich zu ' + t.id));
  assert.equal(new Set(s.tasks.map(t => t.id)).size, s.tasks.length, 'IDs eindeutig');
});

test('Zähl-Aufgaben: 2× pro Woche ist erst nach zwei Erledigungen fertig', () => {
  let s = H.defaultState();
  const t = task(s, 'toilet');
  assert.deepEqual([H.taskStatus(s, t, MON).n, H.taskStatus(s, t, MON).open], [0, true]);
  s = H.addDone(s, 'toilet', 'p1', '2026-12-15');
  assert.equal(H.taskStatus(s, t, MON).open, true);
  s = H.addDone(s, 'toilet', 'p2', '2026-12-18');
  const st = H.taskStatus(s, t, MON);
  assert.equal(st.n, 2); assert.equal(st.complete, true); assert.equal(st.open, false);
});

test('Erledigungen anderer Wochen zählen nicht', () => {
  let s = H.addDone(H.defaultState(), 'shower', 'p1', '2026-12-13'); // Sonntag davor
  assert.equal(H.taskStatus(s, task(s, 'shower'), MON).complete, false);
});

test('Intervall-Aufgaben: alle 2 Wochen fällig, dazwischen nicht', () => {
  let s = H.defaultState();
  const t = task(s, 'fountain');
  assert.equal(H.taskStatus(s, t, MON).due, true, 'noch nie gemacht = fällig');
  s = H.addDone(s, 'fountain', 'p2', '2026-12-16');
  assert.equal(H.taskStatus(s, t, MON).complete, true);
  const next = H.addDays(MON, 7);
  const st = H.taskStatus(s, t, next);
  assert.equal(st.due, false); assert.equal(st.open, false); assert.equal(st.next, '2026-12-30');
  assert.equal(H.taskStatus(s, t, H.addDays(MON, 14)).due, true);
});

test('Abhak-Datum bleibt in der angezeigten Woche', () => {
  assert.equal(H.markDate(MON, new Date(2026, 11, 17)), '2026-12-17');
  assert.equal(H.markDate(MON, new Date(2027, 0, 5)), '2026-12-20');
  assert.equal(H.markDate(MON, new Date(2026, 10, 1)), '2026-12-14');
});

test('Rückgängig entfernt genau einen Eintrag', () => {
  let s = H.defaultState();
  s = H.addDone(s, 'litter', 'p1', '2026-12-15');
  s = H.addDone(s, 'litter', 'p1', '2026-12-15');
  s = H.removeDone(s, { t: 'litter', by: 'p1', d: '2026-12-15' });
  assert.equal(s.done.length, 1);
});

test('Ungültige Eingaben werden abgelehnt', () => {
  const s = H.defaultState();
  assert.throws(() => H.addDone(s, 'gibtsnicht', 'p1', '2026-12-15'));
  assert.throws(() => H.addDone(s, 'litter', 'p9', '2026-12-15'));
  assert.throws(() => H.addTask(s, 'bad', '   ', 'w'));
  assert.throws(() => H.addTask(s, 'bad', 'X', 'stündlich'));
  assert.throws(() => H.addTask(s, 'dachboden', 'X', 'w'));
});

test('Zuständigkeit wechselt: niemand → ich → andere → niemand', () => {
  let s = H.addPerson(H.defaultState(), 'Gast');
  const seq = [];
  for (let i = 0; i < 4; i++) { s = H.cycleClaim(s, 'lunch', 'p2'); seq.push(s.claims.lunch); }
  assert.deepEqual(seq, ['p2', 'p1', 'p3', undefined]);
});

test('Ganzen Bereich übernehmen und wieder freigeben', () => {
  let s = H.claimArea(H.defaultState(), 'kueche', 'p1');
  assert.equal(H.areaOwner(s, 'kueche'), 'p1');
  s.tasks.filter(t => t.area === 'kueche').forEach(t => assert.equal(s.claims[t.id], 'p1'));
  s = H.claimArea(s, 'kueche', 'p1');
  assert.equal(H.areaOwner(s, 'kueche'), undefined);
});

test('Aufgabe hinzufügen erzeugt eindeutige ID, Löschen räumt Verlauf auf', () => {
  let s = H.addTask(H.defaultState(), 'bad', 'Spiegel putzen', 'w');
  s = H.addTask(s, 'bad', 'Spiegel putzen', 'x2');
  const ids = s.tasks.filter(t => t.name === 'Spiegel putzen').map(t => t.id);
  assert.deepEqual(ids, ['spiegel-putzen', 'spiegel-putzen-2']);
  s = H.addDone(s, 'spiegel-putzen', 'p2', '2026-12-15');
  s = H.cycleClaim(s, 'spiegel-putzen', 'p2');
  s = H.removeTask(s, 'spiegel-putzen');
  assert.equal(s.done.some(x => x.t === 'spiegel-putzen'), false);
  assert.equal('spiegel-putzen' in s.claims, false);
});

test('Punktestand pro Person: gewichtet nach Aufwand, nur diese Woche', () => {
  let s = H.defaultState();
  s = H.addDone(s, 'litter', 'p1', '2026-12-14');
  s = H.addDone(s, 'litter', 'p2', '2026-12-15');
  s = H.addDone(s, 'shower', 'p2', '2026-12-20');
  s = H.addDone(s, 'shower', 'p1', '2026-12-21');
  assert.deepEqual(H.scores(s, MON), { p1: 2, p2: 5 }, 'Punkte: Katzenklo 2 (unbeliebt), Dusche 3');
  assert.deepEqual(H.counts(s, MON), { p1: 1, p2: 2 });
});

test('Filter: meine und offene Aufgaben', () => {
  let s = H.cycleClaim(H.defaultState(), 'shop', 'p1');
  s = H.addDone(s, 'shower', 'p1', '2026-12-15');
  assert.equal(H.visible(s, task(s, 'shop'), MON, 'mine', 'p1'), true);
  assert.equal(H.visible(s, task(s, 'shop'), MON, 'mine', 'p2'), false);
  assert.equal(H.visible(s, task(s, 'shower'), MON, 'open', 'p1'), false);
});

test('Namen werden gekürzt und nie leer', () => {
  let s = H.renamePerson(H.defaultState(), 'p1', '  ');
  assert.equal(s.people[0].name, 'Person 1');
  s = H.renamePerson(s, 'p2', 'Maximilian-Alexander-Ferdinand');
  assert.equal(s.people[1].name.length, 20);
});

test('Anzahl Personen frei wählbar (1 bis 8)', () => {
  let s = H.defaultState();
  for (let i = 0; i < 6; i++) s = H.addPerson(s, 'P' + i);
  assert.equal(s.people.length, 8);
  assert.throws(() => H.addPerson(s, 'zu viel'));
  assert.equal(new Set(s.people.map(p => p.id)).size, 8);
  let one = H.removePerson(H.defaultState(), 'p2');
  assert.throws(() => H.removePerson(one, 'p1'));
});

test('Person entfernen: Verlauf bleibt, Zuständigkeiten werden frei', () => {
  let s = H.addDone(H.defaultState(), 'litter', 'p2', '2026-12-15');
  s = H.cycleClaim(s, 'shop', 'p2');
  s = H.removePerson(s, 'p2');
  assert.equal(s.done.length, 1);
  assert.equal('shop' in s.claims, false);
  assert.equal(H.personName(s, 'p2'), 'Ehemalig');
  const s2 = H.addPerson(s, 'Neu');
  assert.notEqual(s2.people[1].id, 'p2', 'alte ID wird nie neu vergeben');
});

test('Anmelden: Konto wird mit genau einer Person verbunden', () => {
  let s = H.login(H.defaultState(), 'p1', 'uid-anna');
  assert.equal(H.personForUser(s, 'uid-anna').id, 'p1');
  assert.throws(() => H.login(s, 'p1', 'uid-ben'), /anderen Konto/);
  s = H.login(s, 'p2', 'uid-anna'); // Wechsel
  assert.equal(H.personForUser(s, 'uid-anna').id, 'p2');
  assert.equal(s.people[0].uid, undefined);
  s = H.logout(s, 'uid-anna');
  assert.equal(H.personForUser(s, 'uid-anna'), null);
});

test('Gespeichertes Dokument: Rundreise und Schutz vor eingeschleustem HTML', () => {
  let s = H.renamePerson(H.defaultState(), 'p1', '</script><b>x');
  s = H.addTask(s, 'bad', '<img src=x onerror=alert(1)>', 'w');
  const doc = H.buildDoc(s);
  assert.ok(doc.startsWith('<!DOCTYPE html>'));
  assert.equal((doc.match(/<\/script>/g) || []).length, 3, 'kein vorzeitiges Script-Ende');
  const json = doc.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1];
  assert.deepEqual(H.readState(json), s);
});

test('Kaputter Speicher fällt auf die Standardliste zurück', () => {
  assert.equal(H.readState('{kaputt').tasks.length, H.defaultState().tasks.length);
  assert.equal(H.readState('{"x":1}').tasks.length, H.defaultState().tasks.length);
});

test('Profilbild: Emoji oder eigenes Bild, sonst Katze', () => {
  let s = H.setAvatar(H.defaultState(), 'p1', { emoji: '🦊' });
  assert.equal(s.people[0].emoji, '🦊');
  s = H.setAvatar(s, 'p1', { img: 'data:image/png;base64,iVBORw0KGgo=' });
  assert.equal(s.people[0].emoji, undefined, 'Bild ersetzt Emoji');
  assert.ok(s.people[0].img);
  s = H.setAvatar(s, 'p1', null);
  assert.equal(s.people[0].img, undefined);
  assert.throws(() => H.setAvatar(s, 'p1', { emoji: '' }));
  assert.throws(() => H.setAvatar(s, 'p1', { emoji: '<b>' }));
  assert.throws(() => H.setAvatar(s, 'p1', { img: 'javascript:alert(1)' }));
  assert.throws(() => H.setAvatar(s, 'p1', { img: 'data:image/svg+xml;base64,PHN2Zz4=' }), /Nur PNG/);
  assert.throws(() => H.setAvatar(s, 'p1', { img: 'data:image/png;base64,' + 'A'.repeat(H.MAX_IMG) }), /zu groß/);
  assert.throws(() => H.setAvatar(s, 'p9', null));
});

test('Nach Bedarf (Spülmaschine ausräumen): zählt pro Person, nie „offen“', () => {
  let s = H.defaultState();
  const t = task(s, 'dw-out');
  assert.equal(t.freq, 'need');
  ['p1', 'p1', 'p2', 'p1'].forEach((p, i) => { s = H.addDone(s, 'dw-out', p, '2026-12-1' + (5 + (i % 2))); });
  const st = H.taskStatus(s, t, MON);
  assert.equal(st.kind, 'need'); assert.equal(st.n, 4);
  assert.deepEqual(st.tally, { p1: 3, p2: 1 });
  assert.equal(st.open, false);
  assert.equal(H.visible(s, t, MON, 'open', 'p1'), false);
});

test('Alltag: Picnic einmal pro Woche, allgemeines Planen dabei', () => {
  const s = H.defaultState();
  assert.equal(task(s, 'shop').name, 'Picnic-Bestellung aufgeben');
  assert.equal(task(s, 'shop').freq, 'w');
  assert.equal(task(s, 'plan-all').freq, 'w');
});

test('Migration v1 → v2: alte Speicherstände werden angehoben, Verlauf bleibt', () => {
  const old = H.defaultState();
  old.v = 1;
  old.tasks = old.tasks.filter(t => t.id !== 'plan-all').map(t =>
    t.id === 'dw-out' ? { ...t, freq: 'daily', note: undefined } : t.id === 'shop' ? { ...t, name: 'Einkaufen gehen', freq: 'x2' } : t);
  old.done.push({ t: 'shop', by: 'p1', d: '2026-12-15' });
  const s = H.readState(JSON.stringify(old));
  assert.equal(s.v, 3, 'läuft bis zur aktuellen Version durch');
  assert.equal(task(s, 'dw-out').freq, 'need');
  assert.equal(task(s, 'shop').freq, 'w');
  assert.ok(task(s, 'plan-all'));
  assert.equal(s.done.length, 1);
  assert.equal(H.readState(JSON.stringify(s)).tasks.length, s.tasks.length, 'zweimal laden ändert nichts');
});

test('Aufwandspunkte: jede Standardaufgabe hat 1–5 Punkte, änderbar', () => {
  let s = H.defaultState();
  s.tasks.forEach(t => assert.ok(t.pts >= 1 && t.pts <= 5, t.id));
  s = H.setPts(s, 'litter', 2);
  assert.equal(H.taskPts(task(s, 'litter')), 2);
  assert.throws(() => H.setPts(s, 'litter', 6));
  assert.throws(() => H.setPts(s, 'litter', 1.5));
  assert.equal(H.addTask(s, 'bad', 'Spiegel', 'w', 4).tasks.at(-1).pts, 4);
  assert.throws(() => H.addTask(s, 'bad', 'Spiegel', 'w', 0));
});

test('Wochenlast: Rhythmus × Punkte, faire Übersicht beim Übernehmen', () => {
  const s0 = H.defaultState();
  assert.equal(H.weeklyLoad(task(s0, 'litter')), 14);       // täglich × 2
  assert.equal(H.weeklyLoad(task(s0, 'toilet')), 6);        // 2× × 3
  assert.equal(H.weeklyLoad(task(s0, 'fountain')), 1);      // alle 2 Wochen × 2
  assert.equal(H.weeklyLoad(task(s0, 'dw-out')), 7);        // nach Bedarf, geschätzt 7×
  let s = H.claimArea(s0, 'katzen', 'p1');
  const load = H.claimedLoad(s);
  assert.equal(load.p1, H.areaLoad(s, 'katzen'));
  assert.equal(load.p2, 0);
  const total = s.tasks.reduce((n, t) => n + H.weeklyLoad(t), 0);
  assert.ok(Math.abs(load.p1 + load.p2 + load.frei - total) < 1e-9);
});

test('Gelöschte Aufgabe im Verlauf zählt mit 1 Punkt', () => {
  let s = H.addDone(H.defaultState(), 'shower', 'p1', '2026-12-15');
  s.tasks = s.tasks.filter(t => t.id !== 'shower');
  assert.equal(H.scores(s, MON).p1, 1);
});

test('Migration v2 → v3: Punkte werden ergänzt', () => {
  const old = H.defaultState(); old.v = 2; old.tasks.forEach(t => delete t.pts);
  old.tasks.push({ id: 'eigene', area: 'bad', name: 'Eigene', freq: 'w' });
  const s = H.readState(JSON.stringify(old));
  assert.equal(s.v, 3); assert.equal(task(s, 'floor-lr').pts, 4); assert.equal(task(s, 'eigene').pts, 2);
});

test('Symbole: jede Standardaufgabe und jeder Bereich hat ein Emoji, eigene Aufgaben auch', () => {
  const s = H.defaultState();
  s.tasks.forEach(t => assert.notEqual(H.taskIcon(t), '✨', t.id + ' ohne eigenes Symbol'));
  s.areas.forEach(a => assert.notEqual(H.areaIcon(a), '🏠', a.id));
  const s2 = H.addTask(s, 'bad', 'Spiegel', 'w', 1, '🪞');
  assert.equal(H.taskIcon(s2.tasks.at(-1)), '🪞');
  assert.equal(H.taskIcon(H.addTask(s, 'bad', 'Spiegel', 'w', 1).tasks.at(-1)), '✨');
  assert.throws(() => H.addTask(s, 'bad', 'X', 'w', 1, '<script>'));
});

test('4-Wochen-Bilanz summiert Punkte über mehrere Wochen', () => {
  let s = H.addDone(H.defaultState(), 'shower', 'p1', '2026-11-24');
  s = H.addDone(s, 'shower', 'p1', '2026-12-15');
  s = H.addDone(s, 'litter', 'p2', '2026-11-20'); // zu alt
  assert.deepEqual(H.scoresRange(s, H.addDays(MON, -21), H.addDays(MON, 6)), { p1: 6, p2: 0 });
});

test('Gewichtungs-Vorschlag: Dauer + Unbeliebtheit', () => {
  assert.equal(H.calcPts(5, 2), 1);
  assert.equal(H.calcPts(60, 2), 5);
  assert.equal(H.calcPts(60, 3), 5, 'nie über 5');
  assert.equal(H.calcPts(5, 1), 1, 'nie unter 1');
  assert.equal(H.calcPts(15, 3), 3);
  assert.equal(H.calcPts(30, 1), 2);
  assert.throws(() => H.calcPts(20, 2));
  assert.throws(() => H.calcPts(15, 4));
  const s = H.defaultState();
  assert.equal(task(s, 'litter').pts, 2, 'Katzenklo: kurz, aber unbeliebt');
  assert.equal(task(s, 'win-lr').pts, 5);
  assert.equal(task(s, 'plan-all').pts, 2, 'Planen zählt sichtbar mit');
});

test('Konfigurator: Dauer/Beliebtheit ändern berechnet Punkte neu, Vorschlag wiederherstellen', () => {
  let s = H.setEffort(H.defaultState(), 'shower', { min: 45 });
  assert.equal(task(s, 'shower').pts, 4);
  s = H.setEffort(s, 'shower', { dislike: 3 });
  assert.equal(task(s, 'shower').pts, 5);
  assert.deepEqual(H.taskEffort(task(s, 'shower')), { min: 45, dislike: 3 });
  s = H.addTask(s, 'bad', 'Spiegel', 'w', 2);
  s = H.setEffort(s, 'spiegel', { min: 5, dislike: 1 });
  s = H.resetEffort(s);
  assert.equal(task(s, 'shower').pts, 3);
  assert.equal(task(s, 'spiegel').pts, 1, 'eigene Aufgabe bleibt');
  assert.deepEqual(H.taskEffort(task(H.defaultState(), 'litter')), { min: 5, dislike: 3 });
});

test('Einstempeln: jedes Antippen zählt, bei allen Rhythmen', () => {
  let s = H.defaultState();
  for (const id of ['dinner', 'dinner', 'shower', 'shower', 'toilet', 'toilet', 'toilet'])
    s = H.tapTask(s, id, 'p1', '2026-12-15', '12:00').state;
  assert.equal(H.taskStatus(s, task(s, 'dinner'), MON).n, 2);
  assert.equal(H.taskStatus(s, task(s, 'shower'), MON).n, 2);
  assert.equal(H.taskStatus(s, task(s, 'toilet'), MON).n, 3);
  assert.equal(H.scores(s, MON).p1, 2 * 3 + 2 * 3 + 3 * 3, 'jeder Stempel bringt Punkte');
  assert.throws(() => H.tapTask(s, 'gibtsnicht', 'p1', '2026-12-15'));
});

test('Kachel antippen: Spülmaschine nach Bedarf stempelt beliebig oft, auch mehrmals am Tag', () => {
  let s = H.defaultState();
  for (const p of ['p1', 'p1', 'p2', 'p1']) s = H.tapTask(s, 'dw-out', p, '2026-12-15').state;
  assert.equal(s.done.length, 4);
  assert.deepEqual(H.taskStatus(s, task(s, 'dw-out'), MON).tally, { p1: 3, p2: 1 });
});

test('Stempel mit Uhrzeit: Reihenfolge stimmt, Verlauf neueste zuerst, gezielt entfernen', () => {
  let s = H.defaultState();
  s = H.addDone(s, 'dw-out', 'p2', '2026-12-15', '19:30');
  s = H.addDone(s, 'dw-out', 'p1', '2026-12-15', '08:05');
  s = H.addDone(s, 'dw-out', 'p1', '2026-12-14');
  assert.deepEqual(H.doneIn(s, 'dw-out', MON).map(x => x.at || '-'), ['-', '08:05', '19:30'], 'Woche chronologisch');
  assert.deepEqual(H.history(s, 'dw-out').map(x => x.by + (x.at || '')), ['p219:30', 'p108:05', 'p1']);
  s = H.removeDone(s, { t: 'dw-out', by: 'p1', d: '2026-12-15', at: '08:05' });
  assert.equal(s.done.length, 2);
  assert.ok(s.done.some(x => x.d === '2026-12-14'), 'Eintrag ohne Uhrzeit bleibt');
  assert.throws(() => H.addDone(s, 'dw-out', 'p1', '2026-12-15', '25:00'));
});

test('Datenbank: Stempel pro Person und Woche, Rundreise ohne Verlust', () => {
  let s = H.defaultState();
  s = H.addDone(s, 'dw-out', 'p1', '2026-12-15', '08:00');
  s = H.addDone(s, 'dw-out', 'p2', '2026-12-15', '09:00');
  s = H.addDone(s, 'shower', 'p1', '2026-12-21');
  const docs = H.toStampDocs(s.done);
  assert.deepEqual(Object.keys(docs).sort(), ['2026-12-14_p1', '2026-12-14_p2', '2026-12-21_p1']);
  const back = H.fromStampDocs(Object.values(docs));
  assert.deepEqual(back.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))), s.done.slice().sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
  assert.deepEqual(H.fromStampDocs([{ by: 'p1', items: [{ t: 'x', d: 'kaputt' }, null] }, null]), [], 'Müll wird ignoriert');
});

test('Datenbank: nur geänderte Dokumente werden geschrieben', () => {
  const a = H.addDone(H.defaultState(), 'litter', 'p1', '2026-12-15');
  let ch = H.dbChanges(a, H.addDone(a, 'litter', 'p2', '2026-12-16'));
  assert.equal(ch.config, null, 'Stempel ändert die Konfiguration nicht');
  assert.deepEqual(Object.keys(ch.stamps), ['2026-12-14_p2'], 'nur das Dokument von Person B');
  ch = H.dbChanges(a, H.removeDone(a, { t: 'litter', by: 'p1', d: '2026-12-15' }));
  assert.equal(ch.stamps['2026-12-14_p1'], null, 'leeres Dokument wird gelöscht');
  ch = H.dbChanges(a, H.cycleClaim(a, 'shop', 'p1'));
  assert.ok(ch.config); assert.deepEqual(ch.stamps, {});
});

test('Vornehmen: übernommene Aufgabe wird nach eigenem Stempel wieder frei', () => {
  let s = H.cycleClaim(H.defaultState(), 'shower', 'p1');
  let r = H.tapTask(s, 'shower', 'p2', '2026-12-15');
  assert.equal(r.released, false, 'Stempel einer anderen Person gibt nicht frei');
  assert.equal(r.state.claims.shower, 'p1');
  r = H.tapTask(r.state, 'shower', 'p1', '2026-12-16');
  assert.equal(r.released, true);
  assert.equal('shower' in r.state.claims, false, 'wieder frei');
  // Ganzer Bereich übernommen: einzelner Stempel gibt nichts frei
  s = H.claimArea(H.defaultState(), 'bad', 'p1');
  r = H.tapTask(s, 'shower', 'p1', '2026-12-16');
  assert.equal(r.released, false);
  assert.equal(H.areaOwner(r.state, 'bad'), 'p1');
});

test('Bereich abhaken: stempelt alle offenen Aufgaben und gibt den Bereich frei', () => {
  let s = H.claimArea(H.defaultState(), 'bad', 'p1');
  s = H.addDone(s, 'shower', 'p2', '2026-12-15');            // Dusche schon erledigt
  s = H.addDone(s, 'toilet', 'p1', '2026-12-15');            // Toilette 1 von 2
  const r = H.finishArea(s, 'bad', 'p1', '2026-12-17', '18:00', MON);
  assert.deepEqual(r.added.sort(), ['floor-bath', 'sink', 'toilet', 'towels', 'win-bath']);
  assert.equal(H.areaOwner(r.state, 'bad'), undefined, 'Bereich wieder frei');
  r.state.tasks.filter(t => t.area === 'bad').forEach(t => assert.equal(t.id in r.state.claims, false));
  assert.equal(H.scores(r.state, MON).p1, 3 + 3 + 2 + 1 + 1 + 1, 'Punkte für alle neuen Stempel + vorherige Toilette');
  assert.throws(() => H.finishArea(s, 'dachboden', 'p1', '2026-12-17', '18:00', MON));
});

test('Bereich abhaken: täglich nur wenn heute offen, nach Bedarf nie, fremde Zuständigkeit bleibt', () => {
  let s = H.cycleClaim(H.defaultState(), 'lunch', 'p2');     // p2 hat Mittagessen übernommen
  s = H.addDone(s, 'dinner', 'p2', '2026-12-17');
  const r = H.finishArea(s, 'alltag', 'p1', '2026-12-17', '20:00', MON);
  assert.ok(r.added.includes('lunch')); assert.ok(!r.added.includes('dinner')); assert.ok(!r.added.includes('dw-out'));
  assert.equal(r.state.claims.lunch, 'p2', 'Zuständigkeit anderer bleibt');
});

test('Punkte insgesamt: alle Stempel seit Beginn', () => {
  let s = H.addDone(H.defaultState(), 'shower', 'p1', '2025-01-07');
  s = H.addDone(s, 'shower', 'p1', '2026-12-15');
  s = H.addDone(s, 'litter', 'p2', '2026-06-01');
  assert.deepEqual(H.totalScores(s), { p1: 6, p2: 2 });
});

test('Haushalts-Check: Termin setzen, Status, nächster Termin', () => {
  const today = new Date(2026, 11, 20);
  let s = H.setReview(H.defaultState(), '2026-12-22');
  assert.equal(H.configOf(s).review, '2026-12-22', 'wird mit gespeichert');
  assert.equal(H.reviewStatus(s.review, today), 'soon');
  assert.equal(H.reviewStatus('2026-12-20', today), 'today');
  assert.equal(H.reviewStatus('2026-12-19', today), 'overdue');
  assert.equal(H.reviewStatus('2027-01-20', today), 'later');
  assert.equal(H.reviewStatus(undefined, today), 'none');
  assert.equal(H.nextReview(today), '2027-01-17');
  assert.throws(() => H.setReview(s, '20.12.2026'));
  assert.equal(H.setReview(s, null).review, undefined);
  assert.equal(H.readState(JSON.stringify(s)).review, '2026-12-22', 'übersteht Laden');
});

test('Titel: änderbar, gekürzt, leer = Standard, wird gespeichert', () => {
  let s = H.setTitle(H.defaultState(), '  Katzenhaus Kreuzberg  ');
  assert.equal(H.appTitle(s), 'Katzenhaus Kreuzberg');
  assert.equal(H.configOf(s).title, 'Katzenhaus Kreuzberg');
  assert.equal(H.readState(JSON.stringify(s)).title, 'Katzenhaus Kreuzberg');
  assert.equal(H.appTitle(H.setTitle(s, '   ')), 'Unser Haushalt');
  assert.equal(H.setTitle(s, 'x'.repeat(80)).title.length, 40);
});

test('Bereiche bearbeiten: anlegen, umbenennen, Symbol, nur leere löschen', () => {
  let s = H.addArea(H.defaultState(), 'Balkon', '🌿');
  const b = s.areas.at(-1);
  assert.equal(b.id, 'balkon'); assert.equal(H.areaIcon(b), '🌿'); assert.ok(b.color);
  s = H.updateArea(s, 'balkon', { name: 'Balkon & Garten', icon: '🌻' });
  assert.equal(s.areas.at(-1).name, 'Balkon & Garten'); assert.equal(s.areas.at(-1).icon, '🌻');
  assert.throws(() => H.updateArea(s, 'balkon', { name: '  ' }));
  assert.throws(() => H.removeArea(s, 'bad'), /nicht leer/);
  s = H.removeArea(s, 'balkon');
  assert.equal(s.areas.some(a => a.id === 'balkon'), false);
});

test('Aufgaben bearbeiten: Name, Symbol, Rhythmus, in anderen Bereich verschieben', () => {
  let s = H.addArea(H.defaultState(), 'Balkon');
  s = H.updateTask(s, 'plants', { name: 'Pflanzen gießen (alle)', icon: '💧', freq: 'x2', area: 'balkon' });
  const t = s.tasks.find(x => x.id === 'plants');
  assert.deepEqual([t.name, t.icon, t.freq, t.area], ['Pflanzen gießen (alle)', '💧', 'x2', 'balkon']);
  assert.throws(() => H.updateTask(s, 'plants', { freq: 'stündlich' }));
  assert.throws(() => H.updateTask(s, 'plants', { area: 'dachboden' }));
  assert.throws(() => H.updateTask(s, 'plants', { icon: '<b>' }));
  assert.equal(H.updateTask(s, 'plants', { icon: '' }).tasks.find(x => x.id === 'plants').icon, undefined, 'leer = Standard-Symbol');
});

test('Fertig zurücknehmen: genau diese Stempel weg, Bereich wieder bei mir, Fremdes bleibt', () => {
  const area = 'bad', ids = H.defaultState().tasks.filter(t => t.area === area).map(t => t.id);
  let s = H.claimArea(H.defaultState(), area, 'p1');
  s = H.addDone(s, ids[0], 'p2', '2026-12-16', '09:00');
  const r = H.finishArea(s, area, 'p1', '2026-12-17', '18:00', H.weekStart(new Date(2026, 11, 17)));
  const step = H.doneStep(s, r.state);
  assert.equal(step.entries.length, r.added.length); assert.equal(H.stepOpen(r.state, step), true);
  const later = H.addDone(r.state, ids[0], 'p2', '2026-12-18', '10:00');
  const u = H.undoStep(later, step);
  assert.deepEqual(u.done, [...s.done, later.done[later.done.length - 1]]); assert.equal(H.areaOwner(u, area), 'p1'); assert.equal(H.stepOpen(u, step), false);
  assert.deepEqual(H.undoStep(u, step), u, 'zweimal schadet nicht');
  assert.equal(H.areaOwner(H.undoStep(H.claimArea(r.state, area, 'p2'), step), area), 'p2', 'inzwischen übernommen bleibt übernommen');
});
