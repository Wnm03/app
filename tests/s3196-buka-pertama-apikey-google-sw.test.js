'use strict';
// S3196 — audit "buka pertama": (1) API key AI tidak hilang tiap app ditutup walau PIN tidak aktif,
// (2) token Google bertahan antar buka-tutup app & tidak ada permintaan Google otomatis tanpa gestur,
// (3) sync Sheets latar belakang tanpa toast "⏳" berantai, (4) service worker menampilkan shell cache
// bila jaringan lambat, (5) preconnect Google dibuang dari HTML.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
function mem() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; }
const tick = (ms = 700) => new Promise(r => setTimeout(r, ms));

function pinCtx(ls, D) {
  return loadSource(['modules/shared/keamanan-pin.js'], {
    localStorage: ls, sessionStorage: mem(), D, setTimeout, clearTimeout,
    safeSetItem: (k, v) => { ls.setItem(k, v); return true; },
    toast() {}, askConfirm: async () => true, renderKeamananSettings() {},
  });
}

test('S3196: tanpa PIN, key AI disimpan lokal & dimuat lagi saat boot berikutnya', async () => {
  const ls = mem();
  const D = { profile: { apiKey: 'AIza-kunci-uji' } };
  const ctx = pinCtx(ls, D);
  ctx.persistApiKeyEncrypted();
  await tick();
  assert.equal(ls.getItem('kw_apikey_nopin'), 'AIza-kunci-uji');
  assert.equal(ls.getItem('kw_apikey_enc'), null, 'tanpa PIN tidak ada salinan terenkripsi');
  // "buka app lagi": D baru tanpa apiKey (karena _buildSaveJson membuangnya)
  const D2 = { profile: {} };
  const ctx2 = pinCtx(ls, D2);
  assert.equal(ctx2.loadApiKeyNoPin(), true);
  assert.equal(D2.profile.apiKey, 'AIza-kunci-uji');
});

test('S3196: key dikosongkan di Pengaturan -> salinan tanpa-PIN ikut dihapus', async () => {
  const ls = mem(); ls.setItem('kw_apikey_nopin', 'lama');
  const D = { profile: { apiKey: '' } };
  pinCtx(ls, D).persistApiKeyEncrypted();
  await tick();
  assert.equal(ls.getItem('kw_apikey_nopin'), null);
});

test('S3196: PIN aktif -> salinan tanpa-PIN tidak dimuat & tidak ditulis; PIN terkunci tidak menyentuh apa pun', async () => {
  const ls = mem(); ls.setItem('kw_pin', 'hash'); ls.setItem('kw_apikey_nopin', 'sisa');
  const D = { profile: {} };
  const ctx = pinCtx(ls, D);
  assert.equal(ctx.loadApiKeyNoPin(), false);
  assert.equal(D.profile.apiKey, undefined);
  D.profile.apiKey = 'baru';
  ctx.persistApiKeyEncrypted(); // _sessionRawPin kosong (terkunci)
  await tick();
  assert.equal(ls.getItem('kw_apikey_nopin'), 'sisa', 'terkunci: jangan ubah penyimpanan');
  assert.equal(ls.getItem('kw_apikey_enc'), null);
});

test('S3196: PIN aktif & terbuka -> key terenkripsi, salinan tanpa-PIN dibuang', async () => {
  const ls = mem(); ls.setItem('kw_pin', 'hash'); ls.setItem('kw_apikey_nopin', 'sisa');
  const D = { profile: { apiKey: 'rahasia' } };
  const ctx = pinCtx(ls, D);
  vm.runInContext("_sessionRawPin='1234'", ctx);
  ctx.persistApiKeyEncrypted();
  await tick(900);
  assert.equal(ls.getItem('kw_apikey_nopin'), null);
  const enc = JSON.parse(ls.getItem('kw_apikey_enc'));
  assert.equal(await ctx.decryptApiKeyWithPin('1234', enc), 'rahasia');
});

