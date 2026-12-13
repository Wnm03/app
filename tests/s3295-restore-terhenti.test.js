'use strict';
// tests/s3295-restore-terhenti.test.js
// Restore yang mati diam-diam (tab dimatikan browser di tengah restore) kini meninggalkan jejak tahap di localStorage;
// pembukaan berikutnya menampilkan "Restore Terhenti" beserta tahap terakhir. Catch/rollback lama tidak bisa jalan saat halaman mati.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');

const EXPORTS = ['applyRestoredData', 'restoreProgressMark', 'restoreProgressBegin', 'restoreProgressClear', 'restoreProgressRead',
  'restoreInterruptedCheck', 'restoreInterruptedMessage', 'restoreInterruptedBoot', 'restoreInterruptedShowNotice', 'KW_RESTORE_PROGRESS_KEY', 'KW_RESTORE_STALE_MS'];
const SRC = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/backup-restore.js'), 'utf8');
const RP = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/restore-progress.js'), 'utf8');
const INIT = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/app-init-runtime.js'), 'utf8');
const SEC = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/features-helpers-global-security.js'), 'utf8');

function fakeStorage(opts) {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (opts && opts.failWrites) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _m: m
  };
}
// Sandbox "halaman": localStorage boleh dibagi antar sandbox (= penyimpanan browser yang sama, halaman berbeda).
function page(over) {
  const timers = [];
  const win = {};
  const ls = (over && over.localStorage) || fakeStorage();
  const g = Object.assign({ D: {}, window: win, localStorage: ls, setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimeout: () => {} }, over || {});
  const ctx = loadSource(['modules/shared/restore-progress.js', 'modules/shared/backup-restore.js'], g, EXPORTS);
  return { ctx, win, ls, timers };
}
function lockStub() {
  const st = { held: 0, requests: 0, free: true };
  st.locks = {
    request(name, a, b) {
      st.requests++;
      const opts = typeof a === 'function' ? {} : a;
      const cb = typeof a === 'function' ? a : b;
      if (opts.ifAvailable) return Promise.resolve(cb(st.free && st.held === 0 ? { name } : null));
      st.held++;
      return Promise.resolve(cb({ name })).finally(() => { st.held--; });
    }
  };
  return st;
}

test('S3295: penanda tahap ditulis, dibaca, dibatasi 14 jejak, dan dihapus', () => {
  const { ctx } = page();
  assert.equal(ctx.restoreProgressRead(), null);
  assert.equal(ctx.restoreProgressBegin('read-file', { fileBytes: 2424405 }), true);
  for (let i = 0; i < 30; i++) ctx.restoreProgressMark('tahap-' + i);
  const r = ctx.restoreProgressRead();
  assert.equal(r.stage, 'tahap-29');
  assert.equal(r.fileBytes, 2424405, 'ukuran file dari restoreProgressBegin ikut terbawa');
  assert.equal(r.trail.length, 14);
  assert.ok(JSON.stringify(r).length < 1024, 'penanda harus kecil (<1 KB)');
  ctx.restoreProgressClear();
  assert.equal(ctx.restoreProgressRead(), null);
});

test('S3295: sampel memori JS dicatat bila browser menyediakannya (Chromium/Brave)', () => {
  const { ctx } = page({ performance: { memory: { usedJSHeapSize: 150 * 1048576, jsHeapSizeLimit: 2048 * 1048576 } } });
  ctx.restoreProgressMark('merge-backup-into-state');
  const h = ctx.restoreProgressRead().heap;
  assert.equal(h.usedMB, 150);
  assert.equal(h.limitMB, 2048);
});

test('S3295: gagal menulis penanda (kuota penuh) tidak menjatuhkan restore', () => {
  const { ctx } = page({ localStorage: fakeStorage({ failWrites: true }) });
  assert.equal(ctx.restoreProgressMark('start'), false);
  assert.doesNotThrow(() => ctx.restoreProgressClear());
});

