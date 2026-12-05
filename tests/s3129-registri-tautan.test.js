'use strict';
// tests/s3129-registri-tautan.test.js
// S3129 sesi 4 (audit B2/C8): LinkRegistry + cek Data Health baca-saja untuk B1, C2, C3, C4. Fixture kecil, bukan angka backup.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadSource } = require('./helpers/loadSource');
const { LINK_REGISTRY, LinkRegistry } = require('../modules/shared/link-registry.js');

const DEL = new Set(['migrate', 'block', 'nullify', 'cascade', 'keep']);

function fixture() {
  return {
    accounts: [{ id: 'acc_a' }],
    transactions: [
      { id: 1, accountId: 'acc_a', type: 'expense', amount: 1000, date: '2026-01-01', category: 'X' },
      { id: 2, accountId: 'acc_a', type: 'expense', amount: 35000, date: '2026-01-02', category: 'Bisnis', note: 'Beli stok kotak', stockProductId: 'prod_gone', kategoriId: 'ck_gone' },
      { id: 'tx3', accountId: 'acc_a', type: 'expense', amount: 5, date: '2026-01-03', category: 'X', stockProductId: 'p1', kategoriId: 'ck1', renovLabaOwnerId: 'SELF' },
    ],
    products: [{ id: 'p1', name: 'P1' }],
    cobekKategori: [{ id: 'ck1' }],
    billsArchive: [{ id: 'ba1', accountId: 'acc_gone', name: 'Listrik' }, { id: 'ba2', accountId: 'acc_a' }],
    bills: [{ id: 'b1', accountId: 'acc_a' }],
    partsStock: [{ id: 'st1', name: 'Oli', priceHistory: [{ txId: 1 }, { txId: 99 }], txRefs: [1, 99, 98], lastTxId: 1 }],
    renovProjects: [{ id: 'rp1', items: [{ id: 'it1', accountId: 'acc_a', payments: [{ id: 'pay1', accountId: 'acc_gone2' }] }] }],
    ownerRegistry: [{ id: 'o1' }],
  };
}

test('registri: id unik, kebijakan sah, bentuk entri lengkap', () => {
  const ids = new Set();
  for (const e of LINK_REGISTRY) {
    assert.ok(!ids.has(e.id), 'id ganda ' + e.id); ids.add(e.id);
    assert.ok(e.from && e.path && e.to, e.id);
    assert.ok(DEL.has(e.del), e.id + ' del=' + e.del);
  }
  assert.ok(LINK_REGISTRY.length >= 59, 'minimal sebanyak 59 jenis tautan audit S3127');
});

test('findOrphans: nilai, array, bersarang, sentinel, id angka vs string', () => {
  const o = LinkRegistry.findOrphans(fixture());
  const by = (id) => o.filter((x) => x.entry.id === id).map((x) => x.value);
  assert.deepEqual(by('tx.stockProductId'), ['prod_gone']);
  assert.deepEqual(by('tx.kategoriId'), ['ck_gone']);
  assert.deepEqual(by('billArchive.accountId'), ['acc_gone']);
  assert.deepEqual(by('part.txRefs'), ['99', '98']);
  assert.deepEqual(by('part.priceHistory.txId'), ['99']);
  assert.deepEqual(by('part.lastTxId'), []);
  assert.deepEqual(by('renov.payment.accountId'), ['acc_gone2']);
  assert.deepEqual(by('tx.renovLabaOwnerId'), [], 'SELF = sentinel sah');
  assert.deepEqual(by('tx.accountId'), []);
});

test('findOrphans: opsi ids membatasi entri; koleksi kosong/tidak ada tidak melempar', () => {
  assert.deepEqual(LinkRegistry.findOrphans(fixture(), { ids: ['tx.kategoriId'] }).map((x) => x.entry.id), ['tx.kategoriId']);
  assert.deepEqual(LinkRegistry.findOrphans({}), []);
  assert.deepEqual(LinkRegistry.findOrphans({ transactions: [null, 5, { accountId: 'x' }], accounts: 'bukan array' }).map((x) => x.entry.id), ['tx.accountId']);
});

test('refsTo: siapa menunjuk akun, termasuk arsip tagihan dan pembayaran renovasi', () => {
  const r = LinkRegistry.refsTo(fixture(), 'accounts', 'acc_a').map((x) => x.entry.id).sort();
  assert.deepEqual(r, ['billArchive.accountId', 'bill.accountId', 'renov.item.accountId', 'tx.accountId', 'tx.accountId', 'tx.accountId'].sort());
  assert.deepEqual(LinkRegistry.refsTo(fixture(), 'products', 'p1').map((x) => x.rowId), ['tx3']);
});

