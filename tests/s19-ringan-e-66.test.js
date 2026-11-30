'use strict';
// Audit Bagian A, temuan #66 (keputusan pengguna, S19-E):
//   (a) tautan Aset -> holding ditunda sampai "Simpan Porsi" berhasil (applySamakanPorsiFromAsset);
//   (c) _syncTitipanDebt tidak boleh menimpa utang titipan yang sudah ada pembayarannya.
// (b) deleteHolding vs deleteTransaction sengaja TIDAK diubah; (d) RentalManagementAPI ditunda (#51).
// Tes ini MANDIRI (vm + stub), tidak memakai tests/helpers/loadSource, supaya bisa jalan walau
// helper itu tidak ada. Tiap kasus (a)/(c) gagal di kode sebelum patch ini dan lulus sesudahnya.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
function load(files, ctx, names) {
  const sandbox = vm.createContext(Object.assign({ console }, ctx));
  files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f }));
  return vm.runInContext('({' + names.join(',') + '})', sandbox);
}

// ───────────────────────── (c) _syncTitipanDebt ─────────────────────────
function debtEnv(debts, holding) {
  const D = { debts: debts || [], investments: [holding], investmentTx: [], assets: [] };
  const writer = {
    updateById(coll, id, fn) { const d = D[coll].find((x) => x.id === id); if (d) fn(d); },
    add(coll, o) { D[coll].push(o); },
    removeByPredicate(coll, p) { D[coll] = D[coll].filter((x) => !p(x)); },
  };
  let n = 0;
  const env = load(['modules/asset/investasi.js', 'modules/finance/titipan-reconcile.js'],
    { D, BillDebtPiutangCanonicalWriter: writer, uid: () => 'd' + (++n), save() {}, todayStr: () => '2026-11-29' },
    ['Investment', 'TitipanReconcile']);
  env.D = D;
  return env;
}
const titipanHolding = (unit, avg) => ({ id: 'h1', name: 'Emas Titipan', unit, avgPrice: avg, fundSource: 'titipan', titipanOwner: 'Budi' });
const debtOf = (env) => env.D.debts.find((d) => d.linkedInvestmentId === 'h1');

test('66c: utang titipan baru memakai nilai = biaya dan menyimpan penanda titipanTargetNilai', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  const d = debtOf(env);
  assert.equal(d.nilai, 1000);
  assert.equal(d.titipanTargetNilai, 1000);
  assert.equal(d.lunas, false);
});

test('66c: sync ulang dengan biaya sama TIDAK memulihkan nilai yang sudah dicicil', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  debtOf(env).nilai = 600; // pembayaran Rp400 (syncDebtBalanceOnPaymentEdit mengurangi nilai)
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).nilai, 600);
  assert.equal(debtOf(env).lunas, false);
});

test('66c: biaya naik setelah cicilan -> utang naik sebesar selisih, cicilan tetap terhitung', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  debtOf(env).nilai = 600;
  h.unit = 15; // biaya 1.500
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).nilai, 1100); // 1.500 - terbayar 400
  assert.equal(debtOf(env).titipanTargetNilai, 1500);
});

test('66c: biaya turun tanpa pembayaran -> nilai ikut turun (perilaku lama)', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  h.unit = 7;
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).nilai, 700);
});

test('66c: biaya turun di bawah jumlah terbayar -> nilai 0 dan lunas', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  debtOf(env).nilai = 200; // terbayar 800
  h.unit = 5; // biaya 500
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).nilai, 0);
  assert.equal(debtOf(env).lunas, true);
});

// Utang LAMA (data yang sudah ada, tanpa penanda) lewat alur nyata: penanda dipasang sebelum biaya berubah.
function legacyEnv(nilai) {
  const h = titipanHolding(10, 100);
  const env = debtEnv([{ id: 'x1', name: 'Budi', nilai, lunas: false, linkedInvestmentId: 'h1', linkedOwnerId: 'titipan_investor' }], h);
  env.D.investmentTx.push({ id: 't1', investmentId: 'h1', type: 'beli', date: '2026-01-01', qty: 10, price: 100, fee: 0, createdAt: 1 });
  env.h = h;
  return env;
}
const buyMore = (env) => { env.D.investmentTx.push({ id: 't2', investmentId: 'h1', type: 'beli', date: '2026-02-01', qty: 5, price: 100, fee: 0, createdAt: 2 }); env.Investment.recomputeHolding('h1'); };