test('S3295: restoreProgressClear(startedAt) tidak menghapus catatan restore yang lebih baru', () => {
  const { ctx } = page();
  ctx.restoreProgressBegin('start');
  const lama = ctx.restoreProgressRead().startedAt;
  ctx.restoreProgressClear(lama + 12345);
  assert.ok(ctx.restoreProgressRead(), 'startedAt berbeda = milik restore lain: dibiarkan');
  ctx.restoreProgressClear(lama);
  assert.equal(ctx.restoreProgressRead(), null);
});

test('S3295: deteksi terhenti — tanpa catatan / restore di halaman ini / tab lain hidup = bukan terhenti', async () => {
  const lk = lockStub();
  const { ctx, win } = page({ navigator: { locks: lk.locks } });
  assert.equal(await ctx.restoreInterruptedCheck(), null, 'tanpa catatan');
  ctx.restoreProgressBegin('merge-backup-into-state');
  win.__kwRestoreActive = true;
  assert.equal(await ctx.restoreInterruptedCheck(), null, 'init() dipanggil dari dalam restore di halaman ini');
  win.__kwRestoreActive = false;
  lk.held = 1;
  assert.equal(await ctx.restoreInterruptedCheck(), null, 'kunci masih dipegang tab lain = restore masih berjalan');
  lk.held = 0;
  const rec = await ctx.restoreInterruptedCheck();
  assert.equal(rec && rec.stage, 'merge-backup-into-state', 'kunci bebas + catatan tersisa = terhenti');
});

test('S3295: tanpa Web Locks dipakai umur catatan', async () => {
  const { ctx, ls } = page({ navigator: {} });
  ctx.restoreProgressBegin('run-data-migrations');
  assert.equal(await ctx.restoreInterruptedCheck(), null, 'baru saja ditulis (<30 dtk) = anggap masih jalan');
  const r = JSON.parse(ls.getItem(ctx.KW_RESTORE_PROGRESS_KEY));
  r.updatedAt -= ctx.KW_RESTORE_STALE_MS + 1000;
  ls.setItem(ctx.KW_RESTORE_PROGRESS_KEY, JSON.stringify(r));
  assert.equal((await ctx.restoreInterruptedCheck()).stage, 'run-data-migrations');
});

test('S3295: pesan Restore Terhenti jujur soal nasib data (sebelum simpan / saat simpan / setelah simpan)', () => {
  const { ctx } = page();
  const base = { startedAt: 1000, updatedAt: 9000, heap: { usedMB: 180, limitMB: 2048 }, fileBytes: 2424405 };
  const sebelum = ctx.restoreInterruptedMessage({ ...base, stage: 'merge-backup-into-state' });
  assert.match(sebelum, /menggabungkan backup ke data/);
  assert.match(sebelum, /TIDAK diubah/);
  assert.match(sebelum, /8 detik/);
  assert.match(sebelum, /180 MB dari batas 2048 MB/);
  assert.match(sebelum, /2\.3 MB/);
  const saat = ctx.restoreInterruptedMessage({ ...base, stage: 'atomic-restore-persist' });
  assert.match(saat, /atomik/);
  assert.doesNotMatch(saat, /TIDAK diubah/);
  const sesudah = ctx.restoreInterruptedMessage({ ...base, stage: 'init-load', committed: true });
  assert.match(sesudah, /SUDAH tersimpan/);
  assert.doesNotMatch(sesudah, /TIDAK diubah/);
  assert.doesNotThrow(() => ctx.restoreInterruptedMessage({ stage: 'tahap-tak-dikenal' }));
  assert.doesNotThrow(() => ctx.restoreInterruptedMessage(null));
});

