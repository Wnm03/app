// S3368 — e2e Chromium: offline lengkap dengan service worker SUNGGUHAN.
// Jalankan: ROOT=/path/app node e2e/s3368-offline-lengkap.js   (exit 1 bila ada asersi gagal)
// CDN dipalsukan: cdn.jsdelivr.net & cdnjs.cloudflare.com dipetakan ke server HTTPS lokal (sertifikat swa-tanda-tangan,
// --host-resolver-rules). Isi pustaka palsu, jadi yang diuji adalah JALUR cache (SW), bukan pustakanya.
// Butuh: openssl, playwright (Chromium).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), https = require('https'), os = require('os');
const { execFileSync } = require('child_process');
let chromium; for (const m of ['playwright', 'playwright-core', '/opt/npm-tools/node_modules/playwright']) { try { ({ chromium } = require(m)); break; } catch (e) { void e; } }
if (!chromium) throw new Error('Playwright tidak ditemukan');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const fails = []; const ok = (n, c, d) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' => ' + JSON.stringify(d).slice(0, 300) : '')); if (!c) fails.push(n); };

let swCacheOverride = null; const appHits = [];
const app = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); appHits.push(q.url);
  const f = path.join(ROOT, u === '/' ? '/index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('x'); }
  let body = fs.readFileSync(f);
  if (swCacheOverride && u === '/sw.js') body = Buffer.from(body.toString('utf8').replace(/CACHE_NAME = 'kw-cache-v\d+'/, "CACHE_NAME = 'kw-cache-v" + swCacheOverride + "'"));
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(body);
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-e2e-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(tmp, 'k.pem'), '-out', path.join(tmp, 'c.pem'), '-days', '1', '-subj', '/CN=cdn.test'], { stdio: 'ignore' });
const cdnHits = [];
const cdn = https.createServer({ key: fs.readFileSync(path.join(tmp, 'k.pem')), cert: fs.readFileSync(path.join(tmp, 'c.pem')) }, (q, r) => {
  cdnHits.push(q.headers.host + q.url);
  const body = /worker\.min\.js/.test(q.url) ? "self.postMessage('worker-ok');" : "window.__fakeLib=(window.__fakeLib||[]).concat('" + q.url.split('/').pop() + "');";
  r.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); r.end(body);
});
const JSPDF = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
const H2C = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const TWORKER = 'https://cdn.jsdelivr.net/npm/tesseract.js@v5.1.1/dist/worker.min.js';

