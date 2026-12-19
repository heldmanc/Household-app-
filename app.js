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
  let ui = { off: 0, filter: 'all', settings: false, profile: false, cfg: false };
  let me = null, uid = null, mode = 'local'; // mode: 'account' | 'local'
  let artifact = null, saveTimer = null, saveState = 'idle';
  const hot = window.claude && window.claude.hot;

  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const ws = () => H.addDays(H.weekStart(today()), ui.off * 7);
  const color = pid => { const i = state.people.findIndex(p => p.id === pid); return i < 0 ? '#9a93ad' : COLORS[i % COLORS.length]; };
  const initial = pid => H.personName(state, pid).trim().charAt(0).toUpperCase() || '?';
  const fmt = d => `${d.getDate()}. ${MON[d.getMonth()]}`;

  // ---------- Katzen ----------
  // Zwei Anime-Tuxedo-Katzen. Variante 'a' (Mochi): klassische weiße Blesse. Variante 'b' (Nori): fast ganz schwarz, nur ein kleines weißes Schnäuzchen.
  let gid = 0;
  function catFace(v, eye) {
    const k = 'g' + (gid++);
    const white = v === 'a'
      ? '<path d="M50 30 C45 42 33 52 30 64 C28 80 40 88 50 88 C60 88 72 80 70 64 C67 52 55 42 50 30Z" fill="#fff"/>'
      : '<path d="M41 70 C41 64 59 64 59 70 C59 78 41 78 41 70Z" fill="#fff"/><ellipse cx="50" cy="86" rx="7" ry="3.5" fill="#fff"/>';
    const mouthC = v === 'a' ? '#17151c' : '#17151c';
    return `<defs><radialGradient id="${k}" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#fff7b0"/><stop offset=".55" stop-color="${eye}"/><stop offset="1" stop-color="#3f7a2a"/></radialGradient>
      <radialGradient id="${k}s" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#3a3644"/><stop offset="1" stop-color="#111015"/></radialGradient></defs>
      <path d="M14 46 C10 30 12 14 16 8 C22 10 32 18 38 24 C46 22 54 22 62 24 C68 18 78 10 84 8 C88 14 90 30 86 46 C92 58 92 74 82 84 C72 94 60 96 50 96 C40 96 28 94 18 84 C8 74 8 58 14 46Z" fill="url(#${k}s)"/>
      <path d="M20 14 C24 18 29 22 32 26 L22 34 C20 28 19 20 20 14Z M80 14 C76 18 71 22 68 26 L78 34 C80 28 81 20 80 14Z" fill="#ff9fbd"/>
      ${white}
      <ellipse cx="32" cy="58" rx="11" ry="13" fill="url(#${k})"/><ellipse cx="68" cy="58" rx="11" ry="13" fill="url(#${k})"/>
      <ellipse cx="32" cy="60" rx="6.5" ry="9.5" fill="#17151c"/><ellipse cx="68" cy="60" rx="6.5" ry="9.5" fill="#17151c"/>
      <circle cx="28" cy="53" r="4.2" fill="#fff"/><circle cx="64" cy="53" r="4.2" fill="#fff"/>
      <circle cx="36" cy="65" r="1.8" fill="#fff"/><circle cx="72" cy="65" r="1.8" fill="#fff"/>
      <path d="M21 47 q10 -5 19 0 M60 47 q9 -5 19 0" stroke="#000" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".55"/>
      <ellipse cx="22" cy="74" rx="7" ry="4" fill="#ff8fb1" opacity=".55"/><ellipse cx="78" cy="74" rx="7" ry="4" fill="#ff8fb1" opacity=".55"/>
      <path d="M47 70 Q50 68 53 70 Q51.5 73 50 73.5 Q48.5 73 47 70Z" fill="#ff7aa6"/>
      <path d="M50 73.5 Q47 78 43 76 M50 73.5 Q53 78 57 76" stroke="${mouthC}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M12 70 l14 1.5 M12 77 l14 -2 M88 70 l-14 1.5 M88 77 l-14 -2" stroke="#ffffffb0" stroke-width="1.3" stroke-linecap="round"/>`;
  }

  // Profilbild ohne eigenes Bild: Katze im Personenkreis (abwechselnd Mochi und Nori)
  function catHead(fill, size = 34, v = 'a') {
    return `<svg class="ava" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="${fill}"/><g transform="translate(9 9) scale(.82)">${catFace(v, '#b6e35a')}</g></svg>`;
  }

  function sittingCat(x, y, v, eye, tailCls) {
    const chest = v === 'a' ? '<path d="M38 96 C34 112 36 128 50 132 C64 128 66 112 62 96Z" fill="#fff"/>' : '';
    const paws = v === 'a' ? '#fff' : '#17151c';
    return `<g transform="translate(${x} ${y})">
      <path class="${tailCls}" d="M78 124 C102 118 110 92 98 76 C94 70 88 74 90 80 C96 94 90 110 72 114Z" fill="#17151c"/>
      <path d="M22 96 C14 112 16 132 30 138 L70 138 C84 132 86 112 78 96Z" fill="#17151c"/>${chest}
      <ellipse cx="36" cy="136" rx="9" ry="6" fill="${paws}" stroke="#17151c" stroke-width="1.5"/><ellipse cx="64" cy="136" rx="9" ry="6" fill="${paws}" stroke="#17151c" stroke-width="1.5"/>
      ${catFace(v, eye)}</g>`;
  }
  const HERO = `<svg class="hero" viewBox="0 0 260 210" role="img" aria-label="Zwei niedliche Tuxedo-Katzen sitzen im Wäschekorb">
    <circle cx="130" cy="96" r="96" fill="#f3eff8"/><circle cx="222" cy="28" r="11" fill="#d4f04a"/><circle cx="34" cy="40" r="7" fill="#ff8fb1"/>
    <path d="M214 60 l4 -9 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4z" fill="#ffd84f"/><path d="M40 92 l3 -6 l3 6 l6 3 l-6 3 l-3 6 l-3 -6 l-6 -3z" fill="#5fd0f3"/>
    ${sittingCat(26, 4, 'a', '#b6e35a', 'tail')}${sittingCat(130, 16, 'b', '#f2c94c', 'tail t2')}
    <path d="M24 146 h212 l-16 60 h-180z" fill="#ff8fb1"/>
    <path d="M24 146 h212" stroke="#f26d98" stroke-width="10" stroke-linecap="round"/>
    <path d="M54 162 v34 M90 162 v38 M130 162 v38 M170 162 v38 M206 162 v34" stroke="#f26d98" stroke-width="6" stroke-linecap="round"/>
    <path d="M110 150 q30 -24 60 -2" stroke="#5fd0f3" stroke-width="9" fill="none" stroke-linecap="round"/></svg>`;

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
  function commit(next, msg) {
    state = next;
    render();
    if (msg) toast(msg);
    if (!artifact) { saveState = 'local'; setSave(); return; }
    saveState = 'pending'; setSave();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { await artifact.publish(H.buildDoc(state)); saveState = 'saved'; }
      catch (e) { saveState = /not_(granted|writer)/.test(String(e && (e.code || e.message || e))) ? 'readonly' : 'error'; }
      setSave();
    }, 700);
  }
  function setSave() {
    const el = $('#save'); if (!el) return;
    el.textContent = { idle: '', pending: 'speichert …', saved: 'gespeichert', local: 'nur auf diesem Gerät, wird nicht geteilt', readonly: 'nur Lesen: keine Bearbeitungsrechte', error: 'Speichern fehlgeschlagen, bitte nochmal' }[saveState];
  }
  function act(fn, msg) {
    try { commit(fn(), msg); } catch (e) { toast(e.message || 'Hat nicht geklappt'); }
  }

  const YAY = ['Miau, danke!', 'Super gemacht!', 'Die Tuxis schnurren.', 'Pfote drauf!', 'Stempel gesetzt!'];
  function tap(taskId) {
    try {
      const r = H.tapTask(state, taskId, me, H.markDate(ws(), today()), ws());
      if (r.action === 'none') return toast('Schon erledigt von ' + H.personName(state, r.by));
      commit(r.state, r.action === 'add' ? YAY[Math.floor(Math.random() * YAY.length)] : 'Stempel entfernt');
    } catch (e) { toast(e.message || 'Hat nicht geklappt'); }
  }

  let toastT;
  function toast(msg) {
    const t = $('#toast'); if (!t) return;
    t.innerHTML = (me ? avatar(me, 30) : catHead('#ffb02e', 30)) + '<span></span>';
    t.querySelector('span').textContent = msg;
    t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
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
    if (t.freq === 'daily') {
      const td = H.ymd(today());
      extra = '<div class="days" aria-hidden="true">' + DAYS.map((_, i) => {
        const d = H.ymd(H.addDays(w, i)); const e = st.entries.find(x => x.d === d);
        return `<i title="${DAYS[i]}" class="${d === td ? 'today' : ''}" style="${e ? 'background:' + color(e.by) : ''}"></i>`;
      }).join('') + '</div>';
    }
    // Jede Erledigung = ein Stempel auf der Kachel. Stempel antippen entfernt ihn.
    const entries = st.entries.length ? '<div class="entries">' + st.entries.map((e, i) => {
      const day = DAYS[(H.parseYmd(e.d).getDay() + 6) % 7];
      const nm = H.personName(state, e.by);
      return `<button class="stamp" style="--pc:${color(e.by)};--rot:${(i % 3 - 1) * 4}deg" data-undo='${esc(JSON.stringify(e))}' aria-label="Stempel von ${esc(nm)} am ${day}, antippen zum Entfernen" title="Antippen zum Entfernen">${avatar(e.by, 22)}<span>${esc(nm)} · ${day}</span><i aria-hidden="true">×</i></button>`;
    }).join('') + '</div>' : '';
    const rest = st.kind === 'interval' && !st.due && !st.complete;
    const frac = st.kind === 'count' && st.target > 1 ? `<span class="frac">${st.n}/${st.target}</span>` : st.kind === 'need' && st.n ? `<span class="frac">${st.n}×</span>` : '';
    return `<div class="task ${st.complete ? 'done' : ''} ${rest ? 'rest' : ''}" data-task="${esc(t.id)}">
      <button class="check ${st.complete ? 'full' : ''}" data-do="${esc(t.id)}" aria-label="${esc(t.name)} erledigt">${PAW}${frac}</button>
      <div><div class="tname"><span class="ico" aria-hidden="true">${esc(H.taskIcon(t))}</span>${esc(t.name)}</div><div class="meta">${esc(meta)}</div>${t.note ? `<div class="note">${esc(t.note)}</div>` : ''}${extra}${entries}</div>
      ${st.kind === 'need' ? `<button class="who" data-stamp="${esc(t.id)}" aria-label="Ich habe ${esc(t.name)} gemacht" title="Ich hab's gemacht">wer?</button></div>` : `<button class="who ${claim !== undefined ? 'set' : ''}" data-claim="${esc(t.id)}" style="${claim !== undefined ? 'background:' + color(claim) + ';border-color:' + color(claim) : ''}"
        aria-label="Zuständig: ${claim !== undefined ? esc(H.personName(state, claim)) : 'niemand'}. Antippen zum Wechseln" title="Wer kümmert sich?">${claim !== undefined ? esc(initial(claim)) : 'wer?'}</button></div>`}`;
  }

  function main() {
    const w = ws(), end = H.addDays(w, 6);
    const sc = H.scores(state, w);
    const m4 = H.scoresRange(state, H.addDays(w, -21), end);
    const cl = H.claimedLoad(state);
    const max = Math.max(1, ...Object.values(sc));
    const open = H.openCount(state, w);
    const meP = state.people.find(p => p.id === me);
    const areas = state.areas.map(a => {
      const tasks = state.tasks.filter(t => t.area === a.id && H.visible(state, t, w, ui.filter, me));
      if (!tasks.length) return '';
      const all = state.tasks.filter(t => t.area === a.id);
      const doneN = all.filter(t => H.taskStatus(state, t, w).complete).length;
      const owner = H.areaOwner(state, a.id);
      return `<section class="area" style="--c:var(${AREA_VAR[a.color] || '--lilac'})" data-area="${esc(a.id)}">
        <div class="ahead"><div class="ttl"><h2><span class="ico" aria-hidden="true">${esc(H.areaIcon(a))}</span>${esc(a.name)}</h2><div class="load">≈ ${Math.round(H.areaLoad(state, a.id))} Punkte pro Woche</div></div><span class="cnt">${doneN}/${all.length}</span>
          <button class="take ${owner === me ? 'on' : ''}" data-take="${esc(a.id)}">${owner === me ? 'Meins' : owner !== undefined ? esc(H.personName(state, owner)) : 'Übernehmen'}</button></div>
        ${tasks.map(t => taskRow(t, a, w)).join('')}</section>`;
    }).join('');
    const empty = ui.filter === 'mine' ? 'Du hast noch nichts übernommen. Tippe bei einer Aufgabe auf „wer?“ oder bei einem Bereich auf „Übernehmen“.'
      : 'Alles erledigt. Die Katzen sind stolz auf euch.';
    $('#app').innerHTML = `
    <header class="band"><div class="wrap">
      <div class="top"><div>
        <h1>Unser Haushalt<svg class="bow" viewBox="0 0 40 22" aria-hidden="true"><path d="M20 11 L2 1 Q0 11 2 21Z M20 11 L38 1 Q40 11 38 21Z" fill="#ff8fb1"/><circle cx="20" cy="11" r="4.5" fill="#fff"/></svg></h1>
        <p class="hello"><button class="me" id="profile" aria-label="Mein Profil bearbeiten">${avatar(me, 40)}<span>Hallo <b>${esc(meP ? meP.name : '')}</b></span><span class="edit">Profil</span></button></p>
        <div class="week">
          <span class="nav"><button class="pill round" id="prev" aria-label="Vorige Woche">‹</button>
          <span class="lbl">KW ${H.isoWeek(w)} · ${w.getDate()}.–${fmt(end)}</span>
          <button class="pill round" id="next" aria-label="Nächste Woche">›</button></span>
          ${ui.off ? '<button class="pill" id="now">Diese Woche</button>' : ''}
        </div></div>${HERO}</div>
      <div class="scores" aria-label="Punkte diese Woche">${state.people.map(p => `<div class="score">${avatar(p.id, 32)}<span class="nm">${esc(p.name)}</span>
        <span class="track"><span class="bar" style="display:block;width:${sc[p.id] / max * 100}%;background:${color(p.id)}"></span></span><span class="num">${sc[p.id]}</span></div>`).join('')}</div>
      <div class="fair">Punkte diese Woche, gewichtet nach Aufwand. Letzte 4 Wochen: ${state.people.map(p => `<b>${esc(p.name)}</b> ${m4[p.id]}`).join(' · ')}</div>
      <div class="fair">Übernommen pro Woche: ${state.people.map(p => `<b>${esc(p.name)}</b> ≈ ${Math.round(cl[p.id])}`).join(' · ')} · noch frei ≈ ${Math.round(cl.frei)} Punkte</div>
      <div class="openline">${open ? `Noch ${open} ${open === 1 ? 'Aufgabe' : 'Aufgaben'} offen diese Woche` : 'Alles geschafft diese Woche!'}</div>
    </div></header>
    <main class="wrap">
      <div class="tools" role="toolbar">
        ${[['all', 'Alle'], ['mine', 'Meine'], ['open', 'Offen']].map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`).join('')}
        <span class="grow"></span><span class="save" id="save" role="status"></span>
        <button class="chip" id="cfg">Punkte festlegen</button>
        <button class="chip" id="settings">Einstellungen</button>
      </div>
      <div class="areas">${areas || `<div class="empty">${catHead('#ffb02e', 80)}<p>${empty}</p></div>`}</div>
      <footer>Kachel antippen = Stempel setzen, nochmal antippen = wieder weg. Einzelnen Stempel antippen = entfernen. „wer?“ = Zuständigkeit wechseln.</footer>
    </main>
    ${ui.settings ? settings() : ''}${ui.profile ? profile() : ''}${ui.cfg ? configurator() : ''}
    <div id="toast" class="toast" role="status"></div>`;
    setSave();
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

  function settings() {
    const freqOpts = Object.entries(H.FREQ).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('');
    const areaOpts = state.areas.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    return `<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh">
      <div class="row"><h2 id="sh" style="flex:1">Einstellungen</h2><button class="btn ghost" id="close">Fertig</button></div>
      <h3>Personen (${state.people.length})</h3>
      <p class="mini">Wie viele wohnen mit? Bis zu ${H.MAX_PEOPLE} Personen.</p>
      ${state.people.map(p => `<div class="row">${avatar(p.id, 36)}
        <input id="name-${esc(p.id)}" data-rename="${esc(p.id)}" value="${esc(p.name)}" aria-label="Name von ${esc(p.name)}" maxlength="20">
        <span class="mini">${p.uid ? 'angemeldet' : 'noch nicht angemeldet'}</span>
        <button class="btn x" data-rmperson="${esc(p.id)}" aria-label="${esc(p.name)} entfernen" ${state.people.length <= 1 ? 'disabled' : ''}>×</button></div>`).join('')}
      <div class="row"><input id="newperson" placeholder="Name der neuen Person" maxlength="20"><button class="btn" id="addperson" ${state.people.length >= H.MAX_PEOPLE ? 'disabled' : ''}>Person hinzufügen</button></div>
      <h3>Neue Aufgabe</h3>
      <div class="row"><input id="newicon" class="icon-in" placeholder="🪞" maxlength="8" aria-label="Symbol (Emoji)"><input id="newtask" placeholder="z. B. Spiegel putzen" maxlength="80"></div>
      <div class="row"><select id="newarea" aria-label="Bereich">${areaOpts}</select><select id="newfreq" aria-label="Rhythmus">${freqOpts}</select><select id="newpts" class="pts" aria-label="Aufwand in Punkten">${ptsOpts(2)}</select><button class="btn" id="addtask">Hinzufügen</button></div>
      <h3>Aufgaben</h3>
      <p class="mini">Die Punkte stellt ihr gemeinsam im Punkte-Konfigurator ein.</p><div class="tlist">
      ${state.areas.map(a => `<p class="mini" style="margin:14px 0 2px;font-weight:800">${esc(a.name)}</p>` + state.tasks.filter(t => t.area === a.id).map(t =>
        `<div class="row"><span>${esc(H.taskIcon(t))} ${esc(t.name)} <span class="mini">· ${H.FREQ[t.freq].label}</span></span><span class="mini">${H.taskPts(t)} Pkt</span><button class="btn x" data-rmtask="${esc(t.id)}" aria-label="${esc(t.name)} löschen">×</button></div>`).join('')).join('')}
      </div>
      <h3>Konto</h3>
      <div class="row"><span class="mini" style="flex:1">${mode === 'account' ? 'Angemeldet über dein Claude-Konto.' : 'Ohne Konto, nur auf diesem Gerät gemerkt.'}</span><button class="btn ghost" id="logout">Abmelden</button></div>
    </div></div>`;
  }

  function render() {
    if (!me || !state.people.some(p => p.id === me)) { me = null; gate(); return; }
    const y = scrollY, sy = document.querySelector('.sheet') ? document.querySelector('.sheet').scrollTop : 0; main(); scrollTo(0, y); const sh = document.querySelector('.sheet'); if (sh) sh.scrollTop = sy;
  }

  // ---------- Ereignisse ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) {
      if (e.target.id === 'overlay') { ui.settings = ui.profile = ui.cfg = false; render(); return; }
      const tile = e.target.closest('.task[data-task]');
      if (tile) tap(tile.dataset.task); // ganze Kachel ist antippbar
      return;
    }
    const d = b.dataset;
    if (d.login) return doLogin(d.login);
    if (d.do) return tap(d.do);
    if (d.undo) return act(() => H.removeDone(state, JSON.parse(d.undo)), 'Rückgängig gemacht');
    if (d.stamp) { // „wer?“ bei nach-Bedarf-Aufgaben: kurz meinen Namen zeigen, dann Stempel setzen, Knopf wieder leer
      if (b.disabled) return;
      b.disabled = true; b.classList.add('set'); b.style.background = color(me); b.style.borderColor = color(me);
      b.innerHTML = avatar(me, 30);
      setTimeout(() => tap(d.stamp), 900);
      return;
    }
    if (d.claim) return act(() => H.cycleClaim(state, d.claim, me));
    if (d.take) return act(() => H.claimArea(state, d.take, me));
    if (d.filter) { ui.filter = d.filter; return render(); }
    if (d.rmperson) return act(() => H.removePerson(state, d.rmperson), 'Person entfernt');
    if (d.dis) return act(() => H.setEffort(state, d.dis, { dislike: Number(d.v) }));
    if (d.emoji) return act(() => H.setAvatar(state, me, { emoji: d.emoji }), 'Neues Profilbild!');
    if (d.rmtask) return act(() => H.removeTask(state, d.rmtask), 'Aufgabe gelöscht');
    switch (b.id) {
      case 'prev': ui.off--; return render();
      case 'next': ui.off++; return render();
      case 'now': ui.off = 0; return render();
      case 'settings': ui.settings = true; return render();
      case 'close': ui.settings = false; return render();
      case 'logout': return doLogout();
      case 'cfg': ui.cfg = true; return render();
      case 'cfgclose': ui.cfg = false; return render();
      case 'cfgreset': return act(() => H.resetEffort(state), 'Vorschlag wiederhergestellt');
      case 'profile': ui.profile = true; return render();
      case 'pclose': ui.profile = false; return render();
      case 'pcat': return act(() => H.setAvatar(state, me, null), 'Wieder Katze');
      case 'pupload': return $('#pfile').click();
      case 'pemoji-set': return act(() => H.setAvatar(state, me, { emoji: $('#pemoji').value }), 'Emoji gespeichert');
      case 'addperson': return act(() => H.addPerson(state, $('#newperson').value), 'Willkommen im Haushalt!');
      case 'addtask': return act(() => H.addTask(state, $('#newarea').value, $('#newtask').value, $('#newfreq').value, $('#newpts').value, $('#newicon').value), 'Aufgabe hinzugefügt');
    }
  });
  document.addEventListener('change', e => {
    const id = e.target.dataset && e.target.dataset.rename;
    if (id) act(() => H.renamePerson(state, id, e.target.value));
    const mn = e.target.dataset && e.target.dataset.min;
    if (mn) act(() => H.setEffort(state, mn, { min: Number(e.target.value) }));
    const pt = e.target.dataset && e.target.dataset.pts;
    if (pt) act(() => H.setPts(state, pt, e.target.value), 'Punkte angepasst');
    if (e.target.id === 'pfile' && e.target.files[0])
      shrink(e.target.files[0]).then(img => act(() => H.setAvatar(state, me, { img }), 'Schickes Foto!')).catch(err => toast(err.message));
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (ui.settings || ui.profile || ui.cfg)) { ui.settings = ui.profile = ui.cfg = false; render(); }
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
    if (saved && typeof saved.off === 'number') ui = { ...ui, ...saved, settings: !!saved.settings, profile: !!saved.profile, cfg: !!saved.cfg };
    if (hot) hot.snapshot(() => ui);
    try { const l = localStorage.getItem('hh-me'); if (l) me = l; } catch (e) {}
    render();
    const use = window.claude && window.claude.use;
    if (!use) { saveState = 'local'; setSave(); return; }
    window.claude.use('artifact').then(a => { artifact = a; if (!a) { saveState = 'local'; setSave(); } }).catch(() => {});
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