test('66c: utang lama yang sudah dicicil + beli tambahan -> utang naik selisih, cicilan tidak hilang', () => {
  const env = legacyEnv(600); // biaya 1.000, terbayar 400
  buyMore(env); // biaya jadi 1.500
  assert.equal(debtOf(env).nilai, 1100);
  assert.equal(debtOf(env).titipanTargetNilai, 1500);
  assert.equal(debtOf(env).id, 'x1');
});

test('66c: utang lama tanpa cicilan + beli tambahan tetap naik penuh (tidak terbaca sebagai pembayaran)', () => {
  const env = legacyEnv(1000);
  buyMore(env);
  assert.equal(debtOf(env).nilai, 1500);
});

test('66c: utang lama yang sudah dicicil + sync tanpa perubahan biaya (updateHolding) tidak dipulihkan', () => {
  const env = legacyEnv(600);
  env.Investment.updateHolding('h1', { notes: 'catatan' });
  assert.equal(debtOf(env).nilai, 600);
  assert.equal(debtOf(env).titipanTargetNilai, 1000);
});

test('66c: _stampTitipanTargets lalu _syncTitipanDebt tidak memulihkan utang lama yang sudah dicicil', () => {
  const env = legacyEnv(600);
  env.Investment._stampTitipanTargets(env.h);
  env.Investment._syncTitipanDebt(env.h);
  assert.equal(debtOf(env).nilai, 600);
});

test('66c: tanpa penanda dan tanpa stamp, sync memakai perilaku lama (nilai = biaya x porsi)', () => {
  const env = legacyEnv(600);
  env.Investment._syncTitipanDebt(env.h);
  assert.equal(debtOf(env).nilai, 1000);
  assert.equal(debtOf(env).titipanTargetNilai, 1000);
});

test('66c: utang yang ditandai lunas tidak dibuka lagi selama biaya tidak naik', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([{ id: 'x1', name: 'Budi', nilai: 1000, lunas: true, titipanTargetNilai: 1000, linkedInvestmentId: 'h1', linkedOwnerId: 'titipan_investor' }], h);
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).lunas, true);
  assert.equal(debtOf(env).nilai, 1000);
});

test('66c: utang lunas dibuka lagi hanya untuk selisih bila biaya naik', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([{ id: 'x1', name: 'Budi', nilai: 1000, lunas: true, titipanTargetNilai: 1000, linkedInvestmentId: 'h1', linkedOwnerId: 'titipan_investor' }], h);
  h.unit = 15;
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).lunas, false);
  assert.equal(debtOf(env).nilai, 500);
});

test('66c: lunas otomatis karena biaya 0 (tanpa penanda) tetap terbuka lagi saat biaya > 0', () => {
  const h = titipanHolding(0, 0);
  const env = debtEnv([{ id: 'x1', name: 'Budi', nilai: 0, lunas: true, linkedInvestmentId: 'h1', linkedOwnerId: 'titipan_investor' }], h);
  h.unit = 10; h.avgPrice = 100;
  env.Investment._syncTitipanDebt(h);
  assert.equal(debtOf(env).lunas, false);
  assert.equal(debtOf(env).nilai, 1000);
});

test('66c: TitipanReconcile.check tidak menandai utang yang dicicil sebagai mismatch', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  debtOf(env).nilai = 600;
  const r = env.TitipanReconcile.check();
  assert.equal(r.mismatch.length, 0, JSON.stringify(r));
  assert.equal(r.ok, true);
});

test('66c: TitipanReconcile.check tetap menandai sync yang lupa mengikuti biaya terbaru', () => {
  const h = titipanHolding(10, 100);
  const env = debtEnv([], h);
  env.Investment._syncTitipanDebt(h);
  h.unit = 15; // biaya naik tanpa sync (jalur form yang lupa memanggil sync)
  const r = env.TitipanReconcile.check();
  assert.equal(r.mismatch.length, 1);
});