test('S3196: menonaktifkan PIN tidak lagi membuang key AI (pindah ke salinan tanpa-PIN)', async () => {
  const ls = mem(); ls.setItem('kw_pin', 'hash'); ls.setItem('kw_apikey_enc', '{}');
  const D = { profile: { apiKey: 'rahasia' } };
  const ctx = pinCtx(ls, D);
  await ctx.disablePinFlow();
  assert.equal(ls.getItem('kw_pin'), null);
  assert.equal(ls.getItem('kw_apikey_enc'), null);
  assert.equal(ls.getItem('kw_apikey_nopin'), 'rahasia');
  assert.equal(D.profile.apiKey, 'rahasia');
});

test('S3196: boot memanggil loadApiKeyNoPin hanya di jalur tanpa PIN', () => {
  const src = read('modules/shared/app-init-runtime.js');
  const iPin = src.indexOf("if(pin){showPinScreen();return;}");
  const iLoad = src.indexOf('loadApiKeyNoPin()');
  assert.ok(iPin > 0 && iLoad > iPin, 'dipanggil setelah cabang PIN (PIN aktif return lebih dulu)');
});

test('S3196: restore backup/Sheets mempertahankan key AI yang sedang aktif', () => {
  const src = read('modules/shared/backup-restore.js');
  assert.match(src, /_kwApiKeyKeep=\(D&&D\.profile&&D\.profile\.apiKey\)\|\|''/);
  assert.match(src, /D=\{\.\.\.D,\.\.\.imp\};if\(_kwApiKeyKeep&&D\.profile&&!D\.profile\.apiKey\)/);
});

// ---------- Google ----------
function gSetup(opts = {}) {
  const requests = [];
  const ls = opts.ls || mem();
  const listeners = {};
  const ctx = {
    console, setTimeout, clearTimeout, Promise, Date, Math, Blob,
    sessionStorage: opts.session || mem(), ...(opts.noLocal ? {} : { localStorage: ls }),
    D: { accounts: [], transactions: [], products: [], assets: [], bbmLogs: [], servisLogs: [],
      googleDrive: Object.assign({ clientId: 'first.apps.googleusercontent.com' }, opts.drive || {}), googleSheets: { spreadsheetId: 's' } },
    DEFAULT_ACCOUNTS: [], SHEETS_MODULES: [], _saveGuards: {}, location: { protocol: 'https:' },
    toast() {}, save() {}, askConfirm: async () => true, renderGDriveSettings() {}, renderSheetsSettings() {},
    ensureGoogleGSI: () => Promise.resolve(), fetch: async () => ({ ok: true, status: 200, json: async () => ({ email: 'n@example.com' }) }),
    document: { addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); }, removeEventListener: (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter(x => x !== fn); } },
    google: { accounts: { oauth2: { initTokenClient: cfg => { const c = { cfg, requestAccessToken(o) { requests.push(o); } }; return c; }, revoke() {} } } },
  };
  vm.createContext(ctx);
  vm.runInContext(read('gdrive-backup.js'), ctx);
  return { ctx, ls, requests, listeners };
}
const run = (ctx, c) => vm.runInContext(c, ctx);

test('S3196: token Google disimpan di localStorage dan dipulihkan setelah "app ditutup" (sessionStorage kosong)', () => {
  const ls = mem();
  const a = gSetup({ ls });
  run(a.ctx, "gdriveAccessToken='tok-1';gdriveTokenExpiresAt=Date.now()+30*60000;gdriveTokenScope='sheets';gdriveUserEmail='n@example.com';gdriveSessionTokenSave();");
  assert.ok(ls.getItem('kw_google_session_token_v1'), 'token tersimpan di localStorage');
  const b = gSetup({ ls, session: mem() }); // proses baru: sessionStorage kosong
  assert.equal(run(b.ctx, 'gdriveSessionTokenRestore()'), true);
  assert.equal(run(b.ctx, 'gdriveAccessToken'), 'tok-1');
  assert.equal(run(b.ctx, 'gdriveTokenScope'), 'sheets');
});