(async () => {
  await new Promise((r) => app.listen(0, '127.0.0.1', r)); await new Promise((r) => cdn.listen(0, '127.0.0.1', r));
  const base = 'http://localhost:' + app.address().port, cport = cdn.address().port;
  const br = await chromium.launch({ headless: true, args: ['--host-resolver-rules=MAP cdn.jsdelivr.net 127.0.0.1:' + cport + ', MAP cdnjs.cloudflare.com 127.0.0.1:' + cport, '--ignore-certificate-errors'] });
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow', ignoreHTTPSErrors: true });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 200)));
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'); const V = sw.match(/kw-cache-v(\d+)/)[1]; const CN = 'kw-cache-v' + V;
  try {
    await p.goto(base + '/index.html'); await p.waitForFunction(() => typeof D === 'object' && typeof showPage === 'function');
    await p.evaluate(() => { localStorage.setItem('kw_v4', JSON.stringify(D)); localStorage.setItem('kw_setup', '1'); });
    await p.goto(base + '/index.html'); await p.waitForTimeout(2500); await p.reload(); await p.waitForTimeout(1500);
    ok('SW mengontrol halaman', await p.evaluate(() => !!navigator.serviceWorker.controller));
    ok('Navigation Preload aktif', await p.evaluate(async () => (await (await navigator.serviceWorker.ready).navigationPreload.getState()).enabled === true));

    // 1) warm saat idle: semua grup lazy masuk cache build aktif + pustaka PDF masuk cache runtime
    const urls = await p.evaluate(() => window.offlineWarmUrls());
    ok('daftar warm memuat >40 URL', urls.length > 40, urls.length);
    let missing = urls; const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      missing = await p.evaluate(async ({ list, cn }) => { const c = await caches.open(cn); const out = []; for (const u of list) if (!(await c.match(u))) out.push(u); return out; }, { list: urls, cn: CN });
      if (!missing.length) break; await p.waitForTimeout(1000);
    }
    ok('semua URL lazy ter-warm di ' + CN + ' (' + urls.length + ')', missing.length === 0, missing.slice(0, 4));
    const rt = await p.evaluate(async () => (await (await caches.open('kw-runtime-v1')).keys()).map((r) => r.url));
    ok('jsPDF + html2canvas ter-warm di kw-runtime-v1', rt.includes(JSPDF) && rt.includes(H2C), rt);
    ok('offline.html ada di precache', await p.evaluate(async (cn) => !!(await (await caches.open(cn)).match('./offline.html')), CN));

    // 2) pustaka lain: tersimpan otomatis saat pertama dipakai online (ZXing = tanpa SRI)
    await p.evaluate(() => ensureZXing());
    ok('ZXing dimuat online lewat loader asli', await p.evaluate(() => (window.__fakeLib || []).includes('index.min.js')));
    await p.waitForTimeout(500);
    ok('ZXing masuk cache runtime setelah dipakai', (await p.evaluate(async () => (await (await caches.open('kw-runtime-v1')).keys()).map((r) => r.url))).includes(ZXING));
    // worker Blob (pola Tesseract): importScripts ke CDN lewat SW?
    const workerRun = () => p.evaluate(async (u) => new Promise((res) => {
      const url = URL.createObjectURL(new Blob(['importScripts("' + u + '");'], { type: 'text/javascript' }));
      const w = new Worker(url); const t = setTimeout(() => res('timeout'), 6000);
      w.onmessage = (e) => { clearTimeout(t); res(e.data); }; w.onerror = () => { clearTimeout(t); res('error'); };
    }), TWORKER);
    ok('worker Blob online memuat skrip CDN', (await workerRun()) === 'worker-ok');
    await p.waitForTimeout(500);
    ok('skrip worker CDN masuk cache runtime', (await p.evaluate(async () => (await (await caches.open('kw-runtime-v1')).keys()).map((r) => r.url))).some((u) => /tesseract\.js@v5\.1\.1\/dist\/worker\.min\.js$/.test(u)));

    // 3) OFFLINE
    await ctx.setOffline(true); const cdnBefore = cdnHits.length; appHits.length = 0;
    await p.reload(); await p.waitForTimeout(2500);
    ok('offline: reload membuka aplikasi dari cache', await p.evaluate(() => typeof D === 'object' && getComputedStyle(document.getElementById('mainApp')).display !== 'none'));
    const feats = ['ensureDataHealthScripts', 'ensureVehicleCatalogFeatureScripts', 'ensureHondaPdfImportScripts', 'ensureLaporanExportScripts', 'ensureShopPdfImportScripts', 'ensureRenov', 'ensureSewaKios', 'ensureBusinessIntelligence', 'ensureShopFeatureScripts'];
    for (const fn of feats) {
      const r = await p.evaluate(async (name) => { try { await window[name](); return 'ok'; } catch (e) { return 'gagal: ' + e.message.slice(0, 120); } }, fn);
      ok('offline: ' + fn + '() termuat', r === 'ok', r);
    }
    // (fetch() dari halaman diblokir connect-src CSP untuk cdnjs; app memuatnya lewat <script>, jadi uji lewat <script> pula)
    const loadTag = (u) => p.evaluate((url) => new Promise((res) => { const s = document.createElement('script'); s.src = url; s.onload = () => res('load'); s.onerror = () => res('error'); document.head.appendChild(s); }), u);
    ok('offline: jsPDF terlayani dari cache runtime', (await loadTag(JSPDF)) === 'load' && await p.evaluate(() => (window.__fakeLib || []).includes('jspdf.umd.min.js')));
    ok('offline: html2canvas terlayani dari cache runtime', (await loadTag(H2C)) === 'load' && await p.evaluate(() => (window.__fakeLib || []).includes('html2canvas.min.js')));
    await p.evaluate((u) => { delete window._loadedScripts[u]; window.__fakeLib = []; }, ZXING);
    ok('offline: ensureZXing() jalan dari cache', await p.evaluate(async () => { try { await ensureZXing(); return (window.__fakeLib || []).includes('index.min.js'); } catch (e) { return 'gagal ' + e.message; } }));
    ok('offline: worker Blob memuat skrip CDN lewat SW', (await workerRun()) === 'worker-ok');
    ok('offline: tidak ada permintaan ke CDN palsu', cdnHits.length === cdnBefore, cdnHits.slice(cdnBefore));
    ok('offline: URL tak dikenal (versi lain) gagal jujur, bukan respons palsu', (await loadTag('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.4.0/jspdf.umd.min.js')) === 'error');

    // 4) shell dibuang dari cache (mis. dievict browser), offline.html tetap -> halaman cadangan Indonesia
    await p.evaluate(async (cn) => { const c = await caches.open(cn); for (const k of await c.keys()) if (!/offline\.html$/.test(k.url)) await c.delete(k); for (const n of await caches.keys()) if (n !== cn && n.startsWith('kw-cache-')) await caches.delete(n); }, CN);
    await p.goto(base + '/app_production.html').catch(() => {});
    await p.waitForTimeout(800);
    const offlineText = await p.evaluate(() => document.body && document.body.innerText);
    ok('offline tanpa shell: tampil offline.html (Sedang offline + Coba lagi)', /Sedang offline/.test(offlineText || '') && /Coba lagi/.test(offlineText || ''), (offlineText || '').slice(0, 80));
    await ctx.setOffline(false);

    // 5) rilis baru: cache build lama dibuang, cache runtime TETAP
    await p.goto(base + '/index.html'); await p.waitForTimeout(2000);
    swCacheOverride = '99999';
    await p.evaluate(async () => { const reg = await navigator.serviceWorker.ready; await reg.update(); });
    let names = []; const t1 = Date.now();
    while (Date.now() - t1 < 15000) { names = await p.evaluate(() => caches.keys()); if (names.includes('kw-cache-v99999') && !names.includes(CN)) break; await p.waitForTimeout(500); }
    ok('rilis baru: cache build lama dibuang', names.includes('kw-cache-v99999') && !names.includes(CN), names);
    const rt2 = await p.evaluate(async () => (await (await caches.open('kw-runtime-v1')).keys()).map((r) => r.url));
    ok('rilis baru: kw-runtime-v1 tetap berisi pustaka (tidak diunduh ulang)', rt2.includes(JSPDF) && rt2.includes(H2C) && rt2.includes(ZXING), rt2.length);
    ok('0 pageerror', errs.length === 0, errs.slice(0, 5));
  } catch (e) { fails.push('harness: ' + e.message); console.error(e); }
  await br.close(); app.close(); cdn.close(); fs.rmSync(tmp, { recursive: true, force: true });
  if (fails.length) { console.error('GAGAL:', fails); process.exit(1); } console.log('OK semua asersi e2e S3368');
})().catch((e) => { console.error('ERR', e.message); process.exit(2); });
