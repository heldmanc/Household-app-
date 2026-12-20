// Installierbare Web-App (PWA): iPhone-Safari (WebKit) und Android (Chromium), Manifest, Icons, offline.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { chromium, webkit, devices } = require('playwright');

const DIST = path.join(__dirname, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let server, base;

test.before(async () => {
  execSync('node scripts/build-pwa.js', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  server = http.createServer((req, res) => {
    const p = path.join(DIST, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!p.startsWith(DIST) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port + '/';
});
test.after(() => server.close());

async function openApp(browserType, device) {
  const b = await browserType.launch();
  const ctx = await b.newContext({ ...device });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  return { b, ctx, page, errors };
}

test('Manifest und Icons sind vollständig (Installierbarkeit)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  for (const ic of m.icons) {
    const buf = fs.readFileSync(path.join(DIST, ic.src));
    assert.equal(buf.toString('ascii', 1, 4), 'PNG', ic.src);
    const [w, h] = [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    assert.equal(w + 'x' + h, ic.sizes, ic.src + ' Größe');
  }
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  for (const tag of ['rel="manifest"', 'apple-touch-icon', 'apple-mobile-web-app-capable', 'viewport-fit=cover', "serviceWorker"])
    assert.ok(html.includes(tag), tag + ' fehlt');
  const ai = fs.readFileSync(path.join(DIST, 'icons/icon-180.png'));
  assert.equal(ai.readUInt32BE(16), 180, 'Apple-Icon 180×180');
});

test('iPhone (Safari/WebKit): startet, stempeln, Daten bleiben nach Neustart, kein Seitwärtsscrollen', async () => {
  const { b, page, errors } = await openApp(webkit, devices['iPhone 14']);
  try {
    await page.getByRole('button', { name: /Person A/ }).click();
    await page.locator('[data-stamp="litter"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-task="litter"] .stamp').length === 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await page.reload(); await page.waitForSelector('.band');
    assert.equal(await page.locator('[data-task="litter"] .stamp').count(), 1, 'nach Neustart noch da');
    assert.equal(await page.locator('.score .num').first().textContent(), '2');
    const small = await page.$$eval('.check, .who, .chip, .take, #menu', els => els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 40 || r.width < 40); }).length);
    assert.equal(small, 0, 'Tippflächen ≥ 40 px');
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
});

test('Android (Chrome): Service Worker aktiv, App läuft offline weiter', async () => {
  const { b, ctx, page, errors } = await openApp(chromium, devices['Pixel 7']);
  try {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // Seite jetzt vom Service Worker kontrolliert
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await ctx.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: /Person A/ }).click();
    assert.ok(await page.locator('section.area').count() >= 8, 'offline voll nutzbar');
    assert.deepEqual(errors, []);
  } finally { await b.close(); }
});
