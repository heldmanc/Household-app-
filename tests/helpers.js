// Gemeinsame Helfer für Browser-Tests: echte Seite, nachgebildete Claude-Plattform.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Schreibt ein Dokument (wie es die App veröffentlicht) als Testseite neben app.js/logic.js.
function writePage(html, name = 'tmp-page.html') {
  const p = path.join(ROOT, name);
  fs.writeFileSync(p, html);
  return 'file://' + p;
}

// Simuliert die Plattform: artifact.publish und user.id. uid = null → ohne Konto.
function platformScript({ uid = 'uid-test', withPlatform = true } = {}) {
  if (!withPlatform) return '';
  return `window.__published = [];
  window.claude = { use: name => Promise.resolve(
    name === 'artifact' ? { publish: async html => { window.__published.push(html); } } :
    name === 'user' ? (${JSON.stringify(uid)} ? { id: async () => ${JSON.stringify(uid)} } : null) : null) };`;
}

async function open(browser, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.addInitScript(platformScript(opts));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.goto(url);
  return { page, ctx, errors };
}

// Wartet, bis die entprellte Speicherung gelaufen ist, und gibt das letzte Dokument zurück.
async function lastPublished(page) {
  await page.waitForFunction(() => window.__published && window.__published.length > 0, null, { timeout: 5000 });
  await page.waitForTimeout(800);
  return page.evaluate(() => window.__published[window.__published.length - 1]);
}

const stateOf = html => JSON.parse(html.match(/<script id="state" type="application\/json">([\s\S]*?)<\/script>/)[1]);

// Einstempeln wie ein Nutzer: „wer?“ antippen und warten, bis der Stempel erscheint.
async function stamp(page, taskId) {
  const sel = `[data-task="${taskId}"] .stamp`;
  const before = await page.locator(sel).count();
  await page.locator(`[data-stamp="${taskId}"]`).click();
  await page.waitForFunction(([s, n]) => document.querySelectorAll(s).length > n, [sel, before]);
}

module.exports = { stamp, chromium, writePage, open, lastPublished, stateOf, ROOT };
