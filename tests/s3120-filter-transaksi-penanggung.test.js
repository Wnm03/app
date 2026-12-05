'use strict';
// tests/s3120-filter-transaksi-penanggung.test.js — S3120. Filter "Penanggung Pengeluaran"
// (Milik Sendiri / Dana Titipan / Pemilik lain (milik)); tanpa penanggung eksplisit = Milik Sendiri di daftar transaksi.
// Reuse resolveTxOwnerSplitForAccount()+resolveTxOwnerAssignment()+getOwnerSettlement(), 0 rumus baru.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(D) {
  return loadSource(
    [
      'modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/shared/owner-registry.js',
      'modules/asset/aset-owners.js', 'modules/asset/aset.js', 'modules/finance/filter-laporan.js',
    ],
    {
      D, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + n, uid: () => 1, sameId: (a, b) => String(a) === String(b),
      save: () => {}, toast: () => {}, todayStr: () => '2026-12-04',
    },
    ['txMatchesFilters', 'txPenanggungKind', 'txPenanggungOwnerId', 'MultiOwnerEngine', 'Aset'],
  );
}
function seedD(settlement) {
  return {
    accounts: [{ id: 'accPribadi' }, { id: 'accBersama' }],
    assets: [{
      id: 'as1', name: 'Rekening bersama', nilai: 1000, accountId: 'accBersama',
      owners: [
        { ownerId: 'SELF', porsi: 20, ownerName: 'Milik Sendiri', isSelf: true },
        { ownerId: 'adik1', porsi: 80, ownerName: 'Adik', isSelf: false },
      ],
      ownerSettlement: settlement || {},
    }],
    transactions: [],
  };
}
const exp = (extra) => Object.assign({ type: 'expense', category: 'Makan', accountId: 'accPribadi' }, extra || {});

test('akun tanpa pemilik lain -> pengeluaran = Milik Sendiri; income/transfer tidak punya penanggung', () => {
  const ctx = makeCtx(seedD());
  assert.equal(ctx.txPenanggungKind(exp()), 'self');
  assert.equal(ctx.txPenanggungKind({ type: 'income', accountId: 'accPribadi' }), null);
  assert.equal(ctx.txPenanggungKind({ type: 'transfer_out', accountId: 'accPribadi' }), null);
});

test('akun multi-pemilik: penanggung eksplisit -> titipan / milik_lain / self; tanpa penanggung / ID usang -> self (Milik Sendiri)', () => {
  const ctx = makeCtx(seedD());
  assert.equal(ctx.txPenanggungKind(exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' })), 'titipan');
  assert.equal(ctx.txPenanggungKind(exp({ accountId: 'accBersama', deductionOwnerId: 'SELF' })), 'self');
  assert.equal(ctx.txPenanggungKind(exp({ accountId: 'accBersama' })), 'self');
  assert.equal(ctx.txPenanggungKind(exp({ accountId: 'accBersama', deductionOwnerId: 'id_basi' })), 'self');
  const ctx2 = makeCtx(seedD({ adik1: 'milik' }));
  assert.equal(ctx2.txPenanggungKind(exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' })), 'milik_lain');
});

test('txMatchesFilters(): f.penanggung menyaring; "semua"/kosong tidak; non-pengeluaran ikut tersaring saat aktif', () => {
  const ctx = makeCtx(seedD());
  const tSelf = exp();
  const tTitip = exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' });
  const tNone = exp({ accountId: 'accBersama' });
  const tIn = { type: 'income', accountId: 'accPribadi' };
  assert.equal(ctx.txMatchesFilters(tSelf, { penanggung: 'self' }), true);
  assert.equal(ctx.txMatchesFilters(tTitip, { penanggung: 'self' }), false);
  assert.equal(ctx.txMatchesFilters(tTitip, { penanggung: 'titipan' }), true);
  assert.equal(ctx.txMatchesFilters(tNone, { penanggung: 'self' }), true);
  assert.equal(ctx.txMatchesFilters(tNone, { penanggung: 'none' }), false);
  assert.equal(ctx.txMatchesFilters(tNone, { penanggung: 'titipan' }), false);
  assert.equal(ctx.txMatchesFilters(tIn, { penanggung: 'self' }), false);
  [tSelf, tTitip, tNone, tIn].forEach((t) => {
    assert.equal(ctx.txMatchesFilters(t, { penanggung: 'semua' }), true);
    assert.equal(ctx.txMatchesFilters(t, {}), true);
  });
});

test('wiring: select kfPenanggung ada di index.html & app_production.html; terhubung ke reset/simpan/pulihkan/badge', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  for (const h of ['index.html', 'app_production.html']) {
    const html = read(h);
    assert.equal((html.match(/id="kfPenanggung"/g) || []).length, 1, h);
    assert.ok(!html.includes('<option value="none">❔'), h + ' opsi Belum ditentukan sudah dihapus');
    for (const v of ['semua', 'self', 'titipan', 'milik_lain']) assert.ok(html.includes('<option value="' + v + '"'), h + ' ' + v);
    assert.ok(html.includes('id="kfPenanggung" data-onchange="resetTxPageAndRender"'), h);
  }
  const src = read('modules/finance/filter-laporan.js');
  assert.equal((src.match(/penanggung:document\.getElementById\('kfPenanggung'\)/g) || []).length, 2, 'getKeuFilters + saveKeuFilterPrefs');
  assert.ok(src.includes("'kfSumber','kfPenanggung'"), 'reset');
  assert.ok(src.includes("prefs.penanggung||'semua'"), 'pulihkan');
  assert.ok(src.includes("'sumber','penanggung'"), 'panel terbuka bila filter aktif');
});

// S3121 — filter per pemilik tertentu ('o:<ownerId>') di select kfPenanggung.
test('S3121: txPenanggungOwnerId + f.penanggung="o:<id>" menyaring per pemilik; tanpa penanggung = SELF', () => {
  const ctx = makeCtx(seedD());
  const tSelf = exp();
  const tNone = exp({ accountId: 'accBersama' });
  const tAdik = exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' });
  const tIn = { type: 'income', accountId: 'accPribadi' };
  assert.equal(ctx.txPenanggungOwnerId(tSelf), 'SELF');
  assert.equal(ctx.txPenanggungOwnerId(tNone), 'SELF');
  assert.equal(ctx.txPenanggungOwnerId(tAdik), 'adik1');
  assert.equal(ctx.txPenanggungOwnerId(tIn), null);
  assert.equal(ctx.txMatchesFilters(tAdik, { penanggung: 'o:adik1' }), true);
  assert.equal(ctx.txMatchesFilters(tNone, { penanggung: 'o:adik1' }), false);
  assert.equal(ctx.txMatchesFilters(tSelf, { penanggung: 'o:adik1' }), false);
  assert.equal(ctx.txMatchesFilters(tNone, { penanggung: 'o:SELF' }), true);
  assert.equal(ctx.txMatchesFilters(tIn, { penanggung: 'o:adik1' }), false);
});

test('S3121: wiring populatePenanggungOwnerOptions dipanggil dari populateProyekFilters + pulihkan prefs', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/filter-laporan.js'), 'utf8');
  assert.ok(src.includes('function populatePenanggungOwnerOptions()'));
  assert.ok(/populatePenanggungOwnerOptions==='function'\)populatePenanggungOwnerOptions\(\);/.test(src), 'dipanggil dari populateProyekFilters');
  assert.ok(src.includes("OwnerRegistry.listAll()"));
});

test('S3121: pulihkan prefs penanggung usang (o:<id> hilang / "none") -> "semua" & prefs dinormalkan', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/filter-laporan.js'), 'utf8');
  assert.ok(src.includes("if(_penEl.value!==(prefs.penanggung||'semua')){_penEl.value='semua';prefs.penanggung='semua';}"));
  // perilaku: select tanpa opsi yang cocok -> value '' -> dinormalkan
  const sel = { value: '', options: [{ value: 'semua' }, { value: 'self' }] };
  const prefs = { penanggung: 'o:hilang' };
  sel.value = [...sel.options].some((o) => o.value === prefs.penanggung) ? prefs.penanggung : '';
  if (sel.value !== (prefs.penanggung || 'semua')) { sel.value = 'semua'; prefs.penanggung = 'semua'; }
  assert.equal(sel.value, 'semua');
  assert.equal(prefs.penanggung, 'semua');
});

