/* Haushalt – Oberfläche. Logik steckt in logic.js (window.HH). */
{
  const H = window.HH;
  const $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#ff7a6b', '#2ec4b6', '#9b7bff', '#ffb02e', '#ff5ca8', '#3a9bff', '#8ccf3f', '#b07a52'];
  const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const AREA_VAR = { coral: '--coral', tangerine: '--tangerine', sky: '--sky', pink: '--pink', lilac: '--lilac', aqua: '--aqua', sun: '--sunc', lime: '--lime' };
  const PAW = '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="21" rx="7.5" ry="6.5"/><ellipse cx="7" cy="13" rx="3" ry="4"/><ellipse cx="12.5" cy="7.5" rx="3" ry="4"/><ellipse cx="19.5" cy="7.5" rx="3" ry="4"/><ellipse cx="25" cy="13" rx="3" ry="4"/></svg>';

  const stateEl = $('#state');
  let state = H.readState(stateEl ? stateEl.textContent : '');
  let ui = { off: 0, filter: 'all', settings: false, profile: false, cfg: false, detail: null, explain: false, review: false, menu: false };
  let me = null, uid = null, mode = 'local'; // mode: 'account' | 'local'
  let artifact = null, saveTimer = null, saveState = 'idle';
  const hot = window.claude && window.claude.hot;

  // ---------- Diagnose (Standard aller Apps) ----------
  const VERSION = '2.2.0';
  const REPO = 'heldmanc/Household-app-';
  const ERR_KEY = 'hh-errs', SEEN_KEY = 'hh-errs-seen';
  const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  // Nur technische Meldungen, keine Inhalte (Namen, Aufgaben) speichern
  function logErr(step, err) {
    const msg = String((err && (err.code ? err.code + ': ' : '') + (err.message || err)) || 'unbekannt').slice(0, 200);
    const list = ls.get(ERR_KEY, []);
    list.push({ at: new Date().toISOString().slice(0, 19), step, msg });
    ls.set(ERR_KEY, list.slice(-15));
    try { console.warn('[Haushalt]', step, msg); } catch (e) {}
  }
  addEventListener('error', e => logErr('fehler', e.error || e.message));
  addEventListener('unhandledrejection', e => logErr('promise', e.reason));
  function diagText() {
    const errs = ls.get(ERR_KEY, []);
    return [
      'App: Unser Haushalt ' + VERSION,
      'Browser: ' + navigator.userAgent,
      'Bildschirm: ' + innerWidth + '×' + innerHeight + ' @' + devicePixelRatio,
      'Speicher (Gerät): ' + (navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'unbekannt'),
      'Datenbank: ' + (db ? 'verbunden' : 'nicht verfügbar') + ', Konfig geladen: ' + cfgLoaded + ', Stempel geladen: ' + stampsLoaded,
      'Speicherstatus: ' + saveState + ', Seiten-Speicher: ' + (artifact ? 'ja' : 'nein'),
      'Anmeldung: ' + mode + ', Konto erkannt: ' + (uid ? 'ja' : 'nein') + ', Person gewählt: ' + (me ? 'ja' : 'nein'),
      'Anzahl: Personen ' + state.people.length + ', Aufgaben ' + state.tasks.length + ', Stempel ' + state.done.length + ', Zuständigkeiten ' + Object.keys(state.claims).length,
      'Woche: ' + (ui.off || 0) + ', Datenversion: ' + state.v,
      'Letzte Fehler (' + errs.length + '):',
      ...(errs.length ? errs.map(e => '  ' + e.at + ' [' + e.step + '] ' + e.msg) : ['  keine'])
    ].join('\n');
  }
  function reportUrl() {
    const errs = ls.get(ERR_KEY, []);
    const title = 'Diagnose ' + VERSION + ': ' + (errs.length ? errs[errs.length - 1].step + ' – ' + errs[errs.length - 1].msg.slice(0, 60) : 'Bericht');
    const body = ('Was ist passiert? (optional)\n\n\n```\n' + diagText() + '\n```').slice(0, 6000);
    return 'https://github.com/' + REPO + '/issues/new?labels=diagnose&title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
  }

  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const ws = () => H.addDays(H.weekStart(today()), ui.off * 7);
  const color = pid => { const i = state.people.findIndex(p => p.id === pid); return i < 0 ? '#9a93ad' : COLORS[i % COLORS.length]; };
  const initial = pid => H.personName(state, pid).trim().charAt(0).toUpperCase() || '?';
  const fmt = d => `${d.getDate()}. ${MON[d.getMonth()]}`;

  // ---------- Katzen ----------
  // Zwei Tuxedo-Katzen, stilisiert nach Fotos der echten Katzen.
  // Mochi ('a'): schmale weiße Blesse, die zur weißen Schnauze breiter wird, rosa Nase, weiße Brust, lange weiße Vorderbeine mit rosa Ballen.
  // Nori ('b'): Gesicht fast ganz schwarz, kleiner weißer Kinnfleck, weißer Zickzack-Streifen auf der Brust, weiße Socken, buschiger Schwanz.
  let gid = 0;
  const FUR = '#1b1a1f', FUR2 = '#302e36', CREAM = '#f5f2ea', PINK = '#e7a3ad';
  function catFace(v) {
    const k = 'g' + (gid++);
    const white = v === 'a'
      ? `<path d="M50 36 C48.6 45 47.4 53 45 60 C37 63 33 72 37 80 C41 87 59 87 63 80 C67 72 63 63 55 60 C52.6 53 51.4 45 50 36Z" fill="url(#${k}w)"/>`
      : `<path d="M45 83 C46 80 54 80 55 83 C54 86.5 46 86.5 45 83Z" fill="url(#${k}w)"/>`;
    const nose = v === 'a' ? PINK : '#3a363f';
    return `<defs>
      <radialGradient id="${k}f" cx=".45" cy=".35" r=".75"><stop offset="0" stop-color="${FUR2}"/><stop offset="1" stop-color="${FUR}"/></radialGradient>
      <linearGradient id="${k}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${CREAM}"/></linearGradient>
      <radialGradient id="${k}e" cx=".5" cy=".5" r=".55"><stop offset=".55" stop-color="#e9c75c"/><stop offset=".85" stop-color="#c99a2e"/><stop offset="1" stop-color="#7d5d16"/></radialGradient></defs>
      <path d="M18 50 C16 40 17 26 20 14 C27 18 34 25 38 30 C45 28 55 28 62 30 C66 25 73 18 80 14 C83 26 84 40 82 50 C86 62 82 76 72 84 C64 90 57 92 50 92 C43 92 36 90 28 84 C18 76 14 62 18 50Z" fill="url(#${k}f)"/>
      <path d="M24 22 C27 25 31 29 33 32 L25 38 C24 33 23 27 24 22Z M76 22 C73 25 69 29 67 32 L75 38 C76 33 77 27 76 22Z" fill="#6e5a5e" opacity=".8"/>
      <path d="M24 24 l3 6 M26 23 l2 7 M76 24 l-3 6 M74 23 l-2 7" stroke="#d9d2c8" stroke-width=".8" opacity=".6"/>
      ${white}
      <ellipse cx="35" cy="55.5" rx="7.6" ry="7.2" fill="url(#${k}e)"/><ellipse cx="65" cy="55.5" rx="7.6" ry="7.2" fill="url(#${k}e)"/>
      <circle cx="35" cy="55.8" r="5" fill="#141317"/><circle cx="65" cy="55.8" r="5" fill="#141317"/>
      <circle cx="33" cy="53.6" r="1.6" fill="#fff" opacity=".95"/><circle cx="63" cy="53.6" r="1.6" fill="#fff" opacity=".95"/>
      <circle cx="37" cy="58" r=".7" fill="#fff" opacity=".7"/><circle cx="67" cy="58" r=".7" fill="#fff" opacity=".7"/>
      <path d="M27 51.5 C30 47.5 40 47.5 43 51.5 M57 51.5 C60 47.5 70 47.5 73 51.5" stroke="#0c0b0e" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      <path d="M46.6 68.5 Q50 66.8 53.4 68.5 Q51.6 72 50 72.4 Q48.4 72 46.6 68.5Z" fill="${nose}"/>
      <path d="M50 72.4 L50 74.6 M50 74.6 Q47.6 77 45.2 76 M50 74.6 Q52.4 77 54.8 76" stroke="${v === 'a' ? '#6d6772' : '#6d6772'}" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M22 44 q3 -1 5 1 M24 48 q3 -1 5 1 M78 44 q-3 -1 -5 1 M76 48 q-3 -1 -5 1" stroke="${FUR2}" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".9"/>
      <path d="M6 64 Q20 65 35 71 M7 72 Q21 70 35 74 M9 80 Q22 76 36 76 M94 64 Q80 65 65 71 M93 72 Q79 70 65 74 M91 80 Q78 76 64 76" stroke="#ece8df" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".85"/>`;
  }

  // Profilbild ohne eigenes Bild: Katze im Personenkreis (abwechselnd Mochi und Nori)
  function catHead(fill, size = 34, v = 'a') {
    return `<svg class="ava" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="${fill}"/><g transform="translate(6 6) scale(.88)">${catFace(v)}</g></svg>`;
  }

  function sittingCat(x, y, v, tailCls) {
    const k = 'b' + (gid++);
    const body = `<path d="M26 84 C18 98 16 120 22 134 C30 140 70 140 78 134 C84 120 82 98 74 84 C66 80 34 80 26 84Z" fill="url(#${k})"/>`;
    const front = v === 'a'
      // Mochi: große weiße Brust, lange weiße Vorderbeine, rosa Ballen am rechten Pfötchen
      ? `<path d="M36 86 C32 98 33 114 38 124 L62 124 C67 114 68 98 64 86 C57 91 43 91 36 86Z" fill="${CREAM}"/>
         <path d="M33 104 C31 116 31 128 33 138 L45 138 C46 128 46 114 44 104Z M67 104 C69 116 69 128 67 138 L55 138 C54 128 54 114 56 104Z" fill="${CREAM}"/>
         <path d="M45 108 C46 118 46 128 45 136 M55 108 C54 118 54 128 55 136" stroke="#d8d2c6" stroke-width="1.2" fill="none"/>
         <ellipse cx="39" cy="138" rx="8.5" ry="4.8" fill="${CREAM}"/><ellipse cx="61" cy="138" rx="8.5" ry="4.8" fill="${CREAM}"/>
         <ellipse cx="61" cy="139" rx="3" ry="1.8" fill="${PINK}"/><circle cx="57" cy="136.6" r="1.1" fill="${PINK}"/><circle cx="61" cy="135.8" r="1.1" fill="${PINK}"/><circle cx="65" cy="136.6" r="1.1" fill="${PINK}"/>`
      // Nori: schwarze Beine mit weißen Socken, weißer Zickzack-Streifen auf der Brust
      : `<path d="M46 88 C50 94 44 98 50 104 C56 110 48 114 52 120 C54 124 48 126 50 130 C46 126 50 122 46 118 C42 112 50 108 44 102 C40 96 46 92 46 88Z" fill="${CREAM}"/>
         <path d="M33 104 C31 116 31 128 33 138 L45 138 C46 128 46 114 44 104Z M67 104 C69 116 69 128 67 138 L55 138 C54 128 54 114 56 104Z" fill="${FUR2}" opacity=".55"/>
         <path d="M31 132 C31 128 47 128 47 132 L47 139 L31 139Z M53 132 C53 128 69 128 69 132 L69 139 L53 139Z" fill="${CREAM}"/>
         <ellipse cx="39" cy="138.5" rx="8.5" ry="4.6" fill="${CREAM}"/><ellipse cx="61" cy="138.5" rx="8.5" ry="4.6" fill="${CREAM}"/>`;
    const tail = v === 'a'
      ? `<path class="${tailCls}" d="M74 132 C96 132 108 116 104 96 C102 86 94 84 92 90 C98 104 92 120 72 122Z" fill="${FUR}"/>`
      : `<path class="${tailCls}" d="M72 134 C100 136 116 116 110 92 C107 80 96 78 92 86 C100 102 94 118 70 120Z" fill="${FUR}"/>
         <path d="M98 90 l5 -3 M103 98 l6 -2 M104 108 l6 0 M100 118 l5 3" stroke="${FUR2}" stroke-width="1.4" stroke-linecap="round"/>`;
    return `<g transform="translate(${x} ${y})">
      <defs><linearGradient id="${k}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${FUR}"/><stop offset=".55" stop-color="${FUR2}"/><stop offset="1" stop-color="${FUR}"/></linearGradient></defs>
      ${tail}${body}${front}
      ${catFace(v)}</g>`;
  }
  const HERO = `<svg class="hero" viewBox="0 0 260 210" role="img" aria-label="Zwei Tuxedo-Katzen sitzen in einem Weidenkorb">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe4ec"/><stop offset=".62" stop-color="#eef3e6"/><stop offset=".62" stop-color="#a9c58e"/><stop offset="1" stop-color="#86a96f"/></linearGradient>
      <clipPath id="circ"><circle cx="130" cy="98" r="96"/></clipPath></defs>
    <circle cx="130" cy="98" r="96" fill="url(#sky)"/>
    <g clip-path="url(#circ)"><path d="M40 52 q12 -10 26 -2 q10 -8 20 2 q-6 8 -46 0z" fill="#fff" opacity=".9"/><path d="M168 36 q10 -8 22 -2 q8 -6 16 2 q-4 6 -38 0z" fill="#fff" opacity=".85"/>
      <path d="M34 120 q40 -14 96 -6 q50 -8 98 6 v40 h-194z" fill="#97b87d" opacity=".7"/></g>
    ${sittingCat(26, 2, 'a', 'tail')}${sittingCat(130, 14, 'b', 'tail t2')}
    <path d="M26 148 h208 l-14 58 h-180z" fill="#c9a36b"/>
    <path d="M30 160 h200 M34 174 h192 M38 188 h184" stroke="#a9834e" stroke-width="3"/>
    <path d="M60 150 v54 M92 150 v56 M130 150 v56 M168 150 v56 M200 150 v54" stroke="#b48d58" stroke-width="4"/>
    <path d="M24 148 h212" stroke="#8f6a3a" stroke-width="9" stroke-linecap="round"/>
    <path d="M112 150 q24 -20 50 -2" stroke="#6f9fb8" stroke-width="8" fill="none" stroke-linecap="round"/></svg>`;

  // Profilbild einer Person: eigenes Bild > Emoji > Katze in Personenfarbe
  function avatar(pid, size = 34) {
    const p = state.people.find(x => x.id === pid);
    if (p && p.img && /^data:image\/(png|jpeg|webp|gif);base64,/.test(p.img))
      return `<img class="ava pic" src="${esc(p.img)}" width="${size}" height="${size}" alt="">`;
    if (p && p.emoji) return `<span class="ava emo" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .62)}px;background:${color(pid)}">${esc(p.emoji)}</span>`;
    const idx = state.people.findIndex(x => x.id === pid);
    return catHead(color(pid), size, idx % 2 ? 'b' : 'a');
  }

  const EMOJIS = ['🐱', '😺', '🐈', '🐯', '🦊', '🐶', '🐼', '🐨', '🦁', '🐸', '🐵', '🦄', '🐙', '🦉', '🐝', '🌻', '🌵', '🍕', '🍓', '🥑', '☕', '🎸', '🎧', '🚀', '⭐', '🌈', '🔥', '💜', '🧹', '🧽', '😎', '🤓'];

  function profile() {
    const p = state.people.find(x => x.id === me);
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ph">
      <div class="row"><h2 id="ph" style="flex:1">Mein Profil</h2><button class="btn ghost" id="pclose">Fertig</button></div>
      <div class="pbig">${avatar(me, 96)}</div>
      <h3>So heiße ich</h3>
      <div class="row"><input id="myname" data-rename="${esc(me)}" value="${esc(p.name)}" maxlength="20" aria-label="Mein Name"></div>
      <h3>Emoji aussuchen</h3>
      <div class="emojis">${EMOJIS.map(e => `<button class="emo-b ${p.emoji === e ? 'on' : ''}" data-emoji="${e}" aria-label="Emoji ${e}">${e}</button>`).join('')}</div>
      <div class="row"><input id="pemoji" placeholder="oder eigenes Emoji eintippen" maxlength="8" aria-label="Eigenes Emoji"><button class="btn" id="pemoji-set">Nehmen</button></div>
      <h3>Oder ein eigenes Bild</h3>
      <div class="row"><button class="btn" id="pupload">Bild hochladen</button><button class="btn ghost" id="pcat">Zurück zur Katze</button>
        <input type="file" id="pfile" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
      <p class="mini">PNG, JPG, WebP oder GIF. Wird automatisch klein gerechnet.</p>
    </div></div>`;
  }

  // Bild auf 128 px quadratisch zuschneiden, damit es klein im geteilten Speicher liegt
  function shrink(file) {
    return new Promise((ok, fail) => {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return fail(new Error('Nur PNG, JPG, WebP oder GIF'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
        const k = Math.min(img.width, img.height), g = c.getContext('2d');
        g.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, n, n);
        URL.revokeObjectURL(url);
        let out = c.toDataURL('image/png');
        if (out.length > H.MAX_IMG) out = c.toDataURL('image/jpeg', .82);
        ok(out);
      };
      img.onerror = () => fail(new Error('Bild konnte nicht gelesen werden'));
      img.src = url;
    });
  }

  // ---------- Speichern (geteilt) ----------
  // ---------- Datenbank (geteilt, live) ----------
  let db = null, dbReady = false, cfgLoaded = false, stampsLoaded = false, pendingRender = false;
  const queues = {};
  // Ein Schreibvorgang nach dem anderen pro Dokument
  function write(path, body) {
    queues[path] = (queues[path] || Promise.resolve()).then(() => body ? db.doc(path).set(body) : db.doc(path).delete());
    return queues[path];
  }
  async function persist(prev, next) {
    const ch = H.dbChanges(prev, next);
    const jobs = [];
    if (ch.config) jobs.push(write('config/main', ch.config));
    Object.entries(ch.stamps).forEach(([k, body]) => jobs.push(write('stamps/' + k, body)));
    if (!jobs.length) return;
    saveState = 'pending'; setSave();
    try { await Promise.all(jobs); saveState = 'saved'; }
    catch (e) { logErr('speichern', e); saveState = e && e.code === 'invalid_argument' ? 'readonly' : e && e.code === 'quota_exceeded' ? 'full' : 'error'; }
    setSave();
  }
  // Neu zeichnen, außer jemand tippt gerade in ein Feld (dann nach dem Verlassen)
  function liveRender() {
    const a = document.activeElement;
    if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { if (!pendingRender) { pendingRender = true; a.addEventListener('blur', () => { pendingRender = false; render(); }, { once: true }); } return; }
    render();
  }
  function connectDb(d) {
    db = d;
    const timer = setTimeout(() => { if (!dbReady) { logErr('laden', 'Datenbank antwortet nicht (10 s)'); saveState = 'slow'; setSave(); } }, 10000);
    const ready = () => { if (cfgLoaded && stampsLoaded && !dbReady) { dbReady = true; clearTimeout(timer); saveState = 'saved'; setSave(); } };
    db.doc('config/main').onSnapshot(snap => {
      if (snap.exists) {
        const c = snap.data();
        state = H.readState(JSON.stringify({ ...c, done: state.done }));
        if (uid) { const p = H.personForUser(state, uid); me = p ? p.id : null; }
      }
      if (!snap.metadata.fromCache) { cfgLoaded = true; ready(); }
      liveRender();
    }, e => { logErr('laden', e); saveState = 'error'; setSave(); liveRender(); });
    db.collection('stamps').onSnapshot(q => {
      state = { ...state, done: H.fromStampDocs(q.docs.map(x => x.data())) };
      if (!q.metadata.fromCache) { stampsLoaded = true; ready(); }
      liveRender();
    }, e => { logErr('laden', e); saveState = 'error'; setSave(); liveRender(); });
  }

  // Eigenständige App (ohne Claude): Daten bleiben auf diesem Gerät
  const LOCAL_KEY = 'hh-state';
  function saveLocal() { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch (e) { logErr('lokal-speichern', e); } }

  function commit(next, msg) {
    const prev = state;
    state = next;
    render();
    if (msg) toast(msg);
    if (db) { persist(prev, next); return; }
    if (!artifact) { saveLocal(); saveState = 'local'; setSave(); return; }
    saveState = 'pending'; setSave();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await artifact.publish(H.buildDoc(state)); saveState = 'saved'; }
      catch (e) { logErr('seite-speichern', e); saveState = /not_(granted|writer)/.test(String(e && (e.code || e.message || e))) ? 'readonly' : 'error'; }
      setSave();
    }, 700);
  }
  function setSave() {
    const el = $('#save'); if (!el) return;
    // Nur Probleme zeigen; „gespeichert“, „speichert …“ und „nur lokal“ bleiben unsichtbar
    if (!['error', 'readonly', 'full', 'slow'].includes(saveState)) { el.textContent = ''; el.hidden = true; return; }
    el.hidden = false;
    el.textContent = { idle: '', pending: 'speichert …', saved: 'gespeichert', local: 'nur auf diesem Gerät, wird nicht geteilt', readonly: 'nur Lesen: keine Bearbeitungsrechte', error: 'Speichern fehlgeschlagen, bitte nochmal', full: 'Speicher voll', slow: 'Verbindung langsam, Daten evtl. nicht aktuell' }[saveState];
  }
  // Zuletzt mit „Fertig“ abgehakte Bereiche, pro Gerät gemerkt: { Bereich: { w, by, entries, claims } }
  const FIN_KEY = 'hh-fertig';
  const finished = areaId => { const f = ls.get(FIN_KEY, {})[areaId]; return f && f.w === H.ymd(ws()) && f.by === me && H.stepOpen(state, f) ? f : null; };
  const setFinished = (areaId, f) => { const all = ls.get(FIN_KEY, {}); if (f) all[areaId] = f; else delete all[areaId]; ls.set(FIN_KEY, all); };
  function undo(step, areaId) {
    if (areaId) setFinished(areaId, null);
    act(() => H.undoStep(state, step), step.entries.length > 1 ? 'Zurückgenommen, ' + step.entries.length + ' Stempel entfernt' : 'Zurückgenommen');
  }
  function act(fn, msg) {
    try { commit(fn(), msg); } catch (e) { toast(e.message || 'Hat nicht geklappt'); }
  }

  const YAY = ['Miau, danke!', 'Super gemacht!', 'Die Tuxis schnurren.', 'Pfote drauf!', 'Stempel gesetzt!'];
  function tap(taskId) {
    try {
      const n = new Date(), at = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
      const r = H.tapTask(state, taskId, me, H.markDate(ws(), today()), ui.off ? undefined : at);
      if (r.action === 'none') return toast('Schon erledigt von ' + H.personName(state, r.by));
      const step = H.doneStep(state, r.state);
      commit(r.state);
      toast(r.released ? 'Erledigt und wieder frei' : YAY[Math.floor(Math.random() * YAY.length)], () => undo(step));
    } catch (e) { logErr('stempeln', e); toast(e.message || 'Hat nicht geklappt'); }
  }
  function finish(areaId) {
    try {
      const n = new Date(), at = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
      const r = H.finishArea(state, areaId, me, H.markDate(ws(), today()), ui.off ? undefined : at, ws());
      const a = state.areas.find(x => x.id === areaId);
      const step = H.doneStep(state, r.state);
      setFinished(areaId, { w: H.ymd(ws()), by: me, ...step });
      commit(r.state);
      toast((a ? a.name : 'Bereich') + ' geschafft! ' + r.added.length + ' Stempel, wieder frei', () => undo(step, areaId));
    } catch (e) { logErr('abhaken', e); toast(e.message || 'Hat nicht geklappt'); }
  }

  let toastT;
  let toastNow = null; // überlebt das Neuzeichnen, sonst verschwindet „Rückgängig“ beim Abgleich
  function toast(msg, onUndo) {
    toastNow = { msg, onUndo };
    clearTimeout(toastT); toastT = setTimeout(() => { toastNow = null; const t = $('#toast'); if (t) t.classList.remove('show'); }, onUndo ? 8000 : 2200);
    drawToast();
  }
  function drawToast() {
    const t = $('#toast'); if (!t || !toastNow) return;
    const { msg, onUndo } = toastNow;
    t.innerHTML = (me ? avatar(me, 30) : catHead('#ffb02e', 30)) + '<span></span>';
    t.querySelector('span').textContent = msg;
    if (onUndo) {
      const b = document.createElement('button');
      b.id = 'undo'; b.textContent = 'Rückgängig';
      b.onclick = () => { toastNow = null; onUndo(); };
      t.append(b);
    }
    t.classList.add('show');
  }

  // ---------- Anmeldung ----------
  function gate() {
    const cards = state.people.map(p => {
      const taken = mode === 'account' && p.uid && p.uid !== uid;
      return `<button class="pcard" data-login="${esc(p.id)}" ${taken ? 'disabled' : ''}>${avatar(p.id, 64)}${esc(p.name)}
        <small>${taken ? 'schon mit einem anderen Konto verbunden' : 'Das bin ich'}</small></button>`;
    }).join('');
    $('#app').innerHTML = `<main class="gate"><div class="box">${HERO}
      <h1>Wer putzt heute mit?</h1>
      <p>${mode === 'account' ? 'Wähle dich einmal aus. Danach erkennt die App dich automatisch über dein Claude-Konto, auf jedem Gerät.' : 'Wähle dich aus. Ohne Konto merkt sich nur dieses Gerät, wer du bist.'}</p>
      <div class="people">${cards}</div>
      <p class="mini">Namen und Anzahl der Personen kannst du danach unter „Einstellungen“ ändern.</p></div></main><div id="toast" class="toast" role="status"></div>`;
  }

  function doLogin(pid) {
    if (mode === 'account') {
      try { const next = H.login(state, pid, uid); me = pid; commit(next, 'Hallo ' + H.personName(next, pid) + '!'); }
      catch (e) { toast(e.message); }
    } else {
      me = pid; try { localStorage.setItem('hh-me', pid); } catch (e) {}
      render(); toast('Hallo ' + H.personName(state, pid) + '!');
    }
  }
  function doLogout() {
    ui.settings = false;
    if (mode === 'account') { const next = H.logout(state, uid); me = null; commit(next); }
    else { me = null; try { localStorage.removeItem('hh-me'); } catch (e) {} render(); }
  }

  // ---------- Hauptansicht ----------
  function taskRow(t, area, w) {
    const st = H.taskStatus(state, t, w);
    const f = H.FREQ[t.freq];
    const claim = state.claims[t.id];
    let meta = f.label + ' · ' + H.taskPts(t) + ' Pkt';
    if (st.kind === 'need') meta += st.n ? ' · diese Woche ' + Object.entries(st.tally).map(([p, n]) => H.personName(state, p) + ' ' + n + '×').join(', ') : ' · diese Woche noch nicht';
    if (st.kind === 'interval') {
      if (st.complete) meta += ' · erledigt';
      else if (!st.last) meta += ' · noch nie gemacht';
      else if (st.due) meta += ' · zuletzt ' + fmt(H.parseYmd(st.last));
      else meta += ' · wieder dran ab ' + fmt(H.parseYmd(st.next));
    }
    let extra = '';
    // Jede Erledigung = ein Stempel auf der Kachel. Stempel antippen entfernt ihn.
    // Stempel in Reihenfolge: frühere nur als kleine Badges (Person), der letzte voll mit Name und Zeit.
    // Antippen öffnet die Detailansicht.
    const entries = st.entries.length ? '<div class="entries">' + st.entries.map((e, i) => {
      const day = DAYS[(H.parseYmd(e.d).getDay() + 6) % 7];
      const nm = H.personName(state, e.by);
      const label = `Stempel von ${esc(nm)}, ${day}${e.at ? ' ' + esc(e.at) : ''}. Antippen für Details`;
      if (i < st.entries.length - 1) return `<button class="stamp mini" style="--pc:${color(e.by)}" data-detail="${esc(t.id)}" aria-label="${label}" title="${esc(nm)}">${avatar(e.by, 24)}</button>`;
      return `<button class="stamp last" style="--pc:${color(e.by)}" data-detail="${esc(t.id)}" aria-label="${label}">${avatar(e.by, 22)}<span>${esc(nm)} · ${day}${e.at ? ' ' + esc(e.at) : ''}</span></button>`;
    }).join('') + '</div>' : '';
    const rest = st.kind === 'interval' && !st.due && !st.complete;
    const frac = t.freq === 'x2' ? `<span class="frac">${st.n}/2</span>` : st.n && t.freq !== 'w' && st.kind !== 'interval' ? `<span class="frac">${st.n}×</span>` : '';
    return `<div class="task ${st.complete ? 'done' : ''} ${rest ? 'rest' : ''}" data-task="${esc(t.id)}">
      <button class="check ${st.complete ? 'full' : ''}" data-do="${esc(t.id)}" aria-label="${esc(t.name)} erledigt">${PAW}${frac}</button>
      <div><div class="tname"><span class="ico" aria-hidden="true">${esc(H.taskIcon(t))}</span>${esc(t.name)}</div><div class="meta">${esc(meta)}</div><button class="owner ${claim !== undefined ? 'set' : ''}" data-claim="${esc(t.id)}" style="${claim !== undefined ? '--pc:' + color(claim) : ''}" aria-label="Zuständig: ${claim !== undefined ? esc(H.personName(state, claim)) : 'niemand'}. Antippen zum Wechseln">${claim !== undefined ? avatar(claim, 20) + esc(H.personName(state, claim)) : '+ zuständig'}</button>${extra}${entries}</div>
      <button class="who" data-stamp="${esc(t.id)}" aria-label="Ich habe ${esc(t.name)} gemacht" title="Ich hab's gemacht">wer?</button></div>`;
  }

  // Bereiche auf- und zuklappen (pro Gerät gemerkt)
  let collapsed = new Set(ls.get('hh-collapsed', []));
  const toggleArea = id => { collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); ls.set('hh-collapsed', [...collapsed]); render(); };

  const fmtLong = ymdStr => { const d = H.parseYmd(ymdStr); return `${DAYS[(d.getDay() + 6) % 7]}, ${d.getDate()}. ${MON[d.getMonth()]}`; };

  function main() {
    const w = ws();
    const tot = H.totalScores(state);
    const wk = H.scores(state, w);
    const best = Math.max(...Object.values(tot));
    const open = H.openCount(state, w);
    const meP = state.people.find(p => p.id === me);
    const rs = H.reviewStatus(state.review, today());
    const areas = state.areas.map(a => {
      const tasks = state.tasks.filter(t => t.area === a.id && H.visible(state, t, w, ui.filter, me));
      if (!tasks.length) return '';
      const all = state.tasks.filter(t => t.area === a.id);
      const doneN = all.filter(t => H.taskStatus(state, t, w).complete).length;
      const owner = H.areaOwner(state, a.id);
      const shut = collapsed.has(a.id);
      const actions = owner === me
        ? `<button class="take on" data-finish="${esc(a.id)}" aria-label="${esc(a.name)} fertig abhaken">✓ Fertig</button><button class="take" data-take="${esc(a.id)}" aria-label="${esc(a.name)} wieder abgeben">Abgeben</button>`
        : owner !== undefined
          ? `<span class="taken" title="Hat sich ${esc(H.personName(state, owner))} vorgenommen">${avatar(owner, 22)}${esc(H.personName(state, owner))} ist dran</span>`
          : `<button class="take" data-take="${esc(a.id)}" aria-label="${esc(a.name)} übernehmen">Übernehmen</button>`;
      const back = owner !== me && finished(a.id) ? `<button class="take" data-unfinish="${esc(a.id)}" aria-label="${esc(a.name)} doch nicht fertig, Stempel zurücknehmen">Doch nicht fertig</button>` : '';
      return `<section class="area ${shut ? 'shut' : ''}" style="--c:var(${AREA_VAR[a.color] || '--lilac'})" data-area="${esc(a.id)}">
        <div class="ahead">
          <button class="fold" data-fold="${esc(a.id)}" aria-expanded="${!shut}" aria-label="${esc(a.name)} ${shut ? 'aufklappen' : 'zuklappen'}">
            <span class="ico" aria-hidden="true">${esc(H.areaIcon(a))}</span><h2>${esc(a.name)}</h2>
            <span class="cnt">${doneN}/${all.length}</span><span class="chev" aria-hidden="true">${shut ? '▸' : '▾'}</span></button>
          <div class="arow"><span class="load">≈ ${Math.round(H.areaLoad(state, a.id))} Pkt/Woche</span><span class="acts">${back}${actions}</span></div>
          <div class="abar" aria-hidden="true"><i style="width:${Math.round(doneN / all.length * 100)}%"></i></div>
        </div>
        ${shut ? '' : tasks.map(t => taskRow(t, a, w)).join('')}</section>`;
    }).join('');
    const empty = ui.filter === 'mine' ? 'Du hast noch nichts übernommen. Tippe bei einer Aufgabe auf „+ zuständig“ oder bei einem Bereich auf „Übernehmen“.'
      : 'Alles erledigt. Die Katzen sind stolz auf euch.';
    const reviewChip = state.review
      ? `<button class="hchip ${rs === 'later' ? '' : 'hot'}" id="review" aria-label="Haushalts-Check am ${fmtLong(state.review)}">🗓️ ${rs === 'today' ? 'Heute' : rs === 'overdue' ? 'Fällig' : (d => `${d.getDate()}. ${MON[d.getMonth()]}`)(H.parseYmd(state.review))}</button>`
      : `<button class="hchip" id="review" aria-label="Haushalts-Check planen">🗓️ Check-in</button>`;
    $('#app').innerHTML = `
    <header class="band"><div class="wrap">
      <div class="top">
        <div class="tblock"><h1>${esc(H.appTitle(state))}<svg class="bow" viewBox="0 0 40 22" aria-hidden="true"><path d="M20 11 L2 1 Q0 11 2 21Z M20 11 L38 1 Q40 11 38 21Z" fill="#e9b949"/><circle cx="20" cy="11" r="4.5" fill="#2a2320"/></svg></h1>
        <span class="openline">${open ? `Noch ${open} ${open === 1 ? 'Aufgabe' : 'Aufgaben'} offen diese Woche` : 'Alles geschafft diese Woche!'}</span></div>
        <button class="me hello gear" id="menu" title="Einstellungen" aria-label="Einstellungen">⚙️<span class="sr">Hallo <b>${esc(meP ? meP.name : '')}</b>, Einstellungen</span></button>
      </div>
      <div class="hrow">
        <div class="scores" aria-label="Punkte insgesamt">${state.people.map(p => `<div class="score ${tot[p.id] && tot[p.id] === best && state.people.length > 1 ? 'lead' : ''}" style="--pc:${color(p.id)}">
          <span class="crown" aria-hidden="true">👑</span>${avatar(p.id, 38)}
          <span class="sc"><span class="num">${tot[p.id]}</span><span class="nm">${esc(p.name)}</span></span>
          ${wk[p.id] ? `<span class="wk" title="+${wk[p.id]} diese Woche" aria-label="+${wk[p.id]} diese Woche">+${wk[p.id]}</span>` : ''}</div>`).join('')}
          ${reviewChip}</div>
      </div>
    </div></header>
    <main class="wrap">
      ${newErrors() ? `<div class="errbar" role="alert"><span>Es gab einen Fehler. Fehlerbericht senden?</span><a class="btn" id="errya" href="${esc(reportUrl())}" target="_blank" rel="noopener">Ja</a><button class="btn ghost" id="errno">Nein</button></div>` : ''}
      ${rs === 'today' || rs === 'overdue' || rs === 'soon' ? `<div class="checkin" role="status">${catHead('#e9b949', 44, 'a')}<span><b>${rs === 'soon' ? 'Bald' : rs === 'today' ? 'Heute' : 'Fällig'}: Haushalts-Check</b>${rs === 'soon' ? ' am ' + fmtLong(state.review) : ''}. Kurz zusammensetzen: Läuft's fair? Punkte oder Aufgaben anpassen?</span>
        ${rs !== 'soon' ? '<button class="btn" id="reviewdone">Besprochen ✓</button>' : ''}<button class="btn ghost" id="review2">Ändern</button></div>` : ''}
      <div class="tools" role="toolbar">
        ${[['all', 'Alle'], ['mine', 'Meine'], ['open', 'Offen']].map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`).join('')}
        <button class="chip icon ghosty" id="foldall" aria-label="${collapsed.size >= state.areas.length ? 'Expand: alle aufklappen' : 'Collapse: alle zuklappen'}" title="${collapsed.size >= state.areas.length ? 'Expand' : 'Collapse'}">${collapsed.size >= state.areas.length
          ? '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 9l5-5 5 5M7 15l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
          : '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4l5 5 5-5M7 20l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'}</button>
        <span class="grow"></span><span class="save" id="save" role="status"></span>
      </div>
      <div class="areas">${areas || `<div class="empty">${catHead('#e9b949', 80)}<p>${empty}</p></div>`}</div>
    </main>
    ${ui.settings ? settings() : ''}${ui.profile ? profile() : ''}${ui.cfg ? configurator() : ''}${ui.detail ? detail() : ''}${ui.explain ? explainer() : ''}${ui.review ? reviewSheet() : ''}${ui.menu ? menuSheet() : ''}
    <div id="toast" class="toast" role="status"></div>`;
    setSave(); drawToast();
  }

  // Ein Zahnrad für alles: Profil, Punkte, Personen & Aufgaben, Check-in, Erklärung, Diagnose
  function menuSheet() {
    const meP = state.people.find(p => p.id === me);
    const item = (id, ico, t, sub) => `<button class="mitem" id="${id}"><span class="mico" aria-hidden="true">${ico}</span><span><b>${t}</b><span class="mini">${sub}</span></span><span aria-hidden="true">›</span></button>`;
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mh">
      <div class="row"><h2 id="mh" style="flex:1">Einstellungen</h2><button class="btn ghost" id="mclose">Fertig</button></div>
      <div class="mme">${avatar(me, 48)}<b>${esc(meP ? meP.name : '')}</b></div>
      <div class="mlist">
        ${item('profile', '👤', 'Mein Profil', 'Name, Emoji oder Foto')}
        ${item('cfg', '⭐', 'Punkte', 'Aufwand der Aufgaben gemeinsam festlegen')}
        ${item('settings', '👥', 'Personen & Aufgaben', 'Mitbewohner, neue Aufgaben, Diagnose, Abmelden')}
        ${item('review', '🗓️', 'Haushalts-Check', state.review ? 'Nächster: ' + fmtLong(state.review) : 'Termin planen')}
        ${item('explain', '❓', "So funktioniert's", 'Stempel, Punkte, Übernehmen')}
      </div>
    </div></div>`;
  }

  // So funktioniert's: alles, was man als Nutzer wissen muss
  function explainer() {
    const sec = (t, b) => `<h3>${t}</h3><p>${b}</p>`;
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="eh">
      <div class="row"><h2 id="eh" style="flex:1">So funktioniert's</h2><button class="btn ghost" id="eclose">Schließen</button></div>
      ${sec('🐾 Stempeln', 'Wenn du etwas erledigt hast, tippst du auf die Aufgabe oder auf „wer?“. Dein Stempel erscheint nach einer Sekunde, und du kannst sofort wieder stempeln. Jeder Stempel zählt, auch mehrmals am Tag. Der letzte Stempel zeigt Name und Uhrzeit, die früheren sind kleine Katzen-Badges. Antippen öffnet den Verlauf; dort kannst du einen Stempel löschen.')}
      ${sec('⭐ Punkte', 'Jede Aufgabe hat 1 bis 5 Punkte: nach Dauer (5 Min = 1 bis 1 Std+ = 5), unbeliebte Aufgaben +1, beliebte −1. Pro Stempel bekommst du die Punkte der Aufgabe. Oben stehen eure Punkte insgesamt, darunter was diese Woche dazukam. Die Krone trägt, wer gerade vorne liegt. Unter „Punkte“ stellt ihr die Werte gemeinsam ein.')}
      ${sec('📋 „Noch … offen“', 'Zählt die Aufgaben, die diese Woche noch fehlen: wöchentliche ohne Stempel, „2× pro Woche“ mit weniger als zwei, tägliche, solange nicht jeden Tag gestempelt wurde, und Aufgaben „alle 2/3 Wochen“ nur, wenn sie dran sind. „Nach Bedarf“ (z. B. Spülmaschine) ist nie offen. Die Woche beginnt am Montag.')}
      ${sec('🙋 Übernehmen und Fertig', 'Mit „Übernehmen“ nimmst du dir einen ganzen Bereich vor, die anderen sehen „… ist dran“. Mit „✓ Fertig“ bekommt jede noch offene Aufgabe des Bereichs einen Stempel, und der Bereich ist wieder frei. Vertippt? Direkt danach „Rückgängig“, später in der Woche „Doch nicht fertig“. „Abgeben“ gibt ihn ohne Stempel zurück. Bei einzelnen Aufgaben legst du mit „+ zuständig“ fest, wer sich kümmert; nach deinem eigenen Stempel ist sie wieder frei.')}
      ${sec('🗓️ Haushalts-Check', 'Legt ein Datum fest, an dem ihr kurz besprecht, ob alles fair läuft. Ein paar Tage vorher erinnert die App euch oben. Nach „Besprochen ✓“ schlägt sie den nächsten Termin in 4 Wochen vor. Ihr könnt den Termin auch in euren Kalender übernehmen.')}
      ${sec('🔄 Gemeinsam und live', 'Alles wird sofort gespeichert und erscheint ohne Neuladen bei allen, die die App offen haben. Jede Person meldet sich einmal an und wird danach über ihr Claude-Konto erkannt.')}
      ${sec('🛠️ Wenn etwas hakt', 'Unter Einstellungen → Diagnose kannst du mit einem Tipp einen Fehlerbericht an Claude schicken.')}
    </div></div>`;
  }

  // Haushalts-Check planen
  function reviewSheet() {
    const t = today(), v = state.review || H.nextReview(t);
    const d = H.parseYmd(v), d2 = H.addDays(d, 1);
    const g = x => H.ymd(x).replace(/-/g, '');
    const cal = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Haushalts-Check 🐾') + '&dates=' + g(d) + '/' + g(d2) +
      '&details=' + encodeURIComponent('Kurz zusammensetzen: Läuft die Aufteilung fair? Punkte oder Aufgaben anpassen? Bereiche neu verteilen?');
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rh">
      <div class="row"><h2 id="rh" style="flex:1">Haushalts-Check</h2><button class="btn ghost" id="rclose">Fertig</button></div>
      <p>Wann wollt ihr das nächste Mal kurz besprechen, ob alles gut läuft? Ein paar Tage vorher erinnert euch die App.</p>
      <div class="row"><input type="date" id="rdate" value="${esc(v)}" min="${H.ymd(t)}" aria-label="Datum"><button class="btn" id="rsave">Speichern</button></div>
      <div class="row">${[[7, 'in 1 Woche'], [14, 'in 2 Wochen'], [28, 'in 4 Wochen']].map(([n, l]) => `<button class="chip" data-rin="${n}">${l}</button>`).join('')}</div>
      ${state.review ? `<div class="row"><a class="btn ghost" href="${esc(cal)}" target="_blank" rel="noopener">In Google Kalender eintragen</a><button class="btn ghost" id="rdel">Termin löschen</button></div>` : ''}
      <p class="mini">Ideen fürs Gespräch: Was hat genervt? Stimmen die Punkte? Wer übernimmt nächste Woche welchen Bereich?</p>
    </div></div>`;
  }

  const ptsOpts = v => [1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === v ? 'selected' : ''}>${n} Pkt</option>`).join('');

  const MOODS = [[1, '😊', 'mache ich gern'], [2, '😐', 'neutral'], [3, '😖', 'unbeliebt']];

  // Konfigurator: Punkte gemeinsam festlegen über Dauer + Beliebtheit
  function configurator() {
    const total = state.tasks.reduce((n, t) => n + H.weeklyLoad(t), 0);
    const cl = H.claimedLoad(state);
    return `<div class="overlay" id="overlay"><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="ch">
      <div class="row"><h2 id="ch" style="flex:1">Punkte festlegen</h2><button class="btn ghost" id="cfgclose">Fertig</button></div>
      <p>Setzt euch kurz zusammen und geht die Liste durch. Für jede Aufgabe wählt ihr, <b>wie lange</b> sie dauert und <b>wie gern</b> ihr sie macht. Daraus berechnet die App die Punkte.</p>
      <div class="rule"><b>Regel:</b> 5 Min = 1 · 15 Min = 2 · 30 Min = 3 · 45 Min = 4 · 1 Std+ = 5 Punkte. Unbeliebt 😖 gibt +1, gern 😊 −1. Mindestens 1, höchstens 5.</div>
      <p class="mini">Gesamt pro Woche ≈ ${Math.round(total)} Punkte. Übernommen: ${state.people.map(p => `${esc(p.name)} ≈ ${Math.round(cl[p.id])}`).join(' · ')} · frei ≈ ${Math.round(cl.frei)}</p>
      ${state.areas.map(a => `<h3>${esc(H.areaIcon(a))} ${esc(a.name)}</h3>` + state.tasks.filter(t => t.area === a.id).map(t => {
        const ef = H.taskEffort(t);
        return `<div class="cfg" data-cfg="${esc(t.id)}"><span class="cname">${esc(H.taskIcon(t))} ${esc(t.name)}<span class="mini"> · ${H.FREQ[t.freq].label}</span></span>
          <select data-min="${esc(t.id)}" aria-label="Dauer für ${esc(t.name)}">${H.MINUTES.map(m => `<option value="${m}" ${m === ef.min ? 'selected' : ''}>${m === 60 ? '1 Std+' : m + ' Min'}</option>`).join('')}</select>
          <span class="moods">${MOODS.map(([v, e, l]) => `<button class="mood" data-dis="${esc(t.id)}" data-v="${v}" aria-pressed="${ef.dislike === v}" aria-label="${l}" title="${l}">${e}</button>`).join('')}</span>
          <span class="badge">${H.taskPts(t)} Pkt</span></div>`;
      }).join('')).join('')}
      <div class="row" style="margin-top:18px"><button class="btn ghost" id="cfgreset">Vorschlag wiederherstellen</button><span class="mini" style="flex:1">Schaut alle paar Wochen nochmal drauf und passt an, was sich falsch anfühlt.</span></div>
    </div></div>`;
  }

  // Detailansicht einer Aufgabe: alle Stempel mit Datum und Uhrzeit, neueste zuerst
  function detail() {
    const t = state.tasks.find(x => x.id === ui.detail);
    if (!t) { ui.detail = null; return ''; }
    const hist = H.history(state, t.id);
    const per = {};
    hist.forEach(e => { per[e.by] = (per[e.by] || 0) + 1; });
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dh">
      <div class="row"><h2 id="dh" style="flex:1">${esc(H.taskIcon(t))} ${esc(t.name)}</h2><button class="btn ghost" id="dclose">Fertig</button></div>
      <p class="mini">${H.FREQ[t.freq].label} · ${H.taskPts(t)} ${H.taskPts(t) === 1 ? "Punkt" : "Punkte"} pro Stempel · insgesamt ${hist.length}× ${hist.length ? '(' + Object.entries(per).map(([p, n]) => esc(H.personName(state, p)) + ' ' + n + '×').join(', ') + ')' : ''}</p>
      ${hist.length ? '<ol class="hist">' + hist.map(e => {
        const dt = H.parseYmd(e.d);
        return `<li>${avatar(e.by, 34)}<span class="hn"><b>${esc(H.personName(state, e.by))}</b><span class="mini">${DAYS[(dt.getDay() + 6) % 7]}, ${dt.getDate()}. ${MON[dt.getMonth()]} ${dt.getFullYear()}${e.at ? ', ' + esc(e.at) + ' Uhr' : ''}</span></span>
          <button class="btn x" data-undo='${esc(JSON.stringify(e))}' aria-label="Stempel von ${esc(H.personName(state, e.by))} entfernen">×</button></li>`;
      }).join('') + '</ol>' : '<p>Noch keine Stempel.</p>'}
    </div></div>`;
  }

  const treeOpen = new Set(); // aufgeklappte Ordner im Baum (nur während der Sitzung)

  function settings() {
    const freqOpts = Object.entries(H.FREQ).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('');
    const areaOpts = state.areas.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
      <div class="row"><h2 id="sh" style="flex:1">Einstellungen</h2><button class="btn ghost" id="close">Fertig</button></div>
      <h3>App-Einstellungen</h3>
      <div class="row"><label class="mini" for="apptitle" style="width:100%">Name der App</label><input id="apptitle" value="${esc(H.appTitle(state))}" maxlength="40" placeholder="${esc(H.DEFAULT_TITLE)}"></div>
      <p class="mini" style="margin-top:14px">Bereiche und Aufgaben: Ordner antippen zum Aufklappen, Felder direkt ändern. Punkte stellt ihr unter „Punkte“ ein.</p>
      <div class="tree">
      ${state.areas.map(a => {
        const ts = state.tasks.filter(t => t.area === a.id);
        return `<details class="node" data-node="${esc(a.id)}" ${treeOpen.has(a.id) ? 'open' : ''}>
          <summary><span class="tw" aria-hidden="true">▸</span><span aria-hidden="true">📁</span><span class="nico">${esc(H.areaIcon(a))}</span><b>${esc(a.name)}</b><span class="mini">${ts.length} ${ts.length === 1 ? 'Aufgabe' : 'Aufgaben'}</span></summary>
          <div class="nbody">
            <div class="row arearow"><input class="icon-in" data-aicon="${esc(a.id)}" value="${esc(H.areaIcon(a))}" maxlength="8" aria-label="Symbol von ${esc(a.name)}">
              <input data-aname="${esc(a.id)}" value="${esc(a.name)}" maxlength="40" aria-label="Name des Bereichs ${esc(a.name)}">
              <button class="btn x" data-rmarea="${esc(a.id)}" aria-label="Bereich ${esc(a.name)} löschen" title="${ts.length ? 'Erst Aufgaben verschieben oder löschen' : 'Bereich löschen'}" ${ts.length ? 'disabled' : ''}>×</button></div>
            ${ts.map(t => `<div class="leaf" data-leaf="${esc(t.id)}">
              <input class="icon-in" data-ticon="${esc(t.id)}" value="${esc(H.taskIcon(t))}" maxlength="8" aria-label="Symbol von ${esc(t.name)}">
              <input class="lname" data-tname="${esc(t.id)}" value="${esc(t.name)}" maxlength="80" aria-label="Name der Aufgabe ${esc(t.name)}">
              <select data-tfreq="${esc(t.id)}" aria-label="Rhythmus von ${esc(t.name)}">${Object.entries(H.FREQ).map(([k, f]) => `<option value="${k}" ${k === t.freq ? 'selected' : ''}>${f.label}</option>`).join('')}</select>
              <select data-tarea="${esc(t.id)}" aria-label="Bereich von ${esc(t.name)}">${state.areas.map(x => `<option value="${esc(x.id)}" ${x.id === t.area ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
              <span class="mini">${H.taskPts(t)} Pkt</span>
              <button class="btn x" data-rmtask="${esc(t.id)}" aria-label="${esc(t.name)} löschen">×</button></div>`).join('')}
          </div></details>`;
      }).join('')}
      </div>
      <div class="row"><input id="newareaicon" class="icon-in" placeholder="🌿" maxlength="8" aria-label="Symbol des neuen Bereichs"><input id="newareaname" placeholder="Neuer Bereich, z. B. Balkon" maxlength="40"><button class="btn" id="addarea">Bereich hinzufügen</button></div>
      <h3>Neue Aufgabe</h3>
      <div class="row"><input id="newicon" class="icon-in" placeholder="🪞" maxlength="8" aria-label="Symbol (Emoji)"><input id="newtask" placeholder="z. B. Spiegel putzen" maxlength="80"></div>
      <div class="row"><select id="newarea" aria-label="Bereich">${areaOpts}</select><select id="newfreq" aria-label="Rhythmus">${freqOpts}</select><select id="newpts" class="pts" aria-label="Aufwand in Punkten">${ptsOpts(2)}</select><button class="btn" id="addtask">Hinzufügen</button></div>
      <h3>Personen (${state.people.length})</h3>
      <p class="mini">Wie viele wohnen mit? Bis zu ${H.MAX_PEOPLE} Personen.</p>
      ${state.people.map(p => `<div class="row">${avatar(p.id, 36)}
        <input id="name-${esc(p.id)}" data-rename="${esc(p.id)}" value="${esc(p.name)}" aria-label="Name von ${esc(p.name)}" maxlength="20">
        <span class="mini">${p.uid ? 'angemeldet' : 'noch nicht angemeldet'}</span>
        <button class="btn x" data-rmperson="${esc(p.id)}" aria-label="${esc(p.name)} entfernen" ${state.people.length <= 1 ? 'disabled' : ''}>×</button></div>`).join('')}
      <div class="row"><input id="newperson" placeholder="Name der neuen Person" maxlength="20"><button class="btn" id="addperson" ${state.people.length >= H.MAX_PEOPLE ? 'disabled' : ''}>Person hinzufügen</button></div>
      <h3>Diagnose</h3>
      <p class="mini">Wenn etwas nicht klappt: Bericht an Claude schicken. Öffnet ein vorausgefülltes GitHub-Issue, das du nur noch absendest. Das Issue ist öffentlich und enthält nur technische Daten, keine Namen oder Aufgaben.</p>
      <pre class="diag" id="diag">${esc(diagText())}</pre>
      <div class="row"><a class="btn" id="report" href="${esc(reportUrl())}" target="_blank" rel="noopener">Fehlerbericht an Claude senden</a><button class="btn ghost" id="copydiag">Kopieren</button></div>
      <h3>Konto</h3>
      <div class="row"><span class="mini" style="flex:1">${mode === 'account' ? 'Angemeldet über dein Claude-Konto.' : 'Ohne Konto, nur auf diesem Gerät gemerkt.'}</span><button class="btn ghost" id="logout">Abmelden</button></div>
    </div></div>`;
  }

  // Neue Fehler seit dem letzten Fragen?
  function newErrors() { return ls.get(ERR_KEY, []).length > ls.get(SEEN_KEY, 0); }

  function render() {
    if (!me || !state.people.some(p => p.id === me)) { me = null; gate(); return; }
    const y = scrollY, sy = document.querySelector('.sheet') ? document.querySelector('.sheet').scrollTop : 0; main(); scrollTo(0, y); const sh = document.querySelector('.sheet'); if (sh) sh.scrollTop = sy;
  }

  // ---------- Ereignisse ----------
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('#errya, #report')) { ls.set(SEEN_KEY, ls.get(ERR_KEY, []).length); setTimeout(render, 50); return; }
    const b = e.target.closest('button');
    if (!b) {
      if (e.target.id === 'overlay') { ui.settings = ui.profile = ui.cfg = ui.explain = ui.review = ui.menu = false; ui.detail = null; render(); return; }
      const tile = e.target.closest('.task[data-task]');
      if (tile) { const w = tile.querySelector('[data-stamp]'); if (w) w.click(); } // ganze Kachel = „wer?“
      return;
    }
    const d = b.dataset;
    if (d.login) return doLogin(d.login);
    if (d.do) { const w = b.closest('.task').querySelector('[data-stamp]'); if (w) w.click(); return; }
    if (d.detail) { ui.detail = d.detail; return render(); }
    if (d.fold) return toggleArea(d.fold);
    if (d.rin) return act(() => H.setReview(state, H.ymd(H.addDays(today(), Number(d.rin)))), 'Check-in gespeichert');
    if (d.undo) return act(() => H.removeDone(state, JSON.parse(d.undo)), 'Stempel entfernt');
    if (d.stamp) { // „wer?“ bei nach-Bedarf-Aufgaben: kurz meinen Namen zeigen, dann Stempel setzen, Knopf wieder leer
      if (b.disabled) return;
      b.disabled = true; b.classList.add('set'); b.style.background = color(me); b.style.borderColor = color(me);
      b.innerHTML = avatar(me, 30);
      setTimeout(() => tap(d.stamp), 900);
      return;
    }
    if (d.claim) return act(() => H.cycleClaim(state, d.claim, me));
    if (d.take) { const mine = H.areaOwner(state, d.take) === me; return act(() => H.claimArea(state, d.take, me), mine ? 'Wieder frei' : 'Vorgenommen! Abhaken mit „✓ Fertig“'); }
    if (d.finish) return finish(d.finish);
    if (d.unfinish) { const f = finished(d.unfinish); return f && undo(f, d.unfinish); }
    if (d.filter) { ui.filter = d.filter; return render(); }
    if (d.rmperson) return act(() => H.removePerson(state, d.rmperson), 'Person entfernt');
    if (d.dis) return act(() => H.setEffort(state, d.dis, { dislike: Number(d.v) }));
    if (d.emoji) return act(() => H.setAvatar(state, me, { emoji: d.emoji }), 'Neues Profilbild!');
    if (d.rmarea) return act(() => H.removeArea(state, d.rmarea), 'Bereich gelöscht');
    if (d.rmtask) return act(() => H.removeTask(state, d.rmtask), 'Aufgabe gelöscht');
    switch (b.id) {
      case 'prev': ui.off--; return render();
      case 'next': ui.off++; return render();
      case 'now': ui.off = 0; return render();
      case 'menu': ui.menu = true; return render();
      case 'mclose': ui.menu = false; return render();
      case 'settings': ui.menu = false; ui.settings = true; return render();
      case 'close': ui.settings = false; return render();
      case 'logout': return doLogout();
      case 'cfg': ui.menu = false; ui.cfg = true; return render();
      case 'dclose': ui.detail = null; return render();
      case 'explain': ui.menu = false; ui.explain = true; return render();
      case 'eclose': ui.explain = false; return render();
      case 'review': case 'review2': ui.menu = false; ui.review = true; return render();
      case 'rclose': ui.review = false; return render();
      case 'rsave': return act(() => H.setReview(state, $('#rdate').value), 'Check-in gespeichert');
      case 'rdel': return act(() => H.setReview(state, null), 'Termin gelöscht');
      case 'reviewdone': return act(() => H.setReview(state, H.nextReview(today())), 'Super! Nächster Check-in in 4 Wochen');
      case 'foldall': { const all = collapsed.size >= state.areas.length; collapsed = new Set(all ? [] : state.areas.map(a => a.id)); ls.set('hh-collapsed', [...collapsed]); return render(); }
      case 'errno': ls.set(SEEN_KEY, ls.get(ERR_KEY, []).length); return render();
      case 'copydiag': try { navigator.clipboard.writeText(diagText()).then(() => toast('Kopiert'), () => toast('Kopieren nicht möglich')); } catch (e) { toast('Kopieren nicht möglich'); } return;
      case 'cfgclose': ui.cfg = false; return render();
      case 'cfgreset': return act(() => H.resetEffort(state), 'Vorschlag wiederhergestellt');
      case 'profile': ui.menu = false; ui.profile = true; return render();
      case 'pclose': ui.profile = false; return render();
      case 'pcat': return act(() => H.setAvatar(state, me, null), 'Wieder Katze');
      case 'pupload': return $('#pfile').click();
      case 'pemoji-set': return act(() => H.setAvatar(state, me, { emoji: $('#pemoji').value }), 'Emoji gespeichert');
      case 'addperson': return act(() => H.addPerson(state, $('#newperson').value), 'Willkommen im Haushalt!');
      case 'addarea': return act(() => H.addArea(state, $('#newareaname').value, $('#newareaicon').value), 'Bereich hinzugefügt');
      case 'addtask': return act(() => H.addTask(state, $('#newarea').value, $('#newtask').value, $('#newfreq').value, $('#newpts').value, $('#newicon').value), 'Aufgabe hinzugefügt');
    }
  });
  document.addEventListener('toggle', e => { const n = e.target.dataset && e.target.dataset.node; if (n) { e.target.open ? treeOpen.add(n) : treeOpen.delete(n); } }, true);

  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.rename;
    if (id) act(() => H.renamePerson(state, id, e.target.value));
    const mn = e.target.dataset && e.target.dataset.min;
    if (mn) act(() => H.setEffort(state, mn, { min: Number(e.target.value) }));
    const pt = e.target.dataset && e.target.dataset.pts;
    if (pt) act(() => H.setPts(state, pt, e.target.value), 'Punkte angepasst');
    if (e.target.id === 'apptitle') act(() => H.setTitle(state, e.target.value), 'Name geändert');
    const ds = e.target.dataset || {};
    if (ds.aname) act(() => H.updateArea(state, ds.aname, { name: e.target.value }), 'Bereich umbenannt');
    if (ds.aicon) act(() => H.updateArea(state, ds.aicon, { icon: e.target.value }));
    if (ds.tname) act(() => H.updateTask(state, ds.tname, { name: e.target.value }), 'Aufgabe umbenannt');
    if (ds.ticon) act(() => H.updateTask(state, ds.ticon, { icon: e.target.value }));
    if (ds.tfreq) act(() => H.updateTask(state, ds.tfreq, { freq: e.target.value }), 'Rhythmus geändert');
    if (ds.tarea) { treeOpen.add(e.target.value); act(() => H.updateTask(state, ds.tarea, { area: e.target.value }), 'Verschoben'); }
    if (e.target.id === 'pfile' && e.target.files[0])
      shrink(e.target.files[0]).then(img => act(() => H.setAvatar(state, me, { img }), 'Schickes Foto!')).catch(err => toast(err.message));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (ui.settings || ui.profile || ui.cfg || ui.detail || ui.explain || ui.review || ui.menu)) { ui.settings = ui.profile = ui.cfg = ui.explain = ui.review = ui.menu = false; ui.detail = null; render(); }
    if (e.key === 'Enter' && e.target.id === 'newtask') $('#addtask').click();
    if (e.key === 'Enter' && e.target.id === 'newperson') $('#addperson').click();
  });
  addEventListener('claude:export', e => e.detail.setRows('.areas', state.tasks.map(t => {
    const st = H.taskStatus(state, t, ws());
    return { Bereich: (state.areas.find(a => a.id === t.area) || {}).name || '', Aufgabe: t.name, Rhythmus: H.FREQ[t.freq].label,
      Zuständig: state.claims[t.id] ? H.personName(state, state.claims[t.id]) : '', Erledigt: st.entries.map(x => H.personName(state, x.by) + ' ' + x.d).join(', ') };
  })));

  // ---------- Start ----------
  function start(saved) {
    if (saved && typeof saved.off === 'number') ui = { ...ui, ...saved, settings: !!saved.settings, profile: !!saved.profile, cfg: !!saved.cfg, detail: saved.detail || null, explain: !!saved.explain, review: !!saved.review, menu: !!saved.menu, off: 0 };
    if (hot) hot.snapshot(() => ui);
    try { const l = localStorage.getItem('hh-me'); if (l) me = l; } catch (e) {}
    const use = window.claude && window.claude.use;
    if (!use) { try { const saved = localStorage.getItem(LOCAL_KEY); if (saved) state = H.readState(saved); } catch (e) { logErr('lokal-laden', e); } }
    render();
    if (!use) { saveState = 'local'; setSave(); return; }
    window.claude.use('db').then(d => {
      if (d) return connectDb(d);
      return window.claude.use('artifact').then(a => { artifact = a; if (!a) { saveState = 'local'; setSave(); } });
    }).catch(() => {});
    window.claude.use('user').then(async u => {
      if (!u) return;
      try { uid = await u.id(); } catch (e) { uid = null; }
      if (!uid) return;
      mode = 'account';
      const p = H.personForUser(state, uid);
      me = p ? p.id : null;
      render();
    }).catch(() => {});
  }
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
