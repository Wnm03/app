'use strict';
// S3279: Buku Utang/Piutang — seksi wajib vs titipan, kelompok per kreditur, riwayat edit/koreksi/lunas/hapus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

function load(D, extra) {
  const ctx = Object.assign({ D, console, Date, Math, JSON, String, Number, Array, Object,
    escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), todayStr: () => '2026-12-12' }, extra || {});
  ctx.window = ctx; vm.createContext(ctx);
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/debt-ledger.js'), 'utf8');
  vm.runInContext(src + '\nthis.DebtLedger=DebtLedger;', ctx);
  return ctx;
}
const owners = [{ id: '1786280552108', name: 'renov' }];
const pinjam = (id, tgl, nilai, extra) => Object.assign({ id, name: 'Pinjam Dana Titipan: renov', nilai, tanggal: tgl, lunas: false, autoTxId: id - 1, autoTitipanOwnerId: '1786280552108' }, extra || {});

test('klasifikasi: titipan, bagi hasil, wajib', () => {
  const { DebtLedger: L } = load({ debts: [] });
  assert.equal(L.classify('debt', { linkedInvestmentId: 1 }), 'titipan');
  assert.equal(L.classify('debt', { linkedAssetId: 1 }), 'titipan');
  assert.equal(L.classify('debt', { linkedAccountId: 'a' }), 'titipan');
  assert.equal(L.classify('debt', { renovBagiProjectId: 5 }), 'bagihasil');
  assert.equal(L.classify('debt', pinjam(2, '2026-09-02', 1)), 'wajib');
  assert.equal(L.classify('debt', { name: 'istri' }), 'wajib');
  assert.equal(L.classify('piutang', { autoTitipanOwnerId: 'x' }), 'talangan');
  assert.equal(L.classify('piutang', { name: 'istri' }), 'tagih');
});

test('3 pinjaman renov jadi 1 kartu; titipan renov terpisah; 1 baris tetap baris biasa', () => {
  const debts = [
    pinjam(11, '2026-09-02', 377247), pinjam(13, '2026-09-08', 50000), pinjam(15, '2026-12-06', 271326, { autoTxId: undefined }),
    { id: 21, name: 'renov', nilai: 200000, linkedInvestmentId: 9, linkedOwnerId: '1786280552108' },
    { id: 22, name: 'renov', nilai: 170000, linkedInvestmentId: 8, linkedOwnerId: '1786280552108' },
    { id: 31, name: 'istri', nilai: 350000 }
  ];
  const ctx = load({ debts }, { OwnerRegistry: { listAll: () => owners } });
  const html = ctx.DebtLedger.compose('debt', debts, debts.map((d) => '<row' + d.id + '/>'), { valueOf: (d) => d.nilai });
  assert.equal((html.match(/<details/g) || []).length, 2, 'wajib renov (3x) + titipan renov (2x)');
  assert.match(html, /3× pinjaman/); assert.match(html, /2× titipan/);
  assert.match(html, /Rp698573/, 'sisa 377247+50000+271326');
  assert.match(html, /Wajib dibayar/); assert.match(html, /Titipan — bukan kewajiban/);
  assert.ok(html.indexOf('<row31/>') > 0 && html.indexOf('<row31/>') < html.indexOf('Titipan — bukan'), 'istri (1 baris) tetap baris biasa di seksi wajib');
});

test('riwayat: awal, edit nilai manual, koreksi otomatis, lunas, buka kembali, hapus', () => {
  const D = { debts: [{ id: 1, name: 'renov', nilai: 100, tanggal: '2026-09-01', lunas: false }, { id: 2, name: 'renov', nilai: 50, tanggal: '2026-09-05', lunas: false, autoTxId: 77 }], piutang: [] };
  const { DebtLedger: L } = load(D);
  assert.equal(L.sync(), true);
  assert.equal(D.debts[0].riwayat[0].k, 'AWAL');
  assert.equal(L.sync(), false, 'idempoten bila tidak ada perubahan');
  D.debts[0].nilai = 120; L.sync();
  D.debts[1].nilai = 60; L.sync();
  D.debts[0].lunas = true; L.sync();
  D.debts[0].lunas = false; L.sync();
  const k0 = D.debts[0].riwayat.map((e) => e.k + (e.auto ? '*' : ''));
  assert.equal(JSON.stringify(k0), JSON.stringify(['AWAL', 'NILAI', 'LUNAS', 'BUKA']));
  assert.equal(D.debts[1].riwayat[1].auto, true, 'baris terhubung transaksi = koreksi otomatis');
  assert.match(L.eventText(D.debts[0].riwayat[1]), /Edit nilai Rp100 → Rp120/);
  assert.match(L.eventText(D.debts[1].riwayat[1]), /Koreksi otomatis/);
  const gone = D.debts.splice(1, 1);
  assert.equal(L.noteRemoved('debts', gone), 1);
  assert.equal(D.debts[0].riwayat.at(-1).k, 'HAPUS');
  const tl = L.groupTimeline(D.debts);
  assert.ok(tl.length >= 5);
});