test('S3121: txPenanggungBadgeHtml — chip hanya utk penanggung pemilik lain (titipan/milik); self & income kosong; nama di-escape', () => {
  const ctx = makeCtx(seedD());
  assert.equal(ctx.txPenanggungBadgeHtml(exp()), '');
  assert.equal(ctx.txPenanggungBadgeHtml(exp({ accountId: 'accBersama' })), '');
  assert.equal(ctx.txPenanggungBadgeHtml({ type: 'income', accountId: 'accBersama' }), '');
  const titip = ctx.txPenanggungBadgeHtml(exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' }));
  assert.ok(titip.includes('acc-chip') && titip.includes('Titipan') && titip.includes('Adik'), titip);
  const ctx2 = makeCtx(seedD({ adik1: 'milik' }));
  const milik = ctx2.txPenanggungBadgeHtml(exp({ accountId: 'accBersama', deductionOwnerId: 'adik1' }));
  assert.ok(milik.includes('✅') && !milik.includes('Titipan'), milik);
});

test('S3121: txHTML & txTableRowHTML memanggil txPenanggungBadgeHtml (guard typeof)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/tx-list-cashflow.js'), 'utf8');
  assert.equal((src.match(/typeof txPenanggungBadgeHtml==='function'\?txPenanggungBadgeHtml\(t\)/g) || []).length, 2);
});

// S3124 — ringkasan hasil filter Penanggung.
test('S3124: penanggungSummaryText — hanya saat filter penanggung aktif; hitung & total pengeluaran terfilter', () => {
  const ctx = makeCtx(seedD());
  ctx.fmt = (n) => 'Rp' + n;
  const list = [{ amount: 100 }, { amount: 250 }];
  assert.equal(ctx.penanggungSummaryText(list, { penanggung: 'semua' }, 'x'), '');
  assert.equal(ctx.penanggungSummaryText(list, {}, 'x'), '');
  const t = ctx.penanggungSummaryText(list, { penanggung: 'titipan' }, 'Dana Titipan');
  assert.ok(t.includes('Dana Titipan') && t.includes('2 pengeluaran') && t.includes('350'), t);
});

test('S3124: ringkasan penanggung terpasang di render daftar Uang (modules-render-b.js)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modules-render-b.js'), 'utf8');
  assert.ok(src.includes("typeof updatePenanggungSummary==='function')updatePenanggungSummary(sorted,kf)"));
});