// ───────────────────── (a) tautan ditunda sampai Simpan Porsi ─────────────────────
function uiEnv(opts) {
  opts = opts || {};
  const toasts = [];
  const saves = { n: 0 };
  const h = { id: 'h1', name: 'Emas Antam' };
  const D = { assets: [{ id: 'a1', name: 'Emas Antam 10g' }], investments: [h] };
  if (opts.assets) D.assets = opts.assets;
  const box = { innerHTML: '', textContent: '', style: {}, disabled: false };
  const Investment = {
    getHolding: (id) => (id === 'h1' ? h : null),
    getOwners: () => [{ ownerId: 'SELF', ownerName: 'Milik Sendiri', porsi: 100, isSelf: true }],
    setOwners: (id, owners) => { if (opts.setOwnersThrows) throw new Error('Total porsi harus 100%'); h.owners = owners; return h; },
    getOwnerSettlement: () => 'titipan',
  };
  const MultiOwnerEngine = {
    getOwners: () => ({ ok: true, owners: [{ ownerId: 'o1', ownerName: 'Ani', porsi: 60, isSelf: false }, { ownerId: 'SELF', ownerName: 'Milik Sendiri', porsi: 40, isSelf: true }] }),
  };
  const env = load(['modules/asset/investasi-view.js'], {
    D, Investment, MultiOwnerEngine,
    toast: (m) => toasts.push(m),
    save: () => { saves.n++; },
    escapeHtml: (s) => String(s),
    openModal() {},
    document: { getElementById: () => box },
  }, ['InvestmentUI']);
  const ui = env.InvestmentUI;
  ui._renderOwnersList = () => {};
  ui._checkRebalanceTrigger = () => {};
  ui._findLinkCandidate = () => ({ assetId: 'a1', assetName: 'Emas Antam 10g', holdingId: 'h1' });
  return { ui, D, h, toasts, saves, box };
}

test('66a: Samakan Porsi TIDAK menulis a.investmentId dan tidak save() sebelum Simpan Porsi', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  assert.equal(e.D.assets[0].investmentId, undefined);
  assert.equal(e.saves.n, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(e.ui._pendingLink)), { assetId: 'a1', holdingId: 'h1' });
  assert.equal(e.ui._ownersDraft.length, 2); // porsi tetap disalin ke draft
});

test('66a: banner menampilkan catatan tautan tertunda + tombol batal', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  assert.match(e.box.innerHTML, /akan ditautkan/);
  assert.match(e.box.innerHTML, /cancelPendingLink/);
  assert.doesNotMatch(e.box.innerHTML, /applySamakanPorsiFromAsset/);
});

test('66a: Simpan Porsi berhasil -> aset baru ditautkan dan disimpan', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.ui.saveOwners();
  assert.equal(e.D.assets[0].investmentId, 'h1');
  assert.equal(e.saves.n, 1);
  assert.equal(e.ui._pendingLink, null);
  assert.ok(e.toasts.some((t) => /aset ditautkan/.test(t)));
});

test('66a: Simpan Porsi gagal (porsi tidak valid) -> aset TIDAK ditautkan', () => {
  const e = uiEnv({ setOwnersThrows: true });
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.ui.saveOwners();
  assert.equal(e.D.assets[0].investmentId, undefined);
  assert.equal(e.saves.n, 0);
});

test('66a: Batalkan tautan -> Simpan Porsi tidak menautkan aset', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.ui.cancelPendingLink();
  e.ui.saveOwners();
  assert.equal(e.D.assets[0].investmentId, undefined);
  assert.ok(e.toasts.some((t) => /^✅ Porsi kepemilikan tersimpan$/.test(t)));
});

test('66a: menutup lalu membuka modal lagi membuang tautan tertunda', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.ui.openOwnersModal('h1');
  assert.equal(e.ui._pendingLink, null);
  e.ui.saveOwners();
  assert.equal(e.D.assets[0].investmentId, undefined);
});

test('66a: Reset draft juga membuang tautan tertunda', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.ui.resetOwners();
  assert.equal(e.ui._pendingLink, null);
});

test('66a: aset yang sudah tertaut ke investasi lain tidak ditimpa', () => {
  const e = uiEnv({ assets: [{ id: 'a1', name: 'Emas', investmentId: 'h9' }] });
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  assert.equal(e.ui._pendingLink, null);
  assert.equal(e.D.assets[0].investmentId, 'h9');
  assert.ok(e.toasts.some((t) => /sudah tertaut ke investasi lain/.test(t)));
});

test('66a: aset dihapus sebelum Simpan Porsi -> porsi tetap tersimpan, tanpa error', () => {
  const e = uiEnv();
  e.ui.openOwnersModal('h1');
  e.ui.applySamakanPorsiFromAsset('a1');
  e.D.assets.length = 0;
  e.ui.saveOwners();
  assert.ok(e.toasts.some((t) => /sudah dihapus/.test(t)));
  assert.equal(e.h.owners.length, 2);
});
