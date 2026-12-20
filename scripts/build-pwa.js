// Baut die eigenständige, installierbare Web-App nach dist/ (Manifest, Icons, Service Worker) und packt sie als ZIP.
// Nutzung: npm run build:pwa
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const H = require('../logic.js');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const VERSION = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').match(/const VERSION = '([\d.]+)'/)[1];

(async () => {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'icons'), { recursive: true });
  for (const f of ['app.js', 'app.css', 'logic.js']) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
  fs.writeFileSync(path.join(DIST, 'index.html'), H.buildDoc(H.defaultState(), { pwa: true }));

  fs.writeFileSync(path.join(DIST, 'manifest.webmanifest'), JSON.stringify({
    name: 'Unser Haushalt', short_name: 'Haushalt', lang: 'de', start_url: './', scope: './', display: 'standalone',
    background_color: '#f6efdf', theme_color: '#f6efdf', description: 'Gemeinsamer Putzplan mit Stempeln, Punkten und Tuxedo-Katzen',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }, null, 2));

  // Offline: App-Dateien vorab speichern, beim Laden zuerst aus dem Cache, im Hintergrund aktualisieren
  fs.writeFileSync(path.join(DIST, 'sw.js'), `const CACHE = 'haushalt-${VERSION}';
const FILES = ['./', 'index.html', 'app.js', 'app.css', 'logic.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok && new URL(e.request.url).origin === location.origin) caches.open(CACHE).then(c => c.put(e.request, r.clone())); return r; }).catch(() => hit);
    return hit || net;
  }));
});
`);

  // App-Icon: Mochi auf Papier, gerendert aus der App selbst
  const b = await chromium.launch();
  const page = await b.newPage();
  await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await page.goto('file://' + path.join(DIST, 'index.html'));
  await page.locator('.pcard').first().click();
  const svg = await page.evaluate(() => document.querySelector('.score .ava').outerHTML);
  for (const [name, size, pad] of [['icon-180', 180, 0.08], ['icon-192', 192, 0.08], ['icon-512', 512, 0.08], ['icon-maskable-512', 512, 0.2]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0;background:#f6efdf;display:grid;place-items:center;height:${size}px">
      <div style="width:${Math.round(size * (1 - 2 * pad))}px;height:${Math.round(size * (1 - 2 * pad))}px">${svg.replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"')}</div></body>`);
    await page.screenshot({ path: path.join(DIST, 'icons', name + '.png') });
  }
  await b.close();

  const zip = path.join(ROOT, 'Unser-Haushalt-App.zip');
  fs.rmSync(zip, { force: true });
  execSync(`cd "${DIST}" && zip -qr "${zip}" .`);
  console.log('PWA', VERSION, '→ dist/ und', path.basename(zip));
})();
