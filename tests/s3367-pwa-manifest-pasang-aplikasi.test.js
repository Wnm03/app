// S3367: manifest lebih lengkap (ikon maskable, shortcut PNG, display_override, launch_handler) + kartu/notice "Pasang Aplikasi".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const m = JSON.parse(read('manifest.json'));

test('S3367: identitas instal tidak berubah (id = start_url); TIDAK ada ikon maskable (S3288: ikon beranda transparan permintaan pengguna)', () => {
  assert.equal(m.id, m.start_url);
  assert.ok(!m.icons.some((i) => i.purpose === 'maskable'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'icon-maskable-512.png')));
});

test('S3367: shortcut memakai PNG, display_override dan launch_handler terisi', () => {
  for (const s of m.shortcuts) assert.ok(s.icons.every((i) => i.type === 'image/png' && fs.existsSync(path.join(ROOT, i.src))));
  assert.deepEqual(m.display_override, ['standalone', 'minimal-ui']);
  assert.equal(m.launch_handler.client_mode, 'navigate-existing');
});

test('S3367: kartu Pasang Aplikasi ada di Pengaturan dan terhubung ke PwaInstall.pasang', () => {
  const html = read('index.html');
  assert.match(html, /id="cardStgPasangApp"/);
  assert.match(html, /id="pwaInstallStatus"/);
  assert.match(html, /id="pwaInstallBtn"[^>]*data-action="PwaInstall\.pasang"/);
});

// --- perilaku runtime di sandbox ---
function boot({ standalone = false, ios = false, dismissedAt = 0 } = {}) {
  const store = new Map(); if (dismissedAt) store.set('kw_pwa_install_dismissed', String(dismissedAt));
  const els = {};
  const mk = (id) => (els[id] = { id, textContent: '', _cls: new Set(), classList: { toggle(c, f) { if (f) els[id]._cls.add(c); else els[id]._cls.delete(c); }, contains: (c) => els[id]._cls.has(c) } });
  ['pwaInstallStatus', 'pwaInstallBtn'].forEach(mk);
  const listeners = {}; const body = { appended: [], appendChild(n) { this.appended.push(n); } };
  const doc = { readyState: 'complete', body, getElementById: (id) => els[id] || (id === 'mainApp' ? { } : null),
    createElement: () => { const n = { _l: {}, remove() { body.appended = body.appended.filter((x) => x !== n); }, setAttribute() {}, querySelector: () => ({ addEventListener(t, f) { n._l[Math.random()] = f; } }) }; return n; },
    addEventListener() {} };
  const win = { matchMedia: () => ({ matches: standalone }), addEventListener: (t, f) => { listeners[t] = f; }, PWAUX: undefined };
  const sandbox = { window: win, document: doc, navigator: { standalone: false, userAgent: ios ? 'iPhone' : 'Android', platform: 'x', maxTouchPoints: 0 },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    getComputedStyle: () => ({ display: 'block' }), setTimeout: (f) => { f(); return 0; }, console, Date, Promise, Number, String, Math, MutationObserver: undefined, WeakMap, Set, Map };
  sandbox.globalThis = sandbox; win.document = doc; win.navigator = sandbox.navigator; win.localStorage = sandbox.localStorage;
  const all = read('modules/shared/pwa-ux-performance.js');
  const src = all.slice(all.indexOf('/* S3367 \u2014 Pasang Aplikasi'));
  return { win, listeners, store, els, body, run: () => vm.runInNewContext(src, sandbox) };
}

test('S3367: beforeinstallprompt -> status siap, tombol tampil, notice muncul; Nanti menunda 30 hari', async () => {
  const b = boot(); b.run();
  assert.equal(b.win.PwaInstall.status(), 'manual');
  let prevented = false;
  b.listeners.beforeinstallprompt({ preventDefault() { prevented = true; }, prompt() {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  assert.ok(prevented);
  assert.equal(b.win.PwaInstall.status(), 'siap');
  assert.equal(b.els.pwaInstallBtn.classList.contains('u-dnone'), false);
  assert.equal(b.body.appended.length, 1, 'notice muncul');
  const ok = await b.win.PwaInstall.pasang();
  assert.equal(ok, false);
  assert.ok(b.store.has('kw_pwa_install_dismissed'), 'ditolak -> ditunda');
  assert.equal(b.win.PwaInstall.status(), 'manual');
});

test('S3367: sudah ditunda < 30 hari -> notice tidak muncul, kartu tetap bisa pasang', () => {
  const b = boot({ dismissedAt: Date.now() - 24 * 3600 * 1000 }); b.run();
  b.listeners.beforeinstallprompt({ preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.equal(b.body.appended.length, 0);
  assert.equal(b.win.PwaInstall.status(), 'siap');
});

test('S3367: standalone -> status terpasang, tombol tersembunyi; iOS -> panduan Tambah ke Layar Utama', () => {
  const a = boot({ standalone: true }); a.run();
  assert.equal(a.win.PwaInstall.status(), 'terpasang');
  assert.match(a.els.pwaInstallStatus.textContent, /Sudah terpasang/);
  const i = boot({ ios: true }); i.run();
  assert.equal(i.win.PwaInstall.status(), 'ios');
  assert.match(i.els.pwaInstallStatus.textContent, /Tambah ke Layar Utama/);
  assert.equal(i.els.pwaInstallBtn.classList.contains('u-dnone'), true);
});

test('S3367: appinstalled membersihkan notice dan status ditunda', () => {
  const b = boot(); b.run();
  b.listeners.beforeinstallprompt({ preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  b.store.set('kw_pwa_install_dismissed', '1');
  b.listeners.appinstalled();
  assert.equal(b.store.has('kw_pwa_install_dismissed'), false);
  assert.equal(b.win.PwaInstall.status(), 'manual');
});
