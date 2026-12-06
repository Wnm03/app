'use strict';
// tests/s3188-titipan-utang-akun-titipan-saja.test.js — S3188 (opsi B audit
// jalur "Utang" lama Dana Titipan).
//
// Masalah: jalur lama arah "Utang" mencatat pengeluaran dari akun yang dipilih
// lalu membuat utang di samping itu. Pada akun SELF murni (mis. acc_cash)
// Kekayaan Bersih turun dua kali. Aturan baru: arah "Utang" hanya boleh untuk
// akun titipan/pemilik; akun SELF ditolak dan diarahkan ke "Pinjaman Dana
// Titipan" (transfer berpasangan + utang tertaut).
//
// Cakupan: (A) TitipanExpenseFlow.validate/submit, (B) TitipanExpenseUI.save()
// dan peringatan inline, (C) teks usang di template modal.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');

const ACC_SELF_EXPLICIT = { id: 'acc_cash', name: 'Cash', ownership: 'SELF', owners: [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true }] };
const ACC_SELF_LEGACY = { id: 'acc_gopay', name: 'Gopay', ownership: 'SELF' };
const ACC_SELF_NOFIELDS = { id: 'acc_p', name: 'p' };
const ACC_TITIPAN = { id: 'acc_budi', name: 'Rekening Budi', ownership: 'INVESTOR', owners: [{ ownerId: 'budi', porsi: 100, ownerName: 'Budi' }] };
const ACC_MIXED = { id: 'acc_mix', name: 'Campuran', owners: [{ ownerId: 'SELF', porsi: 50, ownerName: 'Milik Sendiri' }, { ownerId: 'budi', porsi: 50, ownerName: 'Budi' }] };

function makeElement(id) {
  let html = ''; let value = ''; let text = '';
  const el = { id, checked: false, disabled: false, style: {} };
  Object.defineProperty(el, 'innerHTML', { get() { return html; }, set(v) { html = String(v); } });
  Object.defineProperty(el, 'value', { get() { return value; }, set(v) { value = v; } });
  Object.defineProperty(el, 'textContent', { get() { return text; }, set(v) { text = String(v); } });
  return el;
}
function makeDom() {
  const reg = new Map();
  return { getElementById(id) { if (!reg.has(id)) reg.set(id, makeElement(id)); return reg.get(id); } };
}

function baseD() {
  return {
    investments: [{ id: 'h1', name: 'BBCA', unit: 1, avgPrice: 1, currentPrice: 1, owners: [{ ownerId: 'budi', porsi: 100, ownerName: 'Budi', isSelf: false }] }],
    investmentTx: [], investmentWatchlist: [], debts: [], piutang: [], assets: [], transactions: [],
    accounts: [ACC_SELF_EXPLICIT, ACC_SELF_LEGACY, ACC_SELF_NOFIELDS, ACC_TITIPAN, ACC_MIXED].map((a) => JSON.parse(JSON.stringify(a))),
    titipanCommitments: [{ id: 'c1', ownerId: 'budi', ownerName: 'Budi', principalAmount: 1000000 }],
    titipanReturns: [],
  };
}

function makeCtx(D, dom) {
  const toasts = []; const confirms = [];
  const ctx = loadSource(
    [
      'modules/shared/ownership-engine.js',
      'modules/shared/multi-owner-engine.js',
      'modules/asset/investasi.js',
      'modules/shared/filter-prefs-store.js',
      'modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/dana-titipan-commitment-return-api.js', 'modules/finance/dana-titipan-portfolio-render.js',
      'modules/finance/piutang-utang.js',
      'modules/finance/transaksi.js',
      'modules/finance/tx-list-cashflow.js',
      'modules/finance/finance-cross-entity-atomic.js',
      'modules/finance/titipan-expense-flow.js',
      'modules/finance/titipan-expense-ui.js',
    ],
    {
      D,
      document: dom,
      uid: () => 'u' + (D._n = (D._n || 0) + 1),
      todayStr: () => '2026-12-06',
      save: () => {},
      escapeHtml: (s) => String(s),
      fmt: (n) => 'Rp' + Math.round(n || 0),
      fmtFull: (n) => 'Rp' + Math.round(n || 0),
      sameId: (a, b) => a === b,
      askConfirm: async (m) => { confirms.push(m); return true; },
      toast: (m) => { toasts.push(m); },
      openModal: () => {}, closeModal: () => {},
      updateAmtPreview: () => {}, evalAmtExpr: () => {},
      withSaveGuardAsync: async (k, m, fn) => fn(),
      renderDashboard: () => {}, renderKeuangan: () => {}, renderCnTab: () => {}, renderProductList: () => {},
      renderShop: () => {}, renderShopRecent: () => {}, renderStockList: () => {},
    },
    [
      'DanaTitipanPortfolioAPI', 'resolveTxTitipanOwner', 'applyTxTitipanLinkageOnSave',
      'maybeCreateTitipanPinjamUtang', 'maybeCreateTitipanTalanganPiutang', 'delTx', 'MultiOwnerEngine',
      'TitipanExpenseFlow', 'TitipanExpenseUI',
    ],
  );
  ctx._toasts = toasts; ctx._confirms = confirms;
  return ctx;
}