test('S3295: halaman mati di tengah restore -> pembukaan berikutnya mendeteksi, menyimpan diagnostik, menampilkan pesan sekali', async () => {
  const ls = fakeStorage();
  const lk = lockStub();
  // Halaman 1: restore berjalan lalu "mati" (verifikasi payload tidak pernah selesai).
  const p1 = page({ localStorage: ls, navigator: { locks: lk.locks }, showAlertModal: async () => {},
    PWAProductionHardening: { verifyBackupPayload: () => new Promise(() => {}) } });
  p1.ctx.restoreProgressBegin('read-file', { fileBytes: 2424405 });
  void p1.ctx.applyRestoredData({ transactions: [], accounts: [] });
  await new Promise((r) => setImmediate(r));
  const saatMati = p1.ctx.restoreProgressRead();
  assert.equal(saatMati.stage, 'shape-validation', 'tahap terakhir tercatat selagi restore menggantung');
  assert.equal(saatMati.fileBytes, 2424405);
  assert.equal(lk.held, 1, 'kunci restore dipegang selama berjalan');
  lk.held = 0; // browser melepas kunci saat halaman mati

  // Halaman 2: buka ulang aplikasi.
  const shown = [];
  const p2 = page({ localStorage: ls, navigator: { locks: lk.locks }, showAlertModal: (m, o) => { shown.push([m, o]); return Promise.resolve(); } });
  const rec = await p2.ctx.restoreInterruptedBoot();
  assert.equal(rec.stage, 'shape-validation');
  assert.equal(p2.ctx.restoreProgressRead(), null, 'penanda dikonsumsi: tidak muncul lagi di pembukaan ke-3');
  const diag = JSON.parse(ls.getItem('kw_restore_diagnostic_s2013'));
  assert.equal(diag.interrupted, true);
  assert.equal(diag.stage, 'shape-validation');
  assert.equal(p2.win.__S2013_RESTORE_DIAGNOSTIC.interrupted, true);
  assert.equal(p2.ctx.restoreInterruptedShowNotice(), true);
  assert.equal(shown.length, 1);
  assert.equal(shown[0][1].title, 'Restore Terhenti');
  assert.match(shown[0][0], /memeriksa bentuk file/);
  assert.equal(p2.ctx.restoreInterruptedShowNotice(), false, 'pesan hanya sekali');
  assert.equal(shown.length, 1);
  const p3 = page({ localStorage: ls, navigator: { locks: lk.locks } });
  assert.equal(await p3.ctx.restoreInterruptedBoot(), null);
});

test('S3295: restore ditolak/gagal tertangani = penanda dihapus, kunci dilepas, penanda aktif dikembalikan', async () => {
  const lk = lockStub();
  const alerts = [];
  const p = page({ navigator: { locks: lk.locks }, showAlertModal: async (m) => { alerts.push(m); } });
  const ok = await p.ctx.applyRestoredData({ transactions: 'bukan array' });
  assert.equal(ok, false);
  assert.match(alerts[0], /ditolak/);
  assert.equal(p.ctx.restoreProgressRead(), null);
  await new Promise((r) => setImmediate(r));
  assert.equal(lk.held, 0);
  assert.notEqual(p.win.__kwRestoreActive, true);
  assert.equal(await p.ctx.restoreInterruptedCheck(), null);
});

test('S3295: restore sukses — penanda ditahan 3 dtk (liputan render pasca-restore) lalu dihapus; tidak menghapus restore berikutnya', async () => {
  const lk = lockStub();
  const p = page({ navigator: { locks: lk.locks } });
  p.ctx._applyRestoredDataCore = async () => true;
  assert.equal(await p.ctx.applyRestoredData({}), true);
  assert.equal(p.ctx.restoreProgressRead().stage, 'post-restore-render');
  const t = p.timers.find((x) => x[1] === 3000);
  assert.ok(t, 'penghapusan tertunda 3 dtk terjadwal');
  assert.equal(lk.held, 0, 'kunci sudah dilepas begitu restore selesai');
  t[0]();
  assert.equal(p.ctx.restoreProgressRead(), null);

  p.ctx.restoreProgressMark('x');
  const lama = p.ctx.restoreProgressRead().startedAt;
  p.ctx.restoreProgressBegin('start');
  const baru = p.ctx.restoreProgressRead();
  baru.startedAt = lama + 99999; p.ls.setItem(p.ctx.KW_RESTORE_PROGRESS_KEY, JSON.stringify(baru));
  p.timers.length = 0;
  p.ctx._applyRestoredDataCore = async () => true;
  await p.ctx.applyRestoredData({});
  // timer milik restore sebelumnya (startedAt lama) tidak boleh menghapus catatan restore yang lebih baru
  p.ctx.restoreProgressClear(lama);
  assert.ok(p.ctx.restoreProgressRead());
});