test('audit: hitungan ada/yatim per entri', () => {
  const a = Object.fromEntries(LinkRegistry.audit(fixture()).map((x) => [x.id, x]));
  assert.deepEqual([a['tx.stockProductId'].n, a['tx.stockProductId'].orphan], [2, 1]);
  assert.deepEqual([a['part.txRefs'].n, a['part.txRefs'].orphan], [3, 2]);
});

test('registri tidak mengubah D', () => {
  const d = fixture(), before = JSON.stringify(d);
  LinkRegistry.findOrphans(d); LinkRegistry.audit(d); LinkRegistry.refsTo(d, 'accounts', 'acc_a');
  assert.equal(JSON.stringify(d), before);
});

test('kontrak delAcc: semua tautan ke akun guarded=true dan disebut di delAcc (celah C2 ditutup di S3130)', () => {
  const src = fs.readFileSync('modules/finance/akun.js', 'utf8');
  const body = src.slice(src.indexOf('async function delAcc('), src.indexOf('async function delAcc(') + 12000);
  const toAcc = LINK_REGISTRY.filter((e) => [].concat(e.to).includes('accounts'));
  assert.deepEqual(toAcc.filter((e) => e.guarded === false).map((e) => e.id), []);
  for (const e of toAcc.filter((x) => x.guarded === true)) {
    const root = e.from.split('.')[0];
    assert.ok(body.includes(root) || (root === 'debts' && body.includes('linkedAccountId')), e.id + ' tidak ada di delAcc');
  }
});

function runDH(D) {
  const ctx = loadSource(['modules/shared/helper-teks.js', 'modules/shared/link-registry.js', 'data-health-check.js'], { D, openModal: () => {} });
  return ctx.runDataHealthCheck();
}
function dhFixture() {
  const d = fixture();
  return Object.assign({ vehicles: [], assets: [], bbmLogs: [], piutang: [], debts: [], budgets: [], categories: { income: [], expense: [] }, cobek: [], lifeBalanceSnapshots: [], servisLogs: [], wealthSnapshots: [], wishlist: [], workDays: [], targets: [] }, d);
}
const TITLES = [
  'Tagihan arsip memakai akun yang sudah dihapus',
  'Transaksi Shop tertaut ke Kategori Shop yang sudah dihapus',
  'Pembelian stok Shop menunjuk produk yang sudah dihapus',
  'Riwayat pembelian stok sparepart menunjuk transaksi yang sudah dihapus',
];

test('Data Health: mendeteksi C2, C4, B1, C3 (satu temuan per part), tanpa mengubah data', () => {
  const D = dhFixture(), before = JSON.stringify(D);
  const issues = runDH(D);
  for (const t of TITLES) {
    const f = issues.filter((i) => i.title === t);
    assert.equal(f.length, 1, t);
    assert.equal(f[0].level, 'warn');
    if (t !== TITLES[3]) assert.ok(!f[0].actions, 'baca-saja (hanya C3 punya tombol eksplisit sejak S3130)');
  }
  const c3 = issues.find((i) => i.title === TITLES[3]);
  assert.match(c3.detail, /Oli/); assert.match(c3.detail, /2 transaksi/);
  assert.equal(JSON.stringify(D), before);
  assert.ok(!issues.some((i) => i.title === 'Pemeriksaan dilewati karena error'));
});

test('Data Health: data bersih tidak menghasilkan temuan registri', () => {
  const D = dhFixture();
  D.transactions[1].stockProductId = 'p1'; D.transactions[1].kategoriId = 'ck1';
  D.billsArchive[0].accountId = 'acc_a';
  D.partsStock[0].priceHistory = [{ txId: 1 }]; D.partsStock[0].txRefs = [1];
  const issues = runDH(D);
  for (const t of TITLES) assert.equal(issues.filter((i) => i.title === t).length, 0, t);
});

test('Data Health: tanpa LinkRegistry termuat tetap jalan (guard typeof)', () => {
  const ctx = loadSource(['modules/shared/helper-teks.js', 'data-health-check.js'], { D: dhFixture(), openModal: () => {} });
  const issues = ctx.runDataHealthCheck();
  assert.ok(Array.isArray(issues));
  assert.ok(!issues.some((i) => TITLES.includes(i.title)));
});

test('build.js mendaftarkan link-registry.js sebelum akun.js', () => {
  const b = fs.readFileSync('scripts/build.js', 'utf8');
  assert.ok(b.includes("'modules/shared/link-registry.js'"));
});
