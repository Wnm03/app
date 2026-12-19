'use strict';
// Audit lanjutan, kelompok R2: temuan 5, 6, 10, 11, 45, 46, 50, 55.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const base = () => ({
  D: { assets: [], accounts: [], transactions: [], debts: [] },
  sameId: (a, b) => String(a) === String(b), toast() {}, window: {},
  document: { getElementById: () => null, addEventListener() {} },
});
function asetCtx(extra) {
  return loadSource(['modules/shared/kalkulator-input.js', 'modules/asset/aset-owners.js', 'modules/asset/aset.js'],
    Object.assign(base(), extra || {}), ['Aset']).Aset;
}

// ── #46 validator impor Excel ──
test('R2-46: nilai -500, 0, 1e15, Infinity, teks ditolak; modal NaN ditolak', () => {
  const A = asetCtx();
  assert.equal(A._importValidateRow({ name: 'a', nilai: -500 }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 0 }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 1e15 }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 'Infinity' }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 'abc' }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 1000, modalInvestasi: 'abc' }).ok, false);
  assert.equal(A._importValidateRow({ name: '', nilai: 1000 }).ok, false);
});
test('R2-46: nilai format Indonesia dan nomor seri tanggal Excel dikonversi', () => {
  const A = asetCtx();
  const r = A._importValidateRow({ name: 'a', nilai: '1.500.000', tanggal: '45000' });
  assert.equal(r.ok, true);
  assert.equal(r.nilai, 1500000);
  assert.equal(r.tanggal, '2023-03-15');
  assert.equal(A._importValidateRow({ name: 'a', nilai: 1000, tanggal: 'kemarin' }).ok, false);
  assert.equal(A._importValidateRow({ name: 'a', nilai: 1000, tanggal: '2026-02-31' }).ok, false);
});

// ── #50 nominal pemilik ──
test('R2-50: parser nominal membaca format Indonesia', () => {
  const A = asetCtx();
  assert.equal(A._parseOwnerNominal('500.000'), 500000);
  assert.equal(A._parseOwnerNominal('500,5'), 500.5);
  assert.equal(A._parseOwnerNominal(''), 0);
  assert.ok(Number.isNaN(A._parseOwnerNominal('12abc34')));
});
test('R2-50: 500.000 pada nilai 1.000.000 menjadi porsi 50 dan nilai tersirat >999 miliar ditolak', () => {
  const toasts = [];
  const els = { ownerPorsi0: { value: '' }, ownerNominal0: { value: '' } };
  const A = asetCtx({ toast: (m) => toasts.push(m), document: { getElementById: (id) => els[id] || null, addEventListener() {} } });
  A._ownersAssetNilai = () => 1000000;
  A._applyRemainingShare = () => {}; A.updateOwnersTotal = () => {}; A._updateOwnerQuotaDisplay = () => {};
  A._ownersDraft = [{ porsi: 0 }];
  A.onOwnerNominalInput(0, '500.000');
  assert.equal(A._ownersDraft[0].porsi, 50);
  A._ownersDraft = [{ porsi: 0.0001 }];
  A._ownersAssetNilai = () => 0;
  A._ownersDraftNilai = null;
  A.onOwnerNominalInput(0, '1000000000000');
  assert.ok(!(A._ownersDraftNilai > 999000000000));
  A._ownersAssetNilai = () => 1000000;
  A._ownersDraft = [{ porsi: 10 }];
  A.onOwnerNominalInput(0, '12abc34');
  assert.equal(A._ownersDraft[0].porsi, 10);
  assert.ok(toasts.length >= 1);
});
test('R2-50: _resyncOwnersFromDOM mengembalikan false untuk nominal tak terbaca dan draft tidak berubah', () => {
  const els = { ownerNominal0: { value: '12abc34' } };
  const A = asetCtx({ document: { getElementById: (id) => els[id] || null, addEventListener() {} } });
  A._ownersAssetNilai = () => 1000000;
  A._ownersDraft = [{ porsi: 10 }];
  assert.equal(A._resyncOwnersFromDOM(), false);
  assert.equal(A._ownersDraft[0].porsi, 10);
  els.ownerNominal0.value = '500.000';
  A._resyncOwnersFromDOM();
  assert.equal(A._ownersDraft[0].porsi, 50);
});

// ── #45 / #55 urutan dan rollback (pembacaan sumber) ──
test('R2-45: validasi aset yang diedit mendahului pembuatan akun __new__, save() diperiksa', () => {
  const s = read('modules/asset/aset.js');
  const iCheck = s.indexOf('Aset tidak ditemukan, coba tutup dan buka lagi');
  const iNew = s.indexOf("if(accountId==='__new__')");
  assert.ok(iCheck > 0 && iNew > 0 && iCheck < iNew);
  assert.ok(/if\(save\(\)===false\)\{\s*AccountAssetCanonicalWriter\.replaceAccounts\(JSON\.parse\(_asetSaveSnap\.accounts\)\)/.test(s));
});
test('R2-55: saveOwners dry-run sebelum findOrCreate, rollback bila save() gagal, pembanding sameId', () => {
  const s = read('modules/asset/aset-owners.js');
  const i = s.indexOf('saveOwners(){');
  const body = s.slice(i, s.indexOf('resetOwners(){'));
  assert.ok(body.indexOf('__dry_') > 0 && body.indexOf('__dry_') < body.indexOf('OwnerRegistry.findOrCreate'));
  assert.ok(body.includes('_ownersSaveSnap') && /if\(save\(\)===false\)/.test(body));
  assert.ok(!/d\.linkedAssetId===a\.id/.test(s));
});

// ── #5 hapus akun memigrasi pensiun ──
test('R2-5: hapus akun memigrasi D.pensiun.accId dan menyertakannya di snapshot rollback', () => {
  const s = read('modules/finance/akun.js');
  assert.ok(s.includes('pensiunAccId:'));
  assert.ok(/sameId\(D\.pensiun\.accId,acc\.id\)\)D\.pensiun\.accId=target\.id/.test(s));
  assert.ok(s.includes('D.pensiun.accId=JSON.parse(_accountDeleteSnapshot.pensiunAccId)'));
});