test('S3295: restore yang melempar error tak tertangani tetap membersihkan penanda & melepas kunci', async () => {
  const lk = lockStub();
  const p = page({ navigator: { locks: lk.locks } });
  p.ctx._applyRestoredDataCore = async () => { throw new Error('boom'); };
  await assert.rejects(() => p.ctx.applyRestoredData({}), /boom/);
  assert.equal(p.ctx.restoreProgressRead(), null);
  await new Promise((r) => setImmediate(r));
  assert.equal(lk.held, 0);
});

test('S3295: kontrak sumber — setiap tahap restore menulis penanda; commit & init punya tahap sendiri', () => {
  assert.match(SRC, /const __s2013SetStage=\(stage\)=>\{[^}]*restoreProgressMark\(stage\)/);
  const commit = SRC.indexOf("var _restoreAtomicCommitted=true;");
  const mark = SRC.indexOf("restoreProgressMark('atomic-committed',{committed:true})");
  const initStage = SRC.indexOf("__s2013SetStage('init-after-restore');");
  const initCall = SRC.indexOf('await _restoreEnsureInit();\ntry{\nconst _renovIssues');
  assert.ok(commit > 0 && mark > commit && initStage > mark && initCall > initStage, 'urutan: commit -> tanda committed -> tahap init -> init()');
  const persist = SRC.indexOf('await _persistAtomicSnapshotWithAux(_restorePersistJson,_restoreAuxEntries);');
  assert.ok(persist > 0 && persist < commit, 'tanda committed hanya setelah penyimpanan atomik selesai');
});

test('S3295: kontrak sumber — importData mencatat baca/parse file dan membersihkan hanya jalur pra-restore', () => {
  const i = SRC.indexOf('async function importData(e){');
  const b = SRC.slice(i, i + 5000);
  assert.match(b, /restoreProgressBegin\('read-file',\{fileBytes:Number\(file\.size\)\|\|0\}\)/);
  assert.match(b, /typeof restoreProgressBegin==='function'/, 'importData tetap bisa dipakai terpisah (typeof-guard)');
  assert.match(b, /restoreProgressMark\('parse-json'\)/);
  assert.match(b, /_pr\.stage==='read-file'\|\|_pr\.stage==='parse-json'/);
});

test('S3295: init() menandai tahap HANYA saat dipanggil dari restore; boot memeriksa restore terhenti', () => {
  const marks = [];
  const w = { __kwRestoreActive: true };
  const ctx = loadSource(['modules/shared/app-init-runtime.js'], { window: w, restoreProgressMark: (s) => marks.push(s) }, ['__kwRestoreInitMark']);
  ctx.__kwRestoreInitMark('init-load');
  w.__kwRestoreActive = false;
  ctx.__kwRestoreInitMark('init-show-main');
  assert.deepEqual(marks, ['init-load'], 'boot biasa tidak boleh meninggalkan penanda yang tak pernah dihapus');
  const iLoad = INIT.indexOf('await load();');
  const iBoot = INIT.indexOf('await restoreInterruptedBoot()');
  const iShow = INIT.indexOf('showMain();');
  assert.ok(iLoad > 0 && iBoot > iLoad && iShow > iBoot, 'cek restore terhenti sesudah load(), sebelum showMain()');
  assert.ok(INIT.indexOf("__kwRestoreInitMark('init-show-main')") < iShow);
  assert.ok(INIT.indexOf('persistence recovery diperlukan') < iBoot, 'boot yang dihentikan recovery tidak mengonsumsi penanda');
});