test('S3196: token kedaluwarsa / klien berbeda tidak dipulihkan dan dibersihkan', () => {
  const ls = mem();
  ls.setItem('kw_google_session_token_v1', JSON.stringify({ t: 'x', exp: Date.now() - 1000, scope: 'sheets', cid: 'first.apps.googleusercontent.com' }));
  const a = gSetup({ ls });
  assert.equal(run(a.ctx, 'gdriveSessionTokenRestore()'), false);
  assert.equal(ls.getItem('kw_google_session_token_v1'), null);
});

test('S3196: tanpa localStorage tetap jalan lewat sessionStorage (fallback)', () => {
  const session = mem();
  const a = gSetup({ session, noLocal: true });
  run(a.ctx, "gdriveAccessToken='t';gdriveTokenExpiresAt=Date.now()+30*60000;gdriveSessionTokenSave();");
  assert.ok(session.getItem('kw_google_session_token_v1'));
});

test('S3196: boot tanpa Sinkron Otomatis (walau ada accountHint) TIDAK meminta apa pun ke Google', async () => {
  const a = gSetup({ drive: { accountHint: 'n@example.com', autoSync: false } });
  run(a.ctx, 'gdriveBootReconnect()');
  await tick(50);
  assert.equal(a.requests.length, 0);
  assert.equal(Object.keys(a.listeners).length, 0, 'tidak ada listener gestur dipasang');
});

test('S3196: boot dengan token tersimpan memulihkan tanpa permintaan Google', async () => {
  const ls = mem();
  ls.setItem('kw_google_session_token_v1', JSON.stringify({ t: 'ok', exp: Date.now() + 40 * 60000, scope: 'sheets', cid: 'first.apps.googleusercontent.com' }));
  const a = gSetup({ ls, drive: { autoSync: true, accountHint: 'n@example.com' } });
  run(a.ctx, 'gdriveBootReconnect()');
  assert.equal(run(a.ctx, 'gdriveAccessToken'), 'ok');
  assert.equal(a.requests.length, 0);
});

test('S3196: Sinkron Otomatis tanpa token -> reconnect menunggu sentuhan pertama, hanya sekali', async () => {
  const a = gSetup({ drive: { autoSync: true, accountHint: 'n@example.com' } });
  run(a.ctx, 'gdriveBootReconnect()');
  run(a.ctx, 'gdriveBootReconnect()'); // idempoten
  assert.equal(a.requests.length, 0, 'belum ada permintaan sebelum gestur');
  assert.equal(a.listeners.pointerdown.length, 1);
  a.listeners.pointerdown[0]();
  await tick(50);
  assert.equal(a.requests.length, 1);
  assert.equal(JSON.stringify(a.requests[0]), JSON.stringify({ prompt: '', login_hint: 'n@example.com' }));
  assert.equal((a.listeners.pointerdown || []).length, 0, 'listener dilepas setelah terpakai');
  assert.equal((a.listeners.keydown || []).length, 0);
});

test('S3196: boot memakai gdriveBootReconnect, bukan timer reconnect langsung', () => {
  const src = read('modules/shared/features-helpers-global-security.js');
  assert.match(src, /setTimeout\(gdriveBootReconnect,3000\);/);
  assert.doesNotMatch(src, /setTimeout\(gdriveTrySilentReconnectOnLoad,3000\)/);
});