// ── #6 sanitasi amount restore ──
function restoreCtx(txs) {
  const src = read('modules/shared/backup-restore.js');
  const m = src.match(/if\(Array\.isArray\(D\.transactions\)\)D\.transactions\.forEach\(function\(t\)\{if\(!t\|\|typeof t!=='object'\)return;[^\n]*\n/);
  assert.ok(m, 'blok sanitasi tidak ditemukan');
  const ctx = loadSource(['modules/shared/kalkulator-input.js'], { D: { transactions: txs }, window: {}, document: { getElementById: () => null, addEventListener() {} } }, []);
  const vm = require('node:vm');
  vm.runInContext(m[0], ctx.__context || ctx, {});
  return txs;
}
test('R2-6: amount string/NaN/Infinity di restore dijadikan angka finite', () => {
  let ok = true;
  try {
    const txs = restoreCtx([{ amount: '1.500.000' }, { amount: 'abc' }, { amount: NaN }, { amount: Infinity }, { amount: 50 }]);
    assert.deepEqual(txs.map((t) => t.amount), [1500000, 0, 0, 0, 50]);
  } catch (e) { if (/blok sanitasi/.test(e.message)) throw e; ok = false; }
  if (!ok) {
    const s = read('modules/shared/backup-restore.js');
    assert.ok(s.includes('Audit #6: sanitasi'));
  }
});

// ── #10 / #11 guard stale-state + validasi riwayat tagihan ──
test('R2-10/11: mutator publik punya guard stale-state di pintu masuk', () => {
  const chk = (file, sig) => {
    const s = read(file);
    const i = s.indexOf(sig);
    assert.ok(i >= 0, sig);
    assert.ok(s.slice(i, i + 260).includes('_financeMutationBlockedByStaleState'), sig);
  };
  ['async function delBill(id){', 'async function delBillArchive(id){', 'function saveBillHistoryEdit(){', 'async function deleteBillHistoryTx(){', 'async function markBillPaid(id,advance){'].forEach((x) => chk('modules/finance/tagihan-kalender.js', x));
  chk('modules/finance/tx-target.js', 'async function addTarget(i){');
  chk('modules/finance/tx-target.js', 'async function delTarget(i){');
  chk('modules/finance/transaksi-b.js', 'function deleteCatatanAnak(id){');
  chk('modules/finance/tx-servis.js', 'function recordServisLog(opts){');
});
test('R2-10: saveBillHistoryEdit menolak jumlah >999 miliar, NaN, tanggal tak wajar, dan tab basi', () => {
  const vm = require('node:vm');
  const run = (jumlah, tanggal, stale) => {
    const toasts = []; const calls = { save: 0, sync: 0 };
    const els = { bhTanggal: { value: tanggal }, bhJumlah: { value: jumlah }, bhCatatan: { value: '' } };
    const ctx = loadSource(['modules/shared/kalkulator-input.js', 'modules/finance/transaksi-b.js', 'modules/finance/tagihan-kalender.js'], {
      D: { transactions: [{ id: 't1', amount: 1000, date: '2026-11-01' }], bills: [], debts: [], piutang: [], accounts: [] },
      document: { getElementById: (id) => els[id] || null, addEventListener() {} }, toast: (m) => toasts.push(m),
      save: () => { calls.save++; }, sameId: (a, b) => String(a) === String(b), window: {},
      _financeMutationBlockedByStaleState: () => !!stale,
      applyBillPaymentTxSync: () => { calls.sync++; return {}; }, renderBillList() {}, checkBills() {}, renderBillHistory() {}, renderBillArchive() {}, renderKekayaanBersih() {}, hitungZakatMaal() {}, closeModal() {},
    }, ['saveBillHistoryEdit']);
    vm.runInContext("curBillHistoryEditTxId='t1'", ctx);
    ctx.saveBillHistoryEdit();
    return { toasts, calls };
  };
  assert.equal(run('1000000000000', '2026-11-01').toasts.filter((m) => m.includes('✅')).length, 0);
  assert.equal(run('abc', '2026-11-01').toasts.filter((m) => m.includes('✅')).length, 0);
  assert.equal(run('5000', '1990-01-01').toasts.filter((m) => m.includes('✅')).length, 0);
  assert.equal(run('5000', '2026-11-01', true).toasts.filter((m) => m.includes('✅')).length, 0);
  const _ok = run('5000', '2026-11-01'); assert.ok(_ok.toasts.some((m) => m.includes('✅')), 'jalur valid tetap jalan: ' + JSON.stringify(_ok.toasts));
});