const input = (extra) => Object.assign({
  nominal: 50000, owners: [{ ownerId: 'budi' }], category: 'Dana Titipan', subcategory: '',
  accountId: 'acc_budi', date: '2026-12-06', note: 'uji',
}, extra || {});

// ===================== A. TitipanExpenseFlow =====================

test('A1. isPureSelfAccount: SELF eksplisit, legacy ownership SELF, dan akun tanpa field = true; titipan/campuran = false; tak dikenal = null', () => {
  const ctx = makeCtx(baseD(), makeDom());
  const f = ctx.TitipanExpenseFlow;
  assert.equal(f.isPureSelfAccount('acc_cash'), true);
  assert.equal(f.isPureSelfAccount('acc_gopay'), true);
  assert.equal(f.isPureSelfAccount('acc_p'), true);
  assert.equal(f.isPureSelfAccount('acc_budi'), false);
  assert.equal(f.isPureSelfAccount('acc_mix'), false);
  assert.equal(f.isPureSelfAccount('tidak-ada'), null);
  assert.equal(f.isPureSelfAccount(''), null);
});

test('A2. Utang + akun SELF murni (acc_cash) ditolak: tidak ada transaksi, tidak ada utang, pesan mengarah ke Pinjaman Dana Titipan', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const res = ctx.TitipanExpenseFlow.submit(input({ accountId: 'acc_cash', pinjamUtang: true }));
  assert.equal(res.ok, false);
  assert.equal(res.code, 'PINJAM_UTANG_REQUIRES_TITIPAN_ACCOUNT');
  assert.match(res.reason, /Pinjaman Dana Titipan/);
  assert.equal(D.transactions.length, 0);
  assert.equal(D.debts.length, 0);
});

test('A3. Utang + akun legacy SELF dan akun tanpa field kepemilikan (default SELF) sama-sama ditolak', () => {
  for (const id of ['acc_gopay', 'acc_p']) {
    const D = baseD(); const ctx = makeCtx(D, makeDom());
    const res = ctx.TitipanExpenseFlow.submit(input({ accountId: id, pinjamUtang: true }));
    assert.equal(res.ok, false, id);
    assert.equal(res.code, 'PINJAM_UTANG_REQUIRES_TITIPAN_ACCOUNT', id);
    assert.equal(D.transactions.length + D.debts.length, 0, id);
  }
});

test('A4. Utang + akun titipan/owner tetap berjalan: 1 transaksi bertanda titipanPinjamUtang + 1 utang otomatis', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const res = ctx.TitipanExpenseFlow.submit(input({ accountId: 'acc_budi', pinjamUtang: true }));
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(D.transactions.length, 1);
  assert.equal(D.transactions[0].titipanPinjamUtang, true);
  assert.equal(D.debts.length, 1);
  assert.equal(D.debts[0].nilai, 50000);
});

test('A5. Utang + akun campuran (SELF + owner) tetap diizinkan: bukan akun SELF murni', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const res = ctx.TitipanExpenseFlow.submit(input({ accountId: 'acc_mix', pinjamUtang: true }));
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.equal(D.debts.length, 1);
});

test('A6. Utang + akun tidak dikenal ditolak (tidak diloloskan diam-diam)', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const res = ctx.TitipanExpenseFlow.submit(input({ accountId: 'hantu', pinjamUtang: true }));
  assert.equal(res.ok, false);
  assert.equal(res.code, 'PINJAM_UTANG_ACCOUNT_UNKNOWN');
  assert.equal(D.transactions.length, 0);
});

test('A7. Arah Biasa dan Piutang (talangan) pada akun SELF TIDAK terpengaruh', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const biasa = ctx.TitipanExpenseFlow.submit(input({ accountId: 'acc_cash' }));
  assert.equal(biasa.ok, true, JSON.stringify(biasa));
  const piutang = ctx.TitipanExpenseFlow.submit(input({ accountId: 'acc_cash', talangan: true }));
  assert.equal(piutang.ok, true, JSON.stringify(piutang));
  assert.equal(D.transactions.length, 2);
  assert.equal(D.debts.length, 0);
});

