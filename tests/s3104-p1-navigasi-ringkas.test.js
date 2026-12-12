'use strict';
// S3104 P1 — navigasi ringkas: Uang 7 tab -> 4, Shop 9 tab -> 5, Beranda kosong.
// Murni lapisan navigasi: 7 panel #keuanganTab-* & 9 panel #shopTab-* serta kunci
// setKeuanganTab/setShopTab/setKelolaTab TIDAK berubah kontraknya.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const KEU_PANELS = ['kelola', 'tagihan', 'budget', 'utangpiutang', 'asetproyek', 'laporan', 'akun'];
const SHOP_PANELS = ['kasir', 'jual', 'etalase', 'kulak', 'produsen', 'riwayat', 'pelanggan', 'laporan', 'bi'];

function slice(html, startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  assert.ok(a >= 0, startMarker + ' tidak ditemukan');
  const b = html.indexOf(endMarker, a);
  assert.ok(b > a, endMarker + ' tidak ditemukan');
  return html.slice(a, b);
}

// ---------------------------------------------------------------- struktur HTML
test('S3104: bar Uang = 4 tombol utama (data-prime), tanpa tombol 7-tab lama', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const keu = slice(read(f), '<div class="page" id="page-keuangan">', '<div class="keu-fab"');
    const bar = slice(keu, '<div class="cn-tabs prime-tabs"', '<div class="page-breadcrumb"');
    const prime = [...bar.matchAll(/data-prime="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(prime, ['ringkasan', 'transaksi', 'tagihan', 'lainnya'], f);
    assert.equal((bar.match(/<button/g) || []).length, 4, f + ': tepat 4 tombol, tidak ada tombol lama tersembunyi');
    assert.doesNotMatch(bar, /data-action="setKeuanganTab"/, f);
    for (const p of prime) assert.match(bar, new RegExp(`data-action="keuPrimaryTab" data-args='\\["${p}"\\]'`), f + ' ' + p);
    const full = read(f);
    for (const k of KEU_PANELS) assert.ok(full.includes(`id="keuanganTab-${k}"`), f + ': panel keuanganTab-' + k + ' harus tetap ada');
    assert.ok(full.includes('data-action="setKelolaTab"'), 'sub-tab Kelola (kel-subtabs) tetap ada di DOM, hanya disembunyikan CSS');
  }
});

