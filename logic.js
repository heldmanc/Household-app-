/* Haushalt – reine Logik ohne DOM. Läuft im Browser (window.HH) und in Node (require). */
(function (root) {
  'use strict';

  const FREQ = {
    daily: { label: 'täglich', target: 7 },
    x2: { label: '2× pro Woche', target: 2 },
    w: { label: 'wöchentlich', target: 1 },
    e2w: { label: 'alle 2 Wochen', every: 14 },
    e3w: { label: 'alle 3 Wochen', every: 21 },
    e4w: { label: 'ab und zu', every: 28 },
    need: { label: 'nach Bedarf', need: true }
  };

  const AREAS = [
    { id: 'alltag', name: 'Alltag', color: 'coral' },
    { id: 'kueche', name: 'Küche', color: 'tangerine' },
    { id: 'wohnen', name: 'Wohnzimmer & Küchenboden', color: 'sky' },
    { id: 'katzen', name: 'Katzen', color: 'pink' },
    { id: 'schlaf', name: 'Schlafzimmer', color: 'lilac' },
    { id: 'bad', name: 'Bad', color: 'aqua' },
    { id: 'eingang', name: 'Eingang', color: 'sun' },
    { id: 'muell', name: 'Müll', color: 'lime' }
  ];

  // Gewichtung = Dauer + wie unbeliebt. Vorschlag; gemeinsam im Konfigurator anpassbar.
  // Dauer: 5 Min → 1, 15 → 2, 30 → 3, 45 → 4, 60+ → 5 Punkte. Unbeliebt +1, gern −1, Grenzen 1–5.
  const MINUTES = [5, 15, 30, 45, 60];
  const DEF_MIN = {
    lunch: 30, dinner: 30, 'dw-out': 5, shop: 15, plan: 15, 'plan-all': 15,
    fridge: 30, stove: 15, counter: 15, 'dw-clean': 15,
    'floor-lr': 45, couch: 5, 'tidy-lr': 15, plants: 5, 'win-lr': 60,
    litter: 5, 'litter-full': 30, fountain: 15, bowls: 5, scratch: 5,
    'floor-bed': 15, sheets: 30, laundry: 30, frames: 5,
    toilet: 15, sink: 5, 'floor-bath': 15, shower: 30, 'win-bath': 5, towels: 5,
    'floor-hall': 5, 'tidy-hall': 15, bio: 15, rest: 5, paper: 5, glass: 15
  };
  // 1 = gern, 2 = neutral, 3 = unbeliebt
  const DEF_DISLIKE = { litter: 3, 'litter-full': 3, toilet: 3, bio: 3 };
  function calcPts(min, dislike) {
    const i = MINUTES.indexOf(Number(min));
    if (i < 0) throw new Error('Dauer muss 5, 15, 30, 45 oder 60 Minuten sein');
    if (![1, 2, 3].includes(Number(dislike))) throw new Error('Beliebtheit muss 1, 2 oder 3 sein');
    return Math.min(5, Math.max(1, i + 1 + Number(dislike) - 2));
  }
  const EFFORT = {};
  Object.keys(DEF_MIN).forEach(id => { EFFORT[id] = calcPts(DEF_MIN[id], DEF_DISLIKE[id] || 2); });

  const ICONS = {
    lunch: '🥗', dinner: '🍝', 'dw-out': '🍽️', shop: '🛒', plan: '📝', 'plan-all': '🗓️',
    fridge: '🧊', stove: '🔥', counter: '🧽', 'dw-clean': '🫧',
    'floor-lr': '🧹', couch: '🛋️', 'tidy-lr': '📚', plants: '🪴', 'win-lr': '🪟',
    litter: '💩', 'litter-full': '🪣', fountain: '⛲', bowls: '🥣', scratch: '🐾',
    'floor-bed': '🧹', sheets: '🛏️', laundry: '🧺', frames: '🪟',
    toilet: '🚽', sink: '🚰', 'floor-bath': '🧼', shower: '🚿', 'win-bath': '🪟', towels: '🧖',
    'floor-hall': '🚪', 'tidy-hall': '👟', bio: '🍌', rest: '🗑️', paper: '📦', glass: '🍾'
  };
  const AREA_ICONS = { alltag: '☀️', kueche: '🍳', wohnen: '🛋️', katzen: '🐱', schlaf: '🛏️', bad: '🛁', eingang: '🚪', muell: '♻️' };
  const taskIcon = t => (t && t.icon) || ICONS[t && t.id] || '✨';
  const areaIcon = a => (a && a.icon) || AREA_ICONS[a && a.id] || '🏠';
  const NEED_PER_WEEK = 7; // Schätzung für „nach Bedarf“-Aufgaben in der Lastberechnung

  const T = (id, area, name, freq, note) => (note ? { id, area, name, freq, pts: EFFORT[id], note } : { id, area, name, freq, pts: EFFORT[id] });

  function defaultState() {
    return {
      v: 3,
      people: [{ id: 'p1', name: 'Person A' }, { id: 'p2', name: 'Person B' }],
      areas: AREAS.map(a => ({ ...a })),
      tasks: [
        T('lunch', 'alltag', 'Mittagessen kochen & aufräumen', 'daily', 'Einer macht Mittag, der andere Abend'),
        T('dinner', 'alltag', 'Abendessen kochen & aufräumen', 'daily', 'Einer macht Mittag, der andere Abend'),
        T('dw-out', 'alltag', 'Spülmaschine ausräumen', 'need', 'Einfach jedes Mal antippen, wenn du sie ausgeräumt hast'),
        T('shop', 'alltag', 'Picnic-Bestellung aufgeben', 'w'),
        T('plan', 'alltag', 'Essen planen & Einkaufsliste', 'w'),
        T('plan-all', 'alltag', 'Allgemein planen: was steht sonst an?', 'w'),
        T('fridge', 'kueche', 'Kühlschrank auswischen', 'w'),
        T('stove', 'kueche', 'Herdplatte putzen', 'w'),
        T('counter', 'kueche', 'Arbeitsfläche & Schränke abwischen', 'w'),
        T('dw-clean', 'kueche', 'Spülmaschine reinigen', 'w'),
        T('floor-lr', 'wohnen', 'Boden wischen (Wohnzimmer + Küche)', 'w'),
        T('couch', 'wohnen', 'Couch abwischen', 'w'),
        T('tidy-lr', 'wohnen', 'Aufräumen & Tisch abwischen', 'w'),
        T('plants', 'wohnen', 'Pflanzen gießen', 'w'),
        T('win-lr', 'wohnen', 'Fenster von innen putzen', 'e4w'),
        T('litter', 'katzen', 'Katzenklo ausschaufeln', 'daily'),
        T('litter-full', 'katzen', 'Streu komplett wechseln & Klo auswaschen', 'e3w'),
        T('fountain', 'katzen', 'Katzenbrunnen reinigen', 'e2w'),
        T('bowls', 'katzen', 'Futterschalen in die Spülmaschine', 'w'),
        T('scratch', 'katzen', 'Kratzbäume checken', 'e3w'),
        T('floor-bed', 'schlaf', 'Boden wischen', 'w'),
        T('sheets', 'schlaf', 'Bettwäsche wechseln', 'w'),
        T('laundry', 'schlaf', 'Wäsche waschen, aufhängen, abhängen', 'x2'),
        T('frames', 'schlaf', 'Fensterrahmen & Beistelltisch abwischen', 'w'),
        T('toilet', 'bad', 'Toilette putzen', 'x2'),
        T('sink', 'bad', 'Waschbecken putzen', 'x2'),
        T('floor-bath', 'bad', 'Boden wischen', 'x2'),
        T('shower', 'bad', 'Dusche putzen', 'w'),
        T('win-bath', 'bad', 'Fenster putzen', 'w'),
        T('towels', 'bad', 'Handtücher wechseln', 'w'),
        T('floor-hall', 'eingang', 'Boden wischen', 'w'),
        T('tidy-hall', 'eingang', 'Umorganisieren & aufräumen', 'w'),
        T('bio', 'muell', 'Biomüll rausbringen & Eimer reinigen', 'w'),
        T('rest', 'muell', 'Restmüll rausbringen', 'w'),
        T('paper', 'muell', 'Papier rausbringen', 'w'),
        T('glass', 'muell', 'Glas wegbringen', 'e2w')
      ],
      claims: {},
      done: []
    };
  }

  // ---------- Datum (immer lokale Zeit, nie toISOString) ----------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const weekStart = d => addDays(d, -((d.getDay() + 6) % 7));
  const daysBetween = (a, b) => Math.round((parseYmd(ymd(b)) - parseYmd(ymd(a))) / 864e5);

  function isoWeek(d) {
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7));
    const firstThu = new Date(t.getFullYear(), 0, 4);
    return 1 + Math.round(((t - firstThu) / 864e5 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  }

  // ---------- Status ----------
  function doneIn(state, taskId, ws) {
    const a = ymd(ws), b = ymd(addDays(ws, 6));
    return state.done.filter(x => x.t === taskId && x.d >= a && x.d <= b)
      .sort((p, q) => (p.d + (p.at || '00:00')).localeCompare(q.d + (q.at || '00:00')));
  }

  function taskStatus(state, task, ws) {
    const f = FREQ[task.freq] || FREQ.w;
    const inWeek = doneIn(state, task.id, ws);
    if (f.need) {
      const tally = {};
      inWeek.forEach(x => { tally[x.by] = (tally[x.by] || 0) + 1; });
      return { kind: 'need', n: inWeek.length, tally, entries: inWeek, complete: false, open: false };
    }
    if (f.target) {
      const n = inWeek.length;
      return { kind: 'count', n, target: f.target, entries: inWeek, complete: n >= f.target, open: n < f.target };
    }
    const end = addDays(ws, 6);
    const before = state.done.filter(x => x.t === task.id && x.d < ymd(ws)).map(x => x.d).sort();
    const last = before.length ? before[before.length - 1] : null;
    const next = last ? addDays(parseYmd(last), f.every) : null;
    const due = !last || next <= end;
    const complete = inWeek.length > 0;
    return { kind: 'interval', every: f.every, entries: inWeek, last, next: next && ymd(next), due, complete, open: due && !complete };
  }

  // Wählt das Datum, an dem in der angezeigten Woche abgehakt wird.
  function markDate(ws, today) {
    const end = addDays(ws, 6);
    if (today < ws) return ymd(ws);
    if (today > end) return ymd(end);
    return ymd(today);
  }

  // ---------- Änderungen (geben immer einen neuen State zurück) ----------
  const clone = s => JSON.parse(JSON.stringify(s));

  // at = Uhrzeit „HH:MM“ (optional), damit Reihenfolge und Detailansicht stimmen
  function addDone(state, taskId, by, d, at) {
    if (!state.tasks.some(t => t.id === taskId)) throw new Error('Unbekannte Aufgabe: ' + taskId);
    if (!state.people.some(p => p.id === by)) throw new Error('Unbekannte Person: ' + by);
    if (at !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new Error('Uhrzeit ungültig');
    const s = clone(state);
    s.done.push(at ? { t: taskId, by, d, at } : { t: taskId, by, d });
    return s;
  }

  // Alle Stempel einer Aufgabe, neueste zuerst (ohne Uhrzeit zählt als 00:00)
  function history(state, taskId) {
    return state.done.filter(x => x.t === taskId)
      .sort((a, b) => (b.d + (b.at || '00:00')).localeCompare(a.d + (a.at || '00:00')));
  }

  // Einstempeln: jedes Antippen zählt als eine Erledigung (Rücknahme über den Stempel selbst).
  // Wer eine übernommene Aufgabe selbst erledigt, gibt sie damit wieder frei.
  function tapTask(state, taskId, me, date, at) {
    if (!state.tasks.some(t => t.id === taskId)) throw new Error('Unbekannte Aufgabe: ' + taskId);
    const task = state.tasks.find(t => t.id === taskId);
    const s = addDone(state, taskId, me, date, at);
    // Wer einen ganzen Bereich übernommen hat, behält ihn bis „Fertig“
    const released = s.claims[taskId] === me && areaOwner(state, task.area) !== me;
    if (released) delete s.claims[taskId];
    return { state: s, action: 'add', released };
  }

  // Rückgängig: Was hat eine Erledigung geändert (neue Stempel, frei gewordene Zuständigkeiten)?
  function doneStep(prev, next) {
    const claims = {};
    Object.keys(prev.claims).forEach(k => { if (next.claims[k] === undefined) claims[k] = prev.claims[k]; });
    return { entries: next.done.slice(prev.done.length), claims };
  }
  // Nimmt genau diese Stempel zurück. Was inzwischen jemand anders übernommen hat, bleibt bei ihm.
  function undoStep(state, step) {
    let s = clone(state);
    step.entries.forEach(e => { s = removeDone(s, e); });
    Object.keys(step.claims).forEach(k => {
      if (s.claims[k] === undefined && s.tasks.some(t => t.id === k) && s.people.some(p => p.id === step.claims[k])) s.claims[k] = step.claims[k];
    });
    return s;
  }
  const stepOpen = (state, step) => step.entries.some(e => state.done.some(x => x.t === e.t && x.by === e.by && x.d === e.d && (x.at || '') === (e.at || '')));
  function removeDone(state, entry) {
    const s = clone(state);
    const i = s.done.findIndex(x => x.t === entry.t && x.by === entry.by && x.d === entry.d && (x.at || '') === (entry.at || ''));
    if (i >= 0) s.done.splice(i, 1);
    return s;
  }

  // Reihenfolge: niemand → ich → alle anderen der Reihe nach → niemand
  function cycleClaim(state, taskId, me) {
    const s = clone(state);
    const order = [me, ...s.people.map(p => p.id).filter(id => id !== me), undefined];
    const cur = s.claims[taskId];
    const next = cur === undefined ? order[0] : order[order.indexOf(cur) + 1];
    if (next === undefined) delete s.claims[taskId]; else s.claims[taskId] = next;
    return s;
  }

  function areaOwner(state, areaId) {
    const ids = state.tasks.filter(t => t.area === areaId).map(t => t.id);
    if (!ids.length) return undefined;
    const first = state.claims[ids[0]];
    return first !== undefined && ids.every(id => state.claims[id] === first) ? first : undefined;
  }

  function claimArea(state, areaId, me) {
    const s = clone(state);
    const take = areaOwner(state, areaId) !== me;
    s.tasks.filter(t => t.area === areaId).forEach(t => { if (take) s.claims[t.id] = me; else delete s.claims[t.id]; });
    return s;
  }

  // Bereich als erledigt abhaken: stempelt jede Aufgabe des Bereichs, die diese Woche noch offen ist
  // (täglich: wenn heute noch kein Stempel; nach Bedarf wird übersprungen) und gibt den Bereich wieder frei.
  function finishArea(state, areaId, me, date, at, ws) {
    if (!state.areas.some(a => a.id === areaId)) throw new Error('Unbekannter Bereich');
    let s = state;
    const added = [];
    state.tasks.filter(t => t.area === areaId).forEach(t => {
      const st = taskStatus(state, t, ws);
      const open = st.kind === 'need' ? false : t.freq === 'daily' ? !st.entries.some(x => x.d === date) : !st.complete;
      if (open) { s = addDone(s, t.id, me, date, at); added.push(t.id); }
    });
    s = clone(s);
    state.tasks.filter(t => t.area === areaId).forEach(t => { if (s.claims[t.id] === me) delete s.claims[t.id]; });
    return { state: s, added };
  }

  function slug(str) {
    return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'aufgabe';
  }

  function addTask(state, areaId, name, freq, pts = 2, icon) {
    name = String(name || '').trim();
    if (!name) throw new Error('Name fehlt');
    if (!FREQ[freq]) throw new Error('Unbekannter Rhythmus');
    if (!state.areas.some(a => a.id === areaId)) throw new Error('Unbekannter Bereich');
    const s = clone(state);
    let id = slug(name), i = 2;
    while (s.tasks.some(t => t.id === id)) id = slug(name) + '-' + i++;
    pts = Number(pts);
    if (!Number.isInteger(pts) || pts < 1 || pts > 5) throw new Error('Punkte müssen 1 bis 5 sein');
    const task = { id, area: areaId, name: name.slice(0, 80), freq, pts };
    icon = String(icon || '').trim();
    if (icon) {
      if ([...icon].length > 4 || /[<>&"']/.test(icon)) throw new Error('Bitte genau ein Emoji als Symbol');
      task.icon = icon;
    }
    s.tasks.push(task);
    return s;
  }

  // ---------- Bereiche & Aufgaben bearbeiten (Baum in den App-Einstellungen) ----------
  const COLORS = ['coral', 'tangerine', 'sky', 'pink', 'lilac', 'aqua', 'sun', 'lime'];
  const okIcon = i => { i = String(i || '').trim(); if (i && ([...i].length > 4 || /[<>&"']/.test(i))) throw new Error('Bitte genau ein Emoji als Symbol'); return i; };

  function addArea(state, name, icon) {
    name = String(name || '').trim();
    if (!name) throw new Error('Name fehlt');
    const s = clone(state);
    let id = slug(name), i = 2;
    while (s.areas.some(a => a.id === id)) id = slug(name) + '-' + i++;
    const area = { id, name: name.slice(0, 40), color: COLORS[s.areas.length % COLORS.length] };
    const ic = okIcon(icon); if (ic) area.icon = ic;
    s.areas.push(area);
    return s;
  }

  function updateArea(state, areaId, { name, icon } = {}) {
    const s = clone(state);
    const a = s.areas.find(x => x.id === areaId);
    if (!a) throw new Error('Unbekannter Bereich');
    if (name !== undefined) { const n = String(name).trim(); if (!n) throw new Error('Name fehlt'); a.name = n.slice(0, 40); }
    if (icon !== undefined) { const ic = okIcon(icon); if (ic) a.icon = ic; else delete a.icon; }
    return s;
  }

  // Nur leere Bereiche löschen, damit keine Aufgaben aus Versehen verschwinden
  function removeArea(state, areaId) {
    if (state.tasks.some(t => t.area === areaId)) throw new Error('Bereich ist nicht leer');
    const s = clone(state);
    s.areas = s.areas.filter(a => a.id !== areaId);
    return s;
  }

  function updateTask(state, taskId, { name, icon, freq, area } = {}) {
    const s = clone(state);
    const t = s.tasks.find(x => x.id === taskId);
    if (!t) throw new Error('Unbekannte Aufgabe');
    if (name !== undefined) { const n = String(name).trim(); if (!n) throw new Error('Name fehlt'); t.name = n.slice(0, 80); }
    if (icon !== undefined) { const ic = okIcon(icon); if (ic) t.icon = ic; else delete t.icon; }
    if (freq !== undefined) { if (!FREQ[freq]) throw new Error('Unbekannter Rhythmus'); t.freq = freq; }
    if (area !== undefined) { if (!s.areas.some(a => a.id === area)) throw new Error('Unbekannter Bereich'); t.area = area; }
    return s;
  }

  function removeTask(state, taskId) {
    const s = clone(state);
    s.tasks = s.tasks.filter(t => t.id !== taskId);
    s.done = s.done.filter(x => x.t !== taskId);
    delete s.claims[taskId];
    return s;
  }

  const MAX_PEOPLE = 8;

  function renamePerson(state, pid, name) {
    const s = clone(state);
    const p = s.people.find(x => x.id === pid);
    if (!p) throw new Error('Unbekannte Person');
    p.name = String(name || '').trim().slice(0, 20) || 'Person ' + (s.people.indexOf(p) + 1);
    return s;
  }

  // Profilbild: { emoji: '🐱' } | { img: 'data:image/png;base64,…' } | null (Standard-Katze)
  const MAX_IMG = 60000;
  const IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  function setAvatar(state, pid, av) {
    const s = clone(state);
    const p = s.people.find(x => x.id === pid);
    if (!p) throw new Error('Unbekannte Person');
    delete p.emoji; delete p.img;
    if (av && av.emoji !== undefined) {
      const e = String(av.emoji).trim();
      if (!e || [...e].length > 4 || /[<>&"']/.test(e)) throw new Error('Bitte genau ein Emoji wählen');
      p.emoji = e;
    } else if (av && av.img !== undefined) {
      if (!IMG_RE.test(av.img)) throw new Error('Nur PNG, JPG, WebP oder GIF');
      if (av.img.length > MAX_IMG) throw new Error('Bild ist zu groß');
      p.img = av.img;
    }
    return s;
  }

  function addPerson(state, name) {
    if (state.people.length >= MAX_PEOPLE) throw new Error('Höchstens ' + MAX_PEOPLE + ' Personen');
    const s = clone(state);
    // Nie eine ID wiederverwenden, die im Verlauf schon vorkommt
    const used = new Set([...s.people.map(p => p.id), ...s.done.map(x => x.by), ...(s.retired || [])]);
    let n = s.people.length + 1;
    while (used.has('p' + n)) n++;
    const id = 'p' + n;
    s.people.push({ id, name: String(name || '').trim().slice(0, 20) || 'Person ' + (s.people.length + 1) });
    return s;
  }

  // Entfernt eine Person. Ihre Erledigungen bleiben als Verlauf (Name „Ehemalig“), ihre Zuständigkeiten werden frei.
  function removePerson(state, pid) {
    if (state.people.length <= 1) throw new Error('Mindestens eine Person');
    const s = clone(state);
    s.people = s.people.filter(p => p.id !== pid);
    s.retired = [...(s.retired || []), pid];
    Object.keys(s.claims).forEach(k => { if (s.claims[k] === pid) delete s.claims[k]; });
    return s;
  }

  // ---------- Anmeldung: Claude-Konto (uid) ↔ Person ----------
  function personForUser(state, uid) {
    return uid ? state.people.find(p => p.uid === uid) || null : null;
  }

  function login(state, pid, uid) {
    const s = clone(state);
    const p = s.people.find(x => x.id === pid);
    if (!p) throw new Error('Unbekannte Person');
    if (p.uid && p.uid !== uid) throw new Error('Diese Person ist schon mit einem anderen Konto verbunden');
    s.people.forEach(x => { if (x.uid === uid) delete x.uid; });
    p.uid = uid;
    return s;
  }

  function logout(state, uid) {
    const s = clone(state);
    s.people.forEach(x => { if (x.uid === uid) delete x.uid; });
    return s;
  }

  function personName(state, pid) {
    const p = state.people.find(x => x.id === pid);
    return p ? p.name : 'Ehemalig';
  }

  // ---------- Auswertung ----------
  function scores(state, ws) {
    const a = ymd(ws), b = ymd(addDays(ws, 6));
    const r = {};
    state.people.forEach(p => { r[p.id] = 0; });
    state.done.forEach(x => { if (x.d >= a && x.d <= b && x.by in r) r[x.by] += taskPts(state.tasks.find(t => t.id === x.t)); });
    return r;
  }

  // Punkte in einem beliebigen Zeitraum (z. B. 4-Wochen-Bilanz)
  function scoresRange(state, from, to) {
    const a = ymd(from), b = ymd(to);
    const r = {};
    state.people.forEach(p => { r[p.id] = 0; });
    state.done.forEach(x => { if (x.d >= a && x.d <= b && x.by in r) r[x.by] += taskPts(state.tasks.find(t => t.id === x.t)); });
    return r;
  }

  // Punkte seit Beginn (alle Stempel)
  function totalScores(state) {
    const r = {};
    state.people.forEach(p => { r[p.id] = 0; });
    state.done.forEach(x => { if (x.by in r) r[x.by] += taskPts(state.tasks.find(t => t.id === x.t)); });
    return r;
  }

  // Titel der App (oben), änderbar in den Einstellungen; leer = Standard
  const DEFAULT_TITLE = 'Unser Haushalt';
  function setTitle(state, title) {
    const s = clone(state);
    const t = String(title || '').trim().slice(0, 40);
    if (!t || t === DEFAULT_TITLE) delete s.title; else s.title = t;
    return s;
  }
  const appTitle = state => state.title || DEFAULT_TITLE;

  // ---------- Haushalts-Check (gemeinsame Besprechung) ----------
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function setReview(state, date) {
    if (date !== null && (!DATE_RE.test(String(date)) || isNaN(parseYmd(date)))) throw new Error('Datum ungültig');
    const s = clone(state);
    if (date === null) delete s.review; else s.review = date;
    return s;
  }
  // 'none' | 'later' | 'soon' (≤ 3 Tage) | 'today' | 'overdue'
  function reviewStatus(review, today) {
    if (!review) return 'none';
    const d = daysBetween(today, parseYmd(review));
    return d < 0 ? 'overdue' : d === 0 ? 'today' : d <= 3 ? 'soon' : 'later';
  }
  // Nach dem Gespräch: nächster Termin standardmäßig in 4 Wochen
  const nextReview = today => ymd(addDays(today, 28));

  // Anzahl erledigter Aufgaben (ohne Gewichtung)
  function counts(state, ws) {
    const a = ymd(ws), b = ymd(addDays(ws, 6));
    const r = {};
    state.people.forEach(p => { r[p.id] = 0; });
    state.done.forEach(x => { if (x.d >= a && x.d <= b && x.by in r) r[x.by]++; });
    return r;
  }

  function taskPts(t) {
    if (!t) return 1; // gelöschte Aufgabe im Verlauf
    const n = t.pts !== undefined ? t.pts : EFFORT[t.id];
    return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 2;
  }

  // Erwartete Punkte pro Woche für eine Aufgabe
  function weeklyLoad(t) {
    const f = FREQ[t.freq] || FREQ.w;
    const times = f.target || (f.every ? 7 / f.every : NEED_PER_WEEK);
    return taskPts(t) * times;
  }

  function areaLoad(state, areaId) {
    return state.tasks.filter(t => t.area === areaId).reduce((n, t) => n + weeklyLoad(t), 0);
  }

  // Wer hat wie viel Wochen-Last übernommen? Nicht übernommenes unter 'frei'.
  function claimedLoad(state) {
    const r = { frei: 0 };
    state.people.forEach(p => { r[p.id] = 0; });
    state.tasks.forEach(t => { const c = state.claims[t.id]; r[c in r ? c : 'frei'] += weeklyLoad(t); });
    return r;
  }

  function taskEffort(t) {
    const min = t.min !== undefined ? t.min : DEF_MIN[t.id] !== undefined && t.pts === EFFORT[t.id] ? DEF_MIN[t.id] : MINUTES[taskPts(t) - 1];
    const dislike = t.dislike !== undefined ? t.dislike : t.pts === undefined || t.pts === EFFORT[t.id] ? (DEF_DISLIKE[t.id] || 2) : 2;
    return { min, dislike };
  }

  function setEffort(state, taskId, { min, dislike }) {
    const s = clone(state);
    const t = s.tasks.find(x => x.id === taskId);
    if (!t) throw new Error('Unbekannte Aufgabe');
    const cur = taskEffort(t);
    const m = min !== undefined ? Number(min) : cur.min, d = dislike !== undefined ? Number(dislike) : cur.dislike;
    t.pts = calcPts(m, d); t.min = m; t.dislike = d;
    return s;
  }

  // Alle Standardaufgaben zurück auf den Vorschlag; eigene Aufgaben bleiben
  function resetEffort(state) {
    const s = clone(state);
    s.tasks.forEach(t => { if (DEF_MIN[t.id] !== undefined) { t.min = DEF_MIN[t.id]; t.dislike = DEF_DISLIKE[t.id] || 2; t.pts = EFFORT[t.id]; } });
    return s;
  }

  function setPts(state, taskId, n) {
    n = Number(n);
    if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error('Punkte müssen 1 bis 5 sein');
    const s = clone(state);
    const t = s.tasks.find(x => x.id === taskId);
    if (!t) throw new Error('Unbekannte Aufgabe');
    t.pts = n;
    return s;
  }

  function openCount(state, ws) {
    return state.tasks.filter(t => taskStatus(state, t, ws).open).length;
  }

  // Wer ist die Aufgabe? 'all' | 'mine' | 'open'
  function visible(state, task, ws, filter, me) {
    if (filter === 'mine') return state.claims[task.id] === me;
    if (filter === 'open') return taskStatus(state, task, ws).open;
    return true;
  }

  // ---------- Dokument (für das geteilte Speichern) ----------
  function serialize(state) {
    return JSON.stringify(state).replace(/</g, '\\u003c');
  }

  // opts.pwa: eigenständige, installierbare Web-App (Manifest, iPhone-Tags, Offline-Service-Worker)
  function buildDoc(state, opts = {}) {
    const pwa = opts.pwa ? '<link rel="manifest" href="manifest.webmanifest">\n' +
      '<meta name="theme-color" content="#f6efdf">\n' +
      '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n' +
      '<meta name="apple-mobile-web-app-status-bar-style" content="default">\n' +
      '<meta name="apple-mobile-web-app-title" content="Haushalt">\n' +
      '<link rel="apple-touch-icon" href="icons/icon-180.png">\n<link rel="icon" type="image/png" href="icons/icon-192.png">\n' : '';
    const sw = opts.pwa ? '<script>if (\'serviceWorker\' in navigator) addEventListener(\'load\', () => navigator.serviceWorker.register(\'sw.js\').catch(() => {}));</script>\n' : '';
    return '<!DOCTYPE html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1' + (opts.pwa ? ', viewport-fit=cover' : '') + '">\n' + pwa +
      '<title>Unser Haushalt</title>\n' +
      '<meta name="claude:search" content="Gemeinsamer Putzplan für einen Haushalt mit Katzen. Aufgaben sind nach Räumen gruppiert, jede mit eigenem Rhythmus. Man hakt erledigte Aufgaben ab, sieht wer was gemacht hat und kann Bereiche übernehmen. Bunte, verspielte Wochenansicht wie ein Haushaltsplan oder Chore-Tracker.">\n' +
      '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
      '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;800&family=Nunito:wght@400;600;800&display=swap">\n' +
      '<link rel="stylesheet" href="app.css">\n</head>\n<body>\n' +
      '<div id="app"><p class="boot">Miau … lädt</p></div>\n' +
      '<script id="state" type="application/json">' + serialize(state) + '</script>\n' +
      '<script src="logic.js"></script>\n<script src="app.js"></script>\n' + sw + '</body>\n</html>\n';
  }

  function readState(text) {
    try {
      const s = JSON.parse(text);
      if (!s || !Array.isArray(s.tasks) || !Array.isArray(s.done)) return defaultState();
      s.claims = s.claims || {};
      s.people = Array.isArray(s.people) && s.people.length && s.people.every(p => p && p.id)
        ? s.people : defaultState().people;
      s.areas = Array.isArray(s.areas) && s.areas.length ? s.areas : AREAS.map(a => ({ ...a }));
      return migrate(s);
    } catch (e) {
      return defaultState();
    }
  }

  // Datenformat-Versionen. Alte Speicherstände werden beim Laden angehoben, Verlauf bleibt erhalten.
  function migrate(s) {
    if ((s.v || 1) < 2) {
      const d = defaultState().tasks;
      const take = id => d.find(t => t.id === id);
      s.tasks = s.tasks.map(t => {
        if (t.id === 'dw-out' && t.freq === 'daily') return { ...t, freq: 'need', note: take('dw-out').note };
        if (t.id === 'shop' && t.name === 'Einkaufen gehen') return { ...t, name: take('shop').name, freq: 'w' };
        return t;
      });
      if (!s.tasks.some(t => t.id === 'plan-all') && s.areas.some(a => a.id === 'alltag')) {
        const i = s.tasks.findIndex(t => t.id === 'plan');
        s.tasks.splice(i < 0 ? s.tasks.length : i + 1, 0, take('plan-all'));
      }
      s.v = 2;
    }
    if (s.v < 3) {
      s.tasks.forEach(t => { if (t.pts === undefined) t.pts = EFFORT[t.id] || 2; });
      s.v = 3;
    }
    return s;
  }

  // ---------- Datenbank-Abbildung ----------
  // config/main: Personen, Bereiche, Aufgaben, Zuständigkeiten.
  // stamps/<Wochenstart>_<Person>: alle Stempel einer Person in einer Woche.
  // So schreibt jede Person nur ihre eigenen Wochen-Dokumente; nichts überschreibt sich gegenseitig.
  function configOf(state) {
    const c = { v: state.v, people: state.people, areas: state.areas, tasks: state.tasks, claims: state.claims };
    if (state.review) c.review = state.review;
    if (state.title) c.title = state.title;
    return c;
  }
  const stampKey = e => ymd(weekStart(parseYmd(e.d))) + '_' + e.by;
  function toStampDocs(done) {
    const out = {};
    done.forEach(e => {
      const k = stampKey(e);
      if (!out[k]) out[k] = { by: e.by, w: k.split('_')[0], items: [] };
      const it = { t: e.t, d: e.d };
      if (e.at) it.at = e.at;
      out[k].items.push(it);
    });
    return out;
  }
  function fromStampDocs(docs) {
    const done = [];
    docs.forEach(doc => (doc && Array.isArray(doc.items) ? doc.items : []).forEach(it => {
      if (it && typeof it.t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(it.d)) done.push(it.at ? { t: it.t, by: doc.by, d: it.d, at: it.at } : { t: it.t, by: doc.by, d: it.d });
    }));
    return done;
  }
  // Was muss nach einer Änderung geschrieben werden? config: neues Objekt oder null; stamps: {key: body | null (= löschen)}
  function dbChanges(prev, next) {
    const ch = { config: null, stamps: {} };
    if (JSON.stringify(configOf(prev)) !== JSON.stringify(configOf(next))) ch.config = clone(configOf(next));
    const a = toStampDocs(prev.done), b = toStampDocs(next.done);
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) ch.stamps[k] = b[k] || null;
    });
    return ch;
  }

  const api = {
    FREQ, AREAS, defaultState, ymd, parseYmd, addDays, weekStart, daysBetween, isoWeek,
    doneIn, taskStatus, markDate, tapTask, finishArea, history, addDone, removeDone, doneStep, undoStep, stepOpen, cycleClaim, areaOwner, claimArea,
    addTask, removeTask, addArea, updateArea, removeArea, updateTask, renamePerson, setAvatar, MAX_IMG, addPerson, removePerson, personForUser, login, logout, personName, MAX_PEOPLE, taskIcon, areaIcon, ICONS, scores, scoresRange, totalScores, setTitle, appTitle, DEFAULT_TITLE, setReview, reviewStatus, nextReview, counts, taskPts, weeklyLoad, areaLoad, claimedLoad, setPts, EFFORT, MINUTES, calcPts, taskEffort, setEffort, resetEffort, openCount, visible, serialize, buildDoc, readState, migrate, configOf, toStampDocs, fromStampDocs, dbChanges
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HH = api;
})(typeof self !== 'undefined' ? self : this);
