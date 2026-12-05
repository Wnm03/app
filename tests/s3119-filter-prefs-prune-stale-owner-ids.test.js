'use strict';
// tests/s3119-filter-prefs-prune-stale-owner-ids.test.js — S3119. Bug nyata (screenshot
// tab Aset > Investasi): semua checkbox Filter Pemilik kosong tapi daftar menampilkan
// "Menampilkan: 0 dari 13 holding". Akar masalah: filter tersimpan di localStorage
// (FilterPrefsStore.loadOnce) memuat ID pemilik yang sudah tidak punya checkbox
// (pemilik dihapus/di-merge/ID lama) -> filterOwnerIds terisi tapi tak terlihat, semua
// holding ditolak _holdingMatchesFilter(). Fix: FilterPrefsStore.pruneStale() dipanggil
// konsumer (InvestmentListUI, Aset, DanaTitipanPortfolioPresenter) sebelum filter dipakai.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

function makeMockLocalStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, val) { store.set(key, String(val)); },
    removeItem(key) { store.delete(key); },
    _store: store,
  };
}

function makeStatefulDom() {
  const registry = new Map();
  function makeElement(id) {
    return {
      id, value: '', textContent: '', innerHTML: '',
      classList: { _set: new Set(), toggle(c, f) { const on = f !== undefined ? f : !this._set.has(c); if (on) this._set.add(c); else this._set.delete(c); return on; }, contains(c) { return this._set.has(c); } },
      insertAdjacentElement(_p, node) { if (node && node.id) registry.set(node.id, node); },
      insertAdjacentHTML() {},
    };
  }
  return {
    getElementById(id) { if (!registry.has(id)) registry.set(id, makeElement(id)); return registry.get(id); },
    createElement() { return makeElement(undefined); },
    _registry: registry,
  };
}

// --- FilterPrefsStore.pruneStale() (terisolasi) --------------------------------------

function storeCtx(ls) {
  return loadSource(['modules/shared/filter-prefs-store.js'], ls ? { localStorage: ls } : {}, ['FilterPrefsStore']);
}
function fakeTarget(ids, settlement) {
  return { filterOwnerIds: ids.slice(), filterSettlement: settlement || '', _filterPrefsLoaded: true, _filterStorageKey: 'fakePrefs' };
}

test('pruneStale() membuang ID yang tidak ada di validIds & menyimpan ulang ke localStorage', () => {
  const ls = makeMockLocalStorage();
  const { FilterPrefsStore } = storeCtx(ls);
  const t = fakeTarget(['a', 'GONE'], 'milik');
  assert.equal(FilterPrefsStore.pruneStale(t, ['a', 'b']), true);
  assert.deepEqual(Array.from(t.filterOwnerIds), ['a']);
  assert.equal(t.filterSettlement, 'milik', 'status tetap kalau masih ada pemilik terpilih');
  assert.deepEqual(JSON.parse(ls.getItem('fakePrefs')).filterOwnerIds, ['a']);
});

test('pruneStale() mengosongkan filterSettlement kalau semua ID usang', () => {
  const ls = makeMockLocalStorage();
  const { FilterPrefsStore } = storeCtx(ls);
  const t = fakeTarget(['GONE1', 'GONE2'], 'titipan');
  assert.equal(FilterPrefsStore.pruneStale(t, ['a']), true);
  assert.deepEqual(Array.from(t.filterOwnerIds), []);
  assert.equal(t.filterSettlement, '');
  const saved = JSON.parse(ls.getItem('fakePrefs'));
  assert.deepEqual(saved.filterOwnerIds, []);
  assert.equal(saved.filterSettlement, '');
});

test('pruneStale() no-op (false, tidak menulis storage) kalau semua ID masih valid / filter kosong / target null', () => {
  const ls = makeMockLocalStorage();
  const { FilterPrefsStore } = storeCtx(ls);
  const t = fakeTarget(['a']);
  assert.equal(FilterPrefsStore.pruneStale(t, ['a', 'b']), false);
  assert.equal(ls.getItem('fakePrefs'), null);
  assert.equal(FilterPrefsStore.pruneStale(fakeTarget([]), ['a']), false);
  assert.equal(FilterPrefsStore.pruneStale(null, ['a']), false);
});

test('pruneStale() membandingkan ID sebagai string (angka vs string) & tidak melempar tanpa localStorage', () => {
  const { FilterPrefsStore } = storeCtx(null);
  const t = fakeTarget(['1786280552108']);
  assert.equal(FilterPrefsStore.pruneStale(t, [1786280552108]), false);
  assert.doesNotThrow(() => FilterPrefsStore.pruneStale(fakeTarget(['x']), []));
});

// --- InvestmentListUI: skenario screenshot --------------------------------------------