test('S3104: menu Lainnya (hub) berisi 5 tujuan lewat keuOpenMore', () => {
  const html = read('index.html');
  const hub = slice(html, 'id="keuMoreHub"', 'id="keuanganTab-kelola"');
  const keys = [...hub.matchAll(/data-action="keuOpenMore" data-args='\["([a-z]+)"\]'/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['budget', 'laporan', 'akun', 'asetproyek', 'pengaturan']);
  for (const label of ['Anggaran', 'Laporan', 'Akun', 'Aset &amp; Proyek', 'Kelola Data']) assert.ok(hub.includes('<b>' + label + '</b>'), label);
  assert.match(html, /<button type="button" class="keu-more-back u-dnone" id="keuMoreBack"/);
  assert.match(html, /id="keuMoreHub"/);
  assert.match(html, /class="keu-more-list u-dnone" id="keuMoreHub"/);
});

test('S3104: chip pasangan Tagihan<->Utang di awal kedua panel', () => {
  const html = read('index.html');
  for (const panel of ['tagihan', 'utangpiutang']) {
    const m = new RegExp(`<div id="keuanganTab-${panel}"[^>]*>\\s*<div class="u-flex u-gap8 u-fwrap u-mb12 segmented-control prime-chips"`).exec(html);
    assert.ok(m, 'chip pasangan di awal #keuanganTab-' + panel);
    const chipRow = slice(html.slice(m.index), 'prime-chips', '</div>');
    assert.match(chipRow, /data-action="setKeuanganTab" data-args='\["tagihan"\]'/);
    assert.match(chipRow, /data-action="setKeuanganTab" data-args='\["utangpiutang"\]'/);
    assert.equal((chipRow.match(/chip-btn active/g) || []).length, 1, 'tepat satu chip aktif');
  }
});

test('S3104: bar Shop = 5 tombol utama, badge preorder pindah ke Produk, 9 panel tetap', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const html = read(f);
    const shop = slice(html, '<div class="page" id="page-shop">', '<div class="page" id="page-carnotes">');
    const bar = slice(shop, '<div class="cn-tabs prime-tabs"', '<div class="page-breadcrumb"');
    const prime = [...bar.matchAll(/data-prime="([a-z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(prime, ['kasir', 'produk', 'kulak', 'riwayat', 'laporan'], f);
    assert.equal((bar.match(/<button/g) || []).length, 5, f);
    assert.doesNotMatch(bar, /data-action="setShopTab"/, f);
    const produk = /<button[^>]*data-prime="produk"[^>]*>.*?<\/button>/s.exec(bar)[0];
    assert.match(produk, /id="shopPreorderTabBadge"/, f + ': badge preorder ada di tombol Produk');
    assert.equal((shop.match(/id="shopPreorderTabBadge"/g) || []).length, 1, 'id badge unik');
    for (const k of SHOP_PANELS) assert.match(shop, new RegExp(`<div id="shopTab-${k}"`), f + ' panel shopTab-' + k);
  }
});

test('S3104: tiap panel Shop punya chip pasangan yang benar', () => {
  const html = read('index.html');
  const PAIRS = [['kasir', 'jual'], ['etalase', 'produsen'], ['riwayat', 'pelanggan'], ['laporan', 'bi']];
  for (const [a, b] of PAIRS) {
    for (const panel of [a, b]) {
      const re = new RegExp(`<div id="shopTab-${panel}"[^>]*>\\s*<div class="u-flex u-gap8 u-fwrap u-mb12 segmented-control prime-chips"([^]*?)</div>`);
      const m = re.exec(html);
      assert.ok(m, 'chip di awal #shopTab-' + panel);
      const keys = [...m[1].matchAll(/data-action="setShopTab" data-args='\["([a-z]+)"\]'/g)].map((x) => x[1]);
      assert.deepEqual(keys, [a, b], 'pasangan ' + panel);
      assert.match(m[1], new RegExp(`chip-btn active" data-action="setShopTab" data-args='\\["${panel}"\\]'`), 'chip aktif = panelnya sendiri');
    }
  }
  assert.equal((html.match(/prime-chips/g) || []).length, 10, '2 chip Uang + 8 chip Shop');
});

test('S3104: CSS blok S3104 ada (bar rata, hub Lainnya, kartu Beranda kosong)', () => {
  const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
  const i = css.indexOf('S3104 P1');
  assert.ok(i >= 0);
  const blk = css.slice(i);
  for (const sel of ['.cn-tabs.prime-tabs', '#keuanganTab-kelola > .kel-subtabs', '.keu-more-item', '.keu-more-back', '.dhb-ov-start']) assert.ok(blk.includes(sel), sel);
  assert.match(blk, /min-height: 44px/);
  assert.match(blk, /mask-image: none/);
});

// ---------------------------------------------------------------- perilaku JS Uang
function makeEl(id, attrs) {
  const e = { id, style: {}, dataset: {}, _c: new Set(), _a: Object.assign({}, attrs), textContent: '' };
  e.classList = {
    add: (c) => e._c.add(c),
    remove: (c) => e._c.delete(c),
    contains: (c) => e._c.has(c),
    toggle: (c, on) => { const v = on === undefined ? !e._c.has(c) : !!on; if (v) e._c.add(c); else e._c.delete(c); return v; },
  };
  e.getAttribute = (k) => (k in e._a ? e._a[k] : null);
  e.setAttribute = (k, v) => { e._a[k] = String(v); };
  e.removeAttribute = (k) => { delete e._a[k]; };
  return e;
}

function loadKeu() {
  const src = read('modules/finance/tx-list-cashflow.js');
  const a = src.indexOf('const KEU_TAB_ORDER=');
  const fnIdx = src.indexOf('function setKelolaTab(');
  const bo = src.indexOf('{', fnIdx);
  let d = 1, k = bo + 1;
  while (k < src.length && d) { if (src[k] === '{') d++; else if (src[k] === '}') d--; k++; }
  const chunk = src.slice(a, k);
  // keuOpenMore/keuPrimaryTab ada di antara KELOLA_SUBTAB_LABEL dan setKelolaTab -> ikut terambil.
  assert.ok(chunk.includes('function keuOpenMore(') && chunk.includes('function keuPrimaryTab('));

  const byId = {};
  const reg = (e) => { byId[e.id] = e; return e; };
  reg(makeEl('page-keuangan'));
  for (const k2 of KEU_PANELS) reg(makeEl('keuanganTab-' + k2));
  for (const k2 of ['ringkasan', 'transaksi', 'pengaturan']) reg(makeEl('kelolaTab-' + k2));
  const hub = reg(makeEl('keuMoreHub')); hub._c.add('u-dnone');
  const back = reg(makeEl('keuMoreBack')); back._c.add('u-dnone');
  reg(makeEl('keuanganBreadcrumbSub'));
  reg(makeEl('kelolaBreadcrumbSub'));
  const primes = ['ringkasan', 'transaksi', 'tagihan', 'lainnya'].map((p) => makeEl('prime-' + p, { 'data-prime': p, 'data-args': JSON.stringify([p]) }));
  const kels = ['ringkasan', 'transaksi', 'pengaturan'].map((p) => makeEl('kel-' + p, { 'data-args': JSON.stringify([p, '$el']) }));
  kels[0]._c.add('active');
  const document = {
    getElementById: (id) => byId[id] || null,
    querySelectorAll: (sel) => {
      if (sel === '#page-keuangan .cn-tab') return primes;
      if (sel === '#keuanganTab-kelola .kel-subtab') return kels;
      return [];
    },
    querySelector: (sel) => {
      let m = /#page-keuangan \.cn-tab\[data-prime="([a-z]+)"\]/.exec(sel);
      if (m) return primes.find((b) => b.getAttribute('data-prime') === m[1]) || null;
      if (sel === '#keuanganTab-kelola .kel-subtab.active') return kels.find((b) => b.classList.contains('active')) || null;
      return null;
    },
  };
  const noop = () => {};
  const calls = { scroll: 0 };
  const sandbox = {
    console, document,
    populateKeuFilters: noop, loadKeuFilterPrefsIntoDOM: noop, renderKeuangan: noop, renderBillList: noop,
    renderBudgets: noop, renderAccGrid: noop, populateCatFilter: noop, populateAccFilters: noop, renderLaporan: noop,
    scrollTabBarIntoView: () => { calls.scroll++; },
    dismissAllToasts: noop,
  };
  vm.createContext(sandbox);
  // setKelolaTab asli men-toggle .kel-subtab aktif berdasar `el`/indeks; cukup untuk uji sinkron.
  new vm.Script(chunk + '\nthis.__api={setKeuanganTab,setKelolaTab,keuPrimaryTab,keuOpenMore,keuShowMore,keuPrimaryOf,keuSyncPrimaryTabs,KEU_MORE_LABEL};').runInContext(sandbox);
  const api = sandbox.__api;
  const hidden = (k2) => byId['keuanganTab-' + k2].classList.contains('u-dnone');
  const activePrime = () => primes.filter((b) => b.classList.contains('active')).map((b) => b.getAttribute('data-prime'));
  const visiblePanels = () => KEU_PANELS.filter((k2) => !hidden(k2));
  return { api, byId, primes, kels, hidden, activePrime, visiblePanels, calls };
}

test('S3104: keuPrimaryOf memetakan 7 tab + sub-tab Kelola ke 4 tombol utama', () => {
  const { api } = loadKeu();
  assert.equal(api.keuPrimaryOf('kelola', 'ringkasan'), 'ringkasan');
  assert.equal(api.keuPrimaryOf('kelola', 'transaksi'), 'transaksi');
  assert.equal(api.keuPrimaryOf('kelola', 'pengaturan'), 'lainnya');
  assert.equal(api.keuPrimaryOf('tagihan'), 'tagihan');
  assert.equal(api.keuPrimaryOf('utangpiutang'), 'tagihan');
  for (const k of ['budget', 'laporan', 'akun', 'asetproyek']) assert.equal(api.keuPrimaryOf(k), 'lainnya', k);
});

test('S3104: keuPrimaryTab ringkasan/transaksi/tagihan/lainnya', () => {
  const s = loadKeu();
  const pg = s.byId['page-keuangan'];

  s.api.keuPrimaryTab('transaksi');
  assert.equal(pg.dataset.activeKeuTab, 'kelola');
  assert.deepEqual(s.visiblePanels(), ['kelola']);
  assert.equal(s.byId['kelolaTab-transaksi'].classList.contains('u-dnone'), false);
  assert.equal(s.byId['kelolaTab-ringkasan'].classList.contains('u-dnone'), true);
  assert.deepEqual(s.activePrime(), ['transaksi']);

  s.api.keuPrimaryTab('ringkasan');
  assert.deepEqual(s.visiblePanels(), ['kelola']);
  assert.equal(s.byId['kelolaTab-ringkasan'].classList.contains('u-dnone'), false);
  assert.deepEqual(s.activePrime(), ['ringkasan']);
  assert.equal(s.primes[0].getAttribute('aria-current'), 'page');
  assert.equal(s.primes[1].getAttribute('aria-current'), null);

  s.api.keuPrimaryTab('tagihan');
  assert.equal(pg.dataset.activeKeuTab, 'tagihan');
  assert.deepEqual(s.visiblePanels(), ['tagihan']);
  assert.deepEqual(s.activePrime(), ['tagihan']);

  // chip pasangan: pindah ke utangpiutang -> tombol utama tetap Tagihan & Utang; kembali dari tab lain mengingat chip terakhir
  s.api.setKeuanganTab('utangpiutang');
  assert.deepEqual(s.visiblePanels(), ['utangpiutang']);
  assert.deepEqual(s.activePrime(), ['tagihan']);
  s.api.keuPrimaryTab('ringkasan');
  s.api.keuPrimaryTab('tagihan');
  assert.deepEqual(s.visiblePanels(), ['utangpiutang'], 'chip terakhir (Piutang & Utang) diingat');

  s.api.keuPrimaryTab('lainnya');
  assert.equal(pg.dataset.activeKeuTab, 'lainnya');
  assert.equal(pg.dataset.keuHub, '1');
  assert.deepEqual(s.visiblePanels(), [], 'hub Lainnya: semua panel disembunyikan');
  assert.equal(s.byId.keuMoreHub.classList.contains('u-dnone'), false, 'hub terlihat');
  assert.equal(s.byId.keuMoreBack.classList.contains('u-dnone'), true, 'tombol kembali tersembunyi di hub');
  assert.deepEqual(s.activePrime(), ['lainnya']);
  assert.equal(s.byId.keuanganBreadcrumbSub.textContent, 'Lainnya');
});

test('S3104: keuOpenMore budget/laporan/akun/asetproyek/pengaturan', () => {
  const LABEL = { budget: 'Anggaran', laporan: 'Laporan', akun: 'Akun', asetproyek: 'Aset & Proyek', pengaturan: 'Kelola Data' };
  for (const k of ['budget', 'laporan', 'akun', 'asetproyek', 'pengaturan']) {
    const s = loadKeu();
    s.api.keuPrimaryTab('lainnya');
    s.api.keuOpenMore(k);
    const pg = s.byId['page-keuangan'];
    const panel = k === 'pengaturan' ? 'kelola' : k;
    assert.equal(pg.dataset.activeKeuTab, panel, k);
    assert.equal(pg.dataset.keuHub, '0', k + ': hub ditutup');
    assert.deepEqual(s.visiblePanels(), [panel], k);
    assert.deepEqual(s.activePrime(), ['lainnya'], k + ': tombol utama tetap Lainnya');
    assert.equal(s.byId.keuMoreHub.classList.contains('u-dnone'), true, k + ': hub tersembunyi');
    assert.equal(s.byId.keuMoreBack.classList.contains('u-dnone'), false, k + ': tombol "‹ Lainnya" tampil');
    assert.equal(s.byId.keuanganBreadcrumbSub.textContent, 'Lainnya › ' + LABEL[k], k);
    if (k === 'pengaturan') assert.equal(s.byId['kelolaTab-pengaturan'].classList.contains('u-dnone'), false, 'sub-tab Kelola Data terbuka');
  }
});

test('S3104: pemanggil lama (tombol salah index) tetap benar -- tombol aktif di-resolve dari kunci tab', () => {
  const s = loadKeu();
  const wrong = s.primes[3];
  s.api.setKeuanganTab('tagihan', wrong);
  assert.deepEqual(s.activePrime(), ['tagihan'], 'el diabaikan');
  s.api.setKeuanganTab('akun', s.primes[0]);
  assert.deepEqual(s.activePrime(), ['lainnya']);
  assert.equal(s.byId['page-keuangan'].dataset.activeKeuTab, 'akun');
  s.api.setKeuanganTab('tidak-ada');
  assert.equal(s.byId['page-keuangan'].dataset.activeKeuTab, 'kelola', 'kunci tak dikenal -> kelola (kontrak lama)');
  assert.ok(s.calls.scroll >= 3, 'scrollTabBarIntoView tetap dipanggil');
});

test('S3104: setKelolaTab menyelaraskan tombol utama (Kelola Data -> Lainnya)', () => {
  const s = loadKeu();
  s.api.setKeuanganTab('kelola');
  s.kels.forEach((b) => b.classList.remove('active'));
  s.api.setKelolaTab('pengaturan', s.kels[2]);
  assert.deepEqual(s.activePrime(), ['lainnya']);
  s.kels.forEach((b) => b.classList.remove('active'));
  s.api.setKelolaTab('transaksi', s.kels[1]);
  assert.deepEqual(s.activePrime(), ['transaksi']);
});

// ---------------------------------------------------------------- getActivePageTab
test('S3104: getActivePageTab Uang membaca dataset.activeKeuTab (abaikan lainnya)', () => {
  const src = read('modules/shared/modules-render-b.js');
  const a = src.indexOf('function getActivePageTab(');
  const bo = src.indexOf('{', a);
  let d = 1, k = bo + 1;
  while (k < src.length && d) { if (src[k] === '{') d++; else if (src[k] === '}') d--; k++; }
  const page = makeEl('page-keuangan');
  const prime = makeEl('p', { 'data-args': '["lainnya"]' }); prime._c.add('active');
  page.querySelectorAll = () => [prime];
  const document = { getElementById: (id) => (id === 'page-keuangan' ? page : null) };
  const sb = { document };
  vm.createContext(sb);
  new vm.Script(src.slice(a, k) + '\nthis.__f=getActivePageTab;').runInContext(sb);
  page.dataset.activeKeuTab = 'budget';
  assert.equal(sb.__f('page-keuangan', 'kelola'), 'budget');
  page.dataset.activeKeuTab = 'utangpiutang';
  assert.equal(sb.__f('page-keuangan', 'kelola'), 'utangpiutang');
  page.dataset.activeKeuTab = 'lainnya';
  assert.equal(['budget', 'kelola', 'tagihan', 'utangpiutang', 'asetproyek', 'laporan', 'akun'].includes(sb.__f('page-keuangan', 'kelola')), false,
    "'lainnya' (hub tanpa panel) tidak dikembalikan sebagai kunci panel Uang");
  delete page.dataset.activeKeuTab;
  assert.equal(sb.__f('page-keuangan', 'kelola'), 'lainnya', 'tanpa dataset: fallback lama dari data-args tombol aktif');
});

// ---------------------------------------------------------------- kait Shop
test('S3104: setShopTab memakai shopPrimaryBtnFor + shopSyncPrimaryTabs; 9 kunci tetap', () => {
  const src = read('modules/shop/cobek-io.js');
  assert.match(src, /const _SHOP_TAB_ORDER=\['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi'\];/);
  assert.match(src, /const _canonicalBtn=shopPrimaryBtnFor\(t\);/);
  assert.match(src, /shopSyncPrimaryTabs\(t\);/);
  assert.match(src, /const SHOP_PRIME_OF=\{kasir:'kasir',jual:'kasir',etalase:'produk',produsen:'produk',kulak:'kulak',riwayat:'riwayat',pelanggan:'riwayat',laporan:'laporan',bi:'laporan'\};/);
  assert.match(src, /function shopPrimaryTab\(p,el\)/);
});

// ---------------------------------------------------------------- Beranda kosong
test('S3104: Beranda kosong -> kartu "Belum ada data" (bukan "Semua domain aman")', () => {
  const src = read('modules/dashboard-hub/dashboard-hub-overview.js');
  assert.match(src, /Belum ada data/);
  assert.match(src, /Mulai di sini, 3 langkah singkat/);
  assert.match(src, /dhb-ov-start-done/);
  assert.match(src, /'openAccModal'/);
  assert.match(src, /'openTxModal', \['expense'\]/);
  assert.match(src, /'DashboardHubOverview\.goTarget', \['keuangan', 'budget'\]/);
  assert.match(src, /Semua domain aman/, 'pesan lama tetap dipakai bila sudah ada transaksi');
});

// ---------------------------------------------------------------- self-test grup panel tab
test('S3104: self-test "panel tab terlihat" menguji semua kunci lama lewat extra[]', () => {
  const src = read('modules/shared/self-test-cases-b.js');
  assert.match(src, /page:'#page-shop'[^\n]*extra:\['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi'\]/);
  assert.match(src, /page:'#page-keuangan',fn:\(typeof setKeuanganTab[^\n]*extra:\['kelola','tagihan','budget','utangpiutang','asetproyek','laporan','akun'\]/);
});

// ---------------------------------------------------------------- versi
test('S3104: versi build sinkron (index, sw, production) — agnostik versi', () => {
  const vs = new Set([...read('index.html').matchAll(/\?v=(\d+)/g)].map((m) => m[1]));
  assert.equal(vs.size, 1, 'index.html: satu versi saja');
  const [ver] = [...vs];
  assert.ok(Number(ver) >= 3104, 'versi tidak turun di bawah 3104');
  assert.match(read('sw.js'), new RegExp(`CACHE_NAME = 'kw-cache-v${ver}'`));
  assert.deepEqual([...new Set([...read('app_production.html').matchAll(/\?v=(\d+)/g)].map((m) => m[1]))], [ver]);
});