test('S3295: showMain menampilkan pesan Restore Terhenti satu kali setelah layar utama tampil', () => {
  const i = SEC.indexOf('function showMain(){');
  const b = SEC.slice(i, SEC.indexOf('async function clearChat(){', i));
  assert.match(b, /if\(typeof restoreInterruptedShowNotice==='function'\)setTimeout\(restoreInterruptedShowNotice,900\);/);
});

test('S3295: restore-progress.js dimuat SEBELUM backup-restore.js di kedua daftar build', () => {
  for (const f of ['scripts/build.js', 'build.js']) {
    const b = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const a = b.indexOf("'modules/shared/restore-progress.js'");
    const r = b.indexOf("'modules/shared/backup-restore.js'");
    assert.ok(a > 0 && r > a, f + ': restore-progress.js harus terdaftar dan mendahului backup-restore.js');
  }
});

test('S3295: backup-restore.js memanggil helper hanya lewat typeof-guard (sandbox yang memuat satu file tetap aman)', () => {
  for (const fn of ['restoreProgressEnter', 'restoreProgressLeave', 'restoreProgressMark', 'restoreProgressBegin', 'restoreProgressRead']) {
    const re = new RegExp('(?<!typeof )(?<!function )\\b' + fn + '\\(', 'g');
    let m; const bad = [];
    while ((m = re.exec(SRC))) {
      const before = SRC.slice(Math.max(0, m.index - 90), m.index);
      if (!/typeof [A-Za-z_]+==='function'\)?\s*[^;]*$/.test(before) && !/typeof [A-Za-z_]+==='function'\?/.test(before)) bad.push(before.slice(-60));
    }
    assert.deepEqual(bad, [], fn + ' dipanggil tanpa typeof-guard');
  }
  assert.ok(RP.includes('function restoreProgressEnter()') && RP.includes('function restoreProgressLeave(ok,sid)'));
});

// S3296: heap per tahap + puncak (bukti lonjakan memori; sebelumnya hanya sampel terakhir)
test('S3296: tiap jejak membawa heap (MB) dan puncak sepanjang restore tercatat', () => {
  const mem = { usedJSHeapSize: 100 * 1048576, jsHeapSizeLimit: 2048 * 1048576 };
  const { ctx } = page({ performance: { memory: mem } });
  ctx.restoreProgressBegin('read-file', { fileBytes: 1 });
  [['parse-json', 120], ['merge-backup-into-state', 300], ['atomic-restore-persist', 180]].forEach(([st, mb]) => {
    mem.usedJSHeapSize = mb * 1048576; ctx.restoreProgressMark(st);
  });
  const r = ctx.restoreProgressRead();
  const last3 = r.trail.slice(-3);
  assert.equal(JSON.stringify(last3.map((t) => [t[0], t[2]])), JSON.stringify([['parse-json', 120], ['merge-backup-into-state', 300], ['atomic-restore-persist', 180]]));
  assert.equal(JSON.stringify(r.peak), JSON.stringify({ stage: 'merge-backup-into-state', usedMB: 300 }));
  assert.ok(JSON.stringify(r).length < 1024, 'penanda tetap kecil (<1 KB)');
  assert.match(ctx.restoreInterruptedMessage(r), /Puncak memori tercatat: 300 MB/);
});

test('S3296: tanpa performance.memory jejak tetap [tahap, ms] dan tidak ada puncak', () => {
  const { ctx } = page();
  ctx.restoreProgressBegin('read-file');
  ctx.restoreProgressMark('parse-json');
  const r = ctx.restoreProgressRead();
  assert.equal(r.trail[r.trail.length - 1].length, 2);
  assert.equal(r.peak, undefined);
});