function investCtx(D, dom, ls) {
  return loadSource(
    [
      'modules/shared/ownership-engine.js',
      'modules/shared/multi-owner-engine.js',
      'modules/asset/investasi.js',
      'modules/shared/filter-prefs-store.js',
      'modules/asset/investasi-list-view.js',
    ],
    {
      D, document: dom, localStorage: ls,
      escapeHtml: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
      fmt: (n) => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'),
      uid: () => 'inv_' + Math.random().toString(36).slice(2),
      save: () => {}, toast: () => {},
    },
    ['Investment', 'InvestmentListUI', 'MultiOwnerEngine'],
  );
}
function seed(ctx) {
  const a = ctx.Investment.addHolding({ name: 'Schorder', type: 'Reksa Dana', unit: 10, avgPrice: 1000 });
  ctx.Investment.setOwners(a.id, [{ ownerId: 'renov', porsi: 100, ownerName: 'renov', isSelf: false }]);
  const b = ctx.Investment.addHolding({ name: 'Emas', type: 'Emas', unit: 5, avgPrice: 1000 });
  ctx.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 1000 });
  return { a, b };
}

test('InvestmentListUI.render(): filter tersimpan berisi ID usang TIDAK lagi menyembunyikan semua holding', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [] };
  const dom = makeStatefulDom();
  const ls = makeMockLocalStorage({ investmentListFilterPrefs: JSON.stringify({ filterOwnerIds: ['1788068254744'], filterSettlement: 'milik' }) });
  const ctx = investCtx(D, dom, ls);
  seed(ctx);

  ctx.InvestmentListUI.render();

  assert.deepEqual(Array.from(ctx.InvestmentListUI.filterOwnerIds), []);
  assert.equal(ctx.InvestmentListUI.filterSettlement, '');
  const html = dom.getElementById('investmentHoldingList').innerHTML;
  assert.ok(!html.includes('Tidak ada holding yang cocok dengan filter ini'), 'tidak boleh kosong karena filter siluman');
  assert.ok(html.includes('Schorder') && html.includes('BTC'));
  assert.deepEqual(JSON.parse(ls.getItem('investmentListFilterPrefs')).filterOwnerIds, [], 'storage ikut dibersihkan');
  assert.equal(dom.getElementById('investSummaryFilterNote').textContent, '');
});

test('InvestmentListUI.render(): pilihan sah (pemilik masih ada) tetap dipertahankan, hanya ID usang dibuang', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [] };
  const dom = makeStatefulDom();
  const ls = makeMockLocalStorage({ investmentListFilterPrefs: JSON.stringify({ filterOwnerIds: ['renov', 'GONE'], filterSettlement: '' }) });
  const ctx = investCtx(D, dom, ls);
  seed(ctx);

  ctx.InvestmentListUI.render();

  assert.deepEqual(Array.from(ctx.InvestmentListUI.filterOwnerIds), ['renov']);
  const html = dom.getElementById('investmentHoldingList').innerHTML;
  assert.ok(html.includes('Schorder'));
  assert.ok(!html.includes('BTC'), 'filter renov yang sah tetap menyaring');
  assert.match(dom.getElementById('investSummaryFilterNote').textContent, /^Menampilkan: 1 dari 3 holding/);
});

test('InvestmentListUI: holding kosong (data belum termuat) TIDAK menghapus filter tersimpan', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [] };
  const dom = makeStatefulDom();
  const ls = makeMockLocalStorage({ investmentListFilterPrefs: JSON.stringify({ filterOwnerIds: ['renov'], filterSettlement: '' }) });
  const ctx = investCtx(D, dom, ls);
  ctx.InvestmentListUI.render();
  assert.deepEqual(Array.from(ctx.InvestmentListUI.filterOwnerIds), ['renov']);
});

test('InvestmentListUI: holding ada tapi tanpa pemilik non-SELF -> filter usang dibersihkan (bar tersembunyi, tak ada jalan keluar lain)', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [] };
  const dom = makeStatefulDom();
  const ls = makeMockLocalStorage({ investmentListFilterPrefs: JSON.stringify({ filterOwnerIds: ['GONE'], filterSettlement: 'titipan' }) });
  const ctx = investCtx(D, dom, ls);
  ctx.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 1000 });
  ctx.InvestmentListUI.render();
  assert.deepEqual(Array.from(ctx.InvestmentListUI.filterOwnerIds), []);
  assert.ok(dom.getElementById('investmentHoldingList').innerHTML.includes('BTC'));
});

// --- Aset & Dana Titipan: wiring + perilaku langsung -----------------------------------