test('S3196: sync Sheets silent tanpa toast progres; manual tetap tampil', async () => {
  const toasts = [];
  const ctx = {
    console, setTimeout, clearTimeout, Promise, Date, Math, JSON, Set, Object, Array,
    D: { googleDrive: { clientId: 'x.apps.googleusercontent.com' }, googleSheets: { spreadsheetId: 'ss', lastSync: null }, profile: {} },
    SHEETS_MODULES: [], SHEETS_SUMMARY_TAB: 'Ringkasan', SHEETS_FMT_VERSION: 1, sheetsBuildSummaryValues: () => [], sheetsBuildFormatRequests: () => [], sheetsBuildSummaryFormatRequests: () => [],
    _saveGuards: {}, toast: m => toasts.push(m), save() {}, renderSheetsSettings() {}, askConfirm: async () => true,
    _gdriveLocalDataLooksEmpty: () => false, sheetsLastColFor: () => 'Z', sheetsItemToCells: () => [],
    GDRIVE_ALL_SCOPES: '', gdriveAccessToken: 't', gdriveTokenScope: 'sheets', gdriveTokenExpiresAt: null,
    ensureGoogleGSI: () => Promise.resolve(), location: { protocol: 'https:' },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ sheets: [], valueRanges: [] }), text: async () => '' }),
  };
  vm.createContext(ctx);
  vm.runInContext(read('sheets-sync.js'), ctx);
  await run(ctx, '_sheetsSyncInner(true)');
  assert.deepEqual(toasts, [], 'silent: tidak ada toast sama sekali');
  await run(ctx, '_sheetsSyncInner()');
  assert.ok(toasts.some(t => /Menyiapkan Spreadsheet/.test(t)), 'manual: progres awal tetap tampil');
  assert.ok(toasts.some(t => /Sudah sinkron|Sync ke Sheets selesai/.test(t)), 'manual: ringkasan akhir tampil');
});

// ---------- Service worker ----------
function swHarness({ cached, fetchImpl }) {
  const listeners = {};
  const ctx = {
    console, URL, Response, setTimeout, clearTimeout,
    self: { location: { origin: 'https://example.test' }, addEventListener: (t, fn) => { listeners[t] = fn; }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches: { open: async () => ({ put: async () => {}, addAll: async () => {} }), keys: async () => [], delete: async () => true,
      match: async (req) => (cached ? (typeof cached === 'function' ? cached(req) : cached) : undefined) },
    fetch: fetchImpl,
  };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js').replace('NAV_NETWORK_TIMEOUT_MS = 3000', 'NAV_NETWORK_TIMEOUT_MS = 60'), ctx);
  return listeners;
}
const navReq = { method: 'GET', url: 'https://example.test/index.html', mode: 'navigate', headers: { get: n => (n === 'accept' ? 'text/html' : '') } };
async function fireFetch(listeners, req) {
  let p; listeners.fetch({ request: req, respondWith: (x) => { p = x; } });
  return p;
}

test('S3196: SW — jaringan lambat + ada cache -> shell cache tampil lebih dulu', async () => {
  const shell = { ok: true, tag: 'cache' };
  const l = swHarness({ cached: shell, fetchImpl: () => new Promise(() => {}) }); // fetch menggantung
  const res = await fireFetch(l, navReq);
  assert.equal(res.tag, 'cache');
});

test('S3196: SW — jaringan cepat tetap menang (versi terbaru) walau ada cache', async () => {
  const l = swHarness({ cached: { ok: true, tag: 'cache' }, fetchImpl: async () => Object.assign(new Response('x'), { tag: 'net' }) });
  const res = await fireFetch(l, navReq);
  assert.equal(await res.text(), 'x');
});

test('S3196: SW — jaringan lambat tanpa cache tetap menunggu jaringan (instal pertama)', async () => {
  const l = swHarness({ cached: undefined, fetchImpl: () => new Promise(r => setTimeout(() => r(new Response('net-lambat')), 150)) });
  const res = await fireFetch(l, navReq);
  assert.equal(await res.text(), 'net-lambat');
});

test('S3196: SW — offline tanpa cache -> 503, bukan undefined', async () => {
  const l = swHarness({ cached: undefined, fetchImpl: () => Promise.reject(new Error('offline')) });
  const res = await fireFetch(l, navReq);
  assert.equal(res.status, 503);
});

test('S3196: index.html & app_production.html tidak lagi preconnect ke accounts.google.com', () => {
  for (const f of ['index.html', 'app_production.html']) {
    assert.doesNotMatch(read(f), /<link rel="(?:preconnect|dns-prefetch)" href="https:\/\/accounts\.google\.com"/, f);
  }
});