test('A8. validate() murni: penolakan tidak mengubah D', () => {
  const D = baseD(); const ctx = makeCtx(D, makeDom());
  const before = JSON.stringify(D);
  const v = ctx.TitipanExpenseFlow.validate(input({ accountId: 'acc_cash', pinjamUtang: true }));
  assert.equal(v.ok, false);
  assert.equal(JSON.stringify(D), before);
});

// ===================== B. TitipanExpenseUI =====================

async function openAndFill(ctx, dom, accId, direction) {
  ctx.TitipanExpenseUI.open();
  ctx.TitipanExpenseUI.toggleOwner(0, true);
  dom.getElementById('titipanExpenseAmt').value = '50000';
  dom.getElementById('titipanExpenseAcc').value = accId;
  ctx.TitipanExpenseUI.onAccountPick();
  ctx.TitipanExpenseUI.setDirection(direction);
}

test('B1. save(): Utang + akun SELF -> toast alasan, TANPA dialog konfirmasi akun, TANPA transaksi', async () => {
  const D = baseD(); const dom = makeDom(); const ctx = makeCtx(D, dom);
  await openAndFill(ctx, dom, 'acc_cash', 'utang');
  await ctx.TitipanExpenseUI.save();
  assert.equal(D.transactions.length, 0);
  assert.equal(D.debts.length, 0);
  assert.equal(ctx._confirms.length, 0, 'tidak boleh minta "Tetap Simpan" untuk simpanan yang pasti ditolak');
  assert.ok(ctx._toasts.some((m) => /Pinjaman Dana Titipan/.test(m)), ctx._toasts.join('|'));
});

test('B2. save(): Utang + akun titipan Budi -> tersimpan normal (1 tx, 1 utang)', async () => {
  const D = baseD(); const dom = makeDom(); const ctx = makeCtx(D, dom);
  await openAndFill(ctx, dom, 'acc_budi', 'utang');
  await ctx.TitipanExpenseUI.save();
  assert.equal(D.transactions.length, 1);
  assert.equal(D.debts.length, 1);
});

test('B3. save(): Biasa + akun SELF tidak berubah (tersimpan)', async () => {
  const D = baseD(); const dom = makeDom(); const ctx = makeCtx(D, dom);
  await openAndFill(ctx, dom, 'acc_cash', 'biasa');
  await ctx.TitipanExpenseUI.save();
  assert.equal(D.transactions.length, 1);
});

test('B4. Peringatan inline: muncul hanya untuk Utang + akun SELF; hilang saat pindah arah atau akun', () => {
  const D = baseD(); const dom = makeDom(); const ctx = makeCtx(D, dom);
  const warn = dom.getElementById('titipanExpenseDirWarn');
  ctx.TitipanExpenseUI.open();
  assert.equal(warn.style.display, 'none');
  dom.getElementById('titipanExpenseAcc').value = 'acc_cash';
  ctx.TitipanExpenseUI.setDirection('utang');
  assert.equal(warn.style.display, '');
  assert.match(warn.textContent, /Pinjaman Dana Titipan/);
  ctx.TitipanExpenseUI.setDirection('piutang');
  assert.equal(warn.style.display, 'none');
  ctx.TitipanExpenseUI.setDirection('utang');
  dom.getElementById('titipanExpenseAcc').value = 'acc_budi';
  ctx.TitipanExpenseUI.onAccountPick();
  assert.equal(warn.style.display, 'none');
  assert.equal(warn.textContent, '');
});

// ===================== C. Template modal =====================

function modalHtml() {
  const src = fs.readFileSync(path.join(ROOT, 'modules/shared/modals.js'), 'utf8');
  const context = vm.createContext({});
  new vm.Script(src + '\nthis.MODAL_HTML = MODAL_HTML;', { filename: 'modals.js' }).runInContext(context);
  return context.MODAL_HTML.join('\n');
}

test('C1. Template: tombol arah ditandai "Utang (lama)", hint menyebut Pinjaman Dana Titipan, ada #titipanExpenseDirWarn', () => {
  const html = modalHtml();
  assert.match(html, /id="titipanExpenseDirUtang"[^>]*>[^<]*<span class="pm-icon">🤝<\/span>Utang \(lama\)</);
  assert.match(html, /id="titipanExpenseDirHint"[^>]*>[^<]*Utang \(lama, akan dipensiunkan\)[^<]*Pinjaman Dana Titipan/);
  assert.match(html, /id="titipanExpenseDirWarn"/);
});

test('C2. Setiap id yang dirujuk UI untuk peringatan ada di template (tidak ada gap getElementById)', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'modules/finance/titipan-expense-ui.js'), 'utf8');
  assert.match(ui, /getElementById\('titipanExpenseDirWarn'\)/);
  assert.ok(modalHtml().includes('id="titipanExpenseDirWarn"'));
});