test('riwayat dibatasi 200 event & AWAL dipertahankan', () => {
  const D = { debts: [{ id: 1, name: 'x', nilai: 1, tanggal: '2026-01-01' }], piutang: [] };
  const { DebtLedger: L } = load(D);
  L.sync();
  for (let i = 2; i < 400; i++) { D.debts[0].nilai = i; L.sync(); }
  assert.equal(D.debts[0].riwayat.length, 200);
  assert.equal(D.debts[0].riwayat[0].k, 'AWAL');
});

test('writer kanonik menitipkan jejak hapus ke baris saudara; tanpa DebtLedger tetap jalan', () => {
  const D = { debts: [{ id: 1, name: 'renov', nilai: 1 }, { id: 2, name: 'renov', nilai: 2 }], piutang: [] };
  const ctx = load(D);
  const wsrc = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/bill-debt-piutang-canonical-writer.js'), 'utf8');
  vm.runInContext(wsrc + '\nthis.W=BillDebtPiutangCanonicalWriter;', ctx);
  assert.equal(ctx.W.removeById('debts', 2), 1);
  assert.equal(D.debts[0].riwayat.at(-1).k, 'HAPUS');
  const D2 = { debts: [{ id: 1, name: 'a', nilai: 1 }], piutang: [] };
  const c2 = { D: D2, console }; c2.window = c2; vm.createContext(c2);
  vm.runInContext(wsrc + '\nthis.W=BillDebtPiutangCanonicalWriter;', c2);
  assert.equal(c2.W.removeById('debts', 1), 1);
});

test('fixture dari backup nyata: wajib = istri + 3 pinjaman renov, titipan terpisah', () => {
  const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'helpers', 's3279-utang-fixture.json'), 'utf8'));
  const ctx = load(B, { OwnerRegistry: { listAll: () => B.ownerRegistry } });
  const L = ctx.DebtLedger;
  const sum = (c) => B.debts.filter((d) => L.classify('debt', d) === c && !d.lunas).reduce((s, d) => s + d.nilai, 0);
  assert.equal(sum('wajib'), 1048573);
  assert.equal(sum('titipan'), 21269590);
  const html = L.compose('debt', B.debts, B.debts.map((d) => '<r/>'), { valueOf: (d) => d.nilai });
  assert.match(html, /3× pinjaman/); assert.match(html, /2× titipan/);
});

test('UI Debt.renderList & Piutang.renderList memakai seksi + kartu kelompok (fixture dari backup nyata)', () => {
  const { loadSource } = require('./helpers/loadSource');
  const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'helpers', 's3279-utang-fixture.json'), 'utf8'));
  const els = { debtList: { innerHTML: '' }, debtTotalVal: { textContent: '' }, debtCicilanVal: { textContent: '' }, piutangList: { innerHTML: '' } };
  const ctx = loadSource(['modules/finance/piutang-utang.js', 'modules/finance/debt-ledger.js'], {
    D: B, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), fmtFull: (n) => 'Rp' + Math.round(n || 0),
    save: () => {}, sameId: (a, b) => String(a) === String(b), todayStr: () => '2026-12-12',
    document: { getElementById: (id) => els[id] || null, querySelector: () => null, querySelectorAll: () => [] },
    OwnerRegistry: { listAll: () => B.ownerRegistry }, DebtStrategy: { render: () => {} }
  }, ['Debt', 'Piutang', 'DebtLedger']);
  ctx.Debt.renderList();
  const h = els.debtList.innerHTML;
  assert.match(h, /Wajib dibayar/); assert.match(h, /Titipan — bukan kewajiban/); assert.match(h, /Bagi hasil proyek/);
  assert.match(h, /3× pinjaman/); assert.match(h, /Riwayat lengkap/);
  assert.ok(h.indexOf('Wajib dibayar') < h.indexOf('Titipan — bukan'));
  ctx.Piutang.renderList();
  const p = els.piutangList.innerHTML;
  assert.match(p, /Tagihan ke orang/); assert.match(p, /Talangan Dana Titipan/); assert.match(p, /5× piutang/);
});

test('event CATATAN: bila hanya ditambah, tampilkan bagian tambahannya', () => {
  const D = { debts: [{ id: 1, name: 'x', nilai: 1, tanggal: '2026-01-01', catatan: 'awal' }], piutang: [] };
  const { DebtLedger: L } = load(D);
  L.sync();
  D.debts[0].catatan = 'awal | Dikoreksi 12-12-2026: A -> B'; L.sync();
  assert.equal(D.debts[0].riwayat.at(-1).ke, '+ Dikoreksi 12-12-2026: A -> B');
  D.debts[0].catatan = 'diganti total'; L.sync();
  assert.equal(D.debts[0].riwayat.at(-1).ke, 'diganti total');
});
