'use strict';
// S18-Observation #2/#3/#6 (default tabel Tahap 5): nominal berlabel, paylater bukan daftar opsi, toast backup otomatis.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');

const mkEl = () => ({ value: '', style: {}, textContent: '', innerHTML: '', classList: { add() {}, remove() {} }, oninput: null });

function loadOcr(text) {
  const els = { a: mkEl(), d: mkEl(), n: mkEl() };
  const toasts = [];
  let input = null;
  const ctx = vm.createContext({
    console: { log() {}, error() {}, warn() {} }, Math, Date, Array, Number, String, Object, JSON, Set, Map, Promise, RegExp, isNaN, parseFloat, parseInt, setTimeout, URL,
    D: { bills: [], accounts: [] }, window: {}, toast: (m) => toasts.push(m), escapeHtml: (s) => String(s), fmtFull: (n) => 'Rp' + n, fmt: (n) => 'Rp' + n,
    document: { activeElement: null, getElementById: (i) => els[i] || null, createElement: () => { const e = mkEl(); e.click = () => { input = e; }; return e; } },
  });
  try { vm.runInContext(fs.readFileSync('pajak-aset-ui-wrappers.js', 'utf8'), ctx); } catch (e) { /* opsional */ }
  vm.runInContext(fs.readFileSync('modules/shared/scan-ocr.js', 'utf8') + '\nthis.X={scanBuktiTransfer,detectPaylaterDueNextMonth};', ctx);
  ctx.__T = text;
  vm.runInContext('ocrRecognize=async function(){return {data:{text:__T}};}', ctx);
  return { c: ctx.X, els, toasts, getInput: () => input };
}
async function scanTransfer(text) {
  const h = loadOcr(text);
  h.c.scanBuktiTransfer('n', 'a', 'd');
  await h.getInput().onchange({ target: { files: [{}] } });
  return h.els.a.value;
}

test('S18-Obs2: nomor referensi 9 digit tidak mengalahkan nominal berlabel Rp', async () => {
  assert.strictEqual(Number(await scanTransfer('Kepada: BUDI\nRef 123456789\nRp150.000')), 150000);
});
test('S18-Obs2: label "Jumlah"/"Nominal" diutamakan atas angka lain', async () => {
  assert.strictEqual(Number(await scanTransfer('No 987654321\nJumlah Transfer: 2.500.000\nBiaya admin Rp 2.500')), 2500000);
});
test('S18-Obs2: kontrol — tanpa label apa pun, fallback angka terbesar tetap dipakai', async () => {
  assert.strictEqual(Number(await scanTransfer('Budi\n150.000\n25.000')), 150000);
});

test('S18-Obs3: daftar opsi pembayaran tidak memicu tawaran paylater', () => {
  const { c } = loadOcr('');
  assert.strictEqual(c.detectPaylaterDueNextMonth('Metode pembayaran tersedia: Transfer, GoPay, Kredivo\nTotal Tagihan Rp 90.000', false), null);
  assert.strictEqual(c.detectPaylaterDueNextMonth('Pilih: GoPay, Kredivo, Akulaku\nTotal Tagihan Rp 90.000', false), null);
});
test('S18-Obs3: kontrol — metode terpilih tetap terdeteksi', () => {
  const { c } = loadOcr('');
  const r = c.detectPaylaterDueNextMonth('Metode Pembayaran\nKredivo\nTotal Tagihan Rp 90.000', false);
  assert.ok(r && /kredivo/i.test(r.label));
  assert.ok(c.detectPaylaterDueNextMonth('Bayar dengan ShopeePayLater\nTotal Tagihan Rp 90.000', false));
});

test('S18-Obs6: toast "dijalankan" tidak muncul sebelum hasil; penolakan promise ditangkap', async () => {
  const toasts = [];
  const order = [];
  const ctx = {
    D: { lastBackup: null, backupHistory: [] }, toast: (m) => toasts.push(m), save: () => true, console: { error() {}, log() {}, warn() {} },
    document: { getElementById: () => null }, _saveGuards: {}, _sanitizeBackupError: (e) => String(e && e.message || e),
    setTimeout: (fn) => fn(),
  };
  const c = loadSource(['modules/shared/backup-history-api.js', 'modules/shared/backup-restore.js'], ctx, ['_autoBackupIfOverdue']);
  ctx.runFullBackup = undefined;
  c._autoBackupIfOverdue();
  await new Promise((r) => setImmediate(r));
  assert.ok(!toasts.some((t) => /dijalankan/.test(t)), JSON.stringify(toasts));
});