test('Aset._pruneStaleFilter(): buang ID usang berdasarkan pemilik aset non-SELF; lewati list kosong', () => {
  const ls = makeMockLocalStorage();
  const ctx = loadSource(
    ['modules/shared/filter-prefs-store.js', 'modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/shared/owner-registry.js', 'modules/asset/aset-owners.js', 'modules/asset/aset.js'],
    { D: { assets: [] }, localStorage: ls, escapeHtml: (s) => String(s), uid: () => 1, sameId: (a, b) => String(a) === String(b), save: () => {}, toast: () => {}, todayStr: () => '2026-12-04' },
    ['MultiOwnerEngine', 'Aset'],
  );
  ctx.Aset.filterOwnerIds = ['istri', 'GONE'];
  ctx.Aset.filterSettlement = 'milik';
  assert.equal(ctx.Aset._pruneStaleFilter([]), false, 'list kosong = data belum termuat, jangan hapus');
  assert.deepEqual(Array.from(ctx.Aset.filterOwnerIds), ['istri', 'GONE']);
  const asetIstri = { id: 1, name: 'Emas', owners: [{ ownerId: 'istri', porsi: 100, ownerName: 'Istri', isSelf: false }] };
  assert.equal(ctx.Aset._pruneStaleFilter([asetIstri]), true);
  assert.deepEqual(Array.from(ctx.Aset.filterOwnerIds), ['istri']);
  assert.equal(ctx.Aset.filterSettlement, 'milik');
});

test('DanaTitipanPortfolioPresenter._pruneStaleFilter(): buang ID usang dari projection.owners', () => {
  const ls = makeMockLocalStorage();
  const ctx = loadSource(
    [
      'modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js', 'modules/asset/aset-owners.js',
      'modules/shared/filter-prefs-store.js', 'modules/asset/aset.js', 'modules/finance/dana-titipan-aggregation-api.js',
      'modules/finance/dana-titipan-commitment-return-api.js', 'modules/finance/dana-titipan-portfolio-render.js',
    ],
    { D: { assets: [], investments: [], investmentTx: [], debts: [], accounts: [], tx: [] }, localStorage: ls, escapeHtml: (s) => String(s), uid: () => 1, sameId: (a, b) => String(a) === String(b), save: () => {}, toast: () => {}, todayStr: () => '2026-12-04', fmt: (n) => String(n) },
    ['DanaTitipanPortfolioPresenter'],
  );
  const P = ctx.DanaTitipanPortfolioPresenter;
  P.filterOwnerIds = ['o1', 'GONE'];
  P.filterSettlement = 'titipan';
  assert.equal(P._pruneStaleFilter([]), false);
  assert.equal(P._pruneStaleFilter([{ ownerId: 'o1' }, { ownerId: 'o2' }]), true);
  assert.deepEqual(Array.from(P.filterOwnerIds), ['o1']);
  assert.equal(P.filterSettlement, 'titipan');
});

test('wiring source: ketiga konsumer memanggil _pruneStaleFilter sebelum filter bar/predicate', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const inv = read('modules/asset/investasi-list-view.js');
  assert.ok(inv.indexOf('InvestmentListUI._pruneStaleFilter(allHoldings)') < inv.indexOf('InvestmentListUI._renderFilterBar(allHoldings)'));
  const aset = read('modules/asset/aset.js');
  assert.ok(aset.indexOf('Aset._pruneStaleFilter((D.assets||[])') < aset.indexOf('Aset._renderFilterBar(list)'));
  const dt = read('modules/finance/dana-titipan-portfolio-render.js');
  assert.ok(dt.indexOf('DanaTitipanPortfolioPresenter._pruneStaleFilter(projection.owners)') < dt.indexOf('this._renderFilterBar(projection.owners)'));
});

test('Aset._renderFilterBar(): pemilik terpilih yang tersembunyi dari `list` (filter tipe) tetap punya checkbox tercentang', () => {
  const ctx = loadSource(
    ['modules/shared/filter-prefs-store.js', 'modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/shared/owner-registry.js', 'modules/asset/aset-owners.js', 'modules/asset/aset.js'],
    { D: { assets: [] }, localStorage: makeMockLocalStorage(), escapeHtml: (s) => String(s), uid: () => 1, sameId: (a, b) => String(a) === String(b), save: () => {}, toast: () => {}, todayStr: () => '2026-12-04' },
    ['MultiOwnerEngine', 'Aset'],
  );
  const istri = { id: 1, name: 'Emas', owners: [{ ownerId: 'istri', porsi: 100, ownerName: 'Istri', isSelf: false }] };
  const adik = { id: 2, name: 'Motor', owners: [{ ownerId: 'adik', porsi: 100, ownerName: 'Adik', isSelf: false }] };
  ctx.D.assets.push(istri, adik);
  ctx.Aset.filterOwnerIds = ['istri'];
  // `list` hanya berisi aset Adik (mis. filter tipe kepemilikan menyembunyikan aset Istri)
  const html = ctx.Aset._renderFilterBar([adik]);
  assert.ok(html.includes('Istri'), 'checkbox pemilik terpilih harus tetap ada');
  assert.match(html, /onFilterOwnerToggle[^>]*istri[^>]*checked/);
});
