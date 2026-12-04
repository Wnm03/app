'use strict';
// tests/s335-bug011-gotolist-tab-active-index.test.js — S335, BUG-011
//
// Bug: goToList() (modules/finance/filter-laporan.js, fungsi jump() di
// dalamnya) menghitung index tombol .cn-tab untuk shopTabName/cnTabName
// lewat ternary HARDCODE, tidak cocok dengan urutan tombol aktual di DOM
// (index.html):
//   - #page-carnotes .cn-tab: insight=0, bbm=1, servis=2, pajak=3
//     Kode lama: tabs[cnTabName==='servis'?1:0] -> 'servis' salah dapat
//     index 1 (bbm), padahal index aktualnya 2.
//   - #page-shop .cn-tab: kasir=0,jual=1,etalase=2,kulak=3,produsen=4,riwayat=5,
//     pelanggan=6,laporan=7,bi=8
//     Kode lama: tabs[shopTabName==='etalase'?1:shopTabName==='produsen'?2:
//     shopTabName==='riwayat'?3:shopTabName==='pelanggan'?4:0] -> semua
//     index yang dicek offset -1 dari index aktual.
//
// setCnTab(t,el)/setShopTab(t,el) sendiri sudah benar: `t` (string) dipakai
// untuk toggle KONTEN (jadi konten yang tampil tetap benar), tapi `el`
// (elemen tombol dari index yang salah) dipakai untuk
// `el.classList.add('active')` -- jadi tombol yang ter-highlight beda dari
// tab konten yang sebenarnya ditampilkan.
//
// Regression test ini menjalankan goToList() ASLI (bukan re-implement
// logic-nya) dengan fake `document` yang melacak elemen mana yang dapat
// class 'active', lalu assert index/nama tombol yang ter-highlight SAMA
// dengan tab konten yang diminta.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');

// extractFunctionWithGlobals: sama seperti extractFunction() di
// helpers/loadSource.js (brace-counting, ambil fungsi ASLI dari source file
// by name -- bukan re-implement manual) tapi mengizinkan sandbox dengan
// extra globals. Dipakai di sini supaya setShopTab()/setCnTab() ASLI bisa
// dites terisolasi dari dispatcher render per-tab (Kasir.render(),
// renderProductList(), dst.) yang di luar cakupan BUG-011 (soal index
// tombol, bukan isi konten tab) tanpa harus memuat seluruh cobek-io.js/
// vehicle-core.js (yang mendeklarasikan ulang nama-nama itu sbg function,
// menimpa stub noop kalau file penuh yang dimuat).
// S3104 P1: bila `withShopPrime` true, potongan `const SHOP_PRIME_OF=` ... akhir
// `function shopPrimaryTab(` (helper tab utama Shop) ikut dimuat ke sandbox yg sama.
function extractFunctionWithGlobals(file, fnName, extraGlobals, withShopPrime) {
  const fullPath = path.join(ROOT, file);
  const src = fs.readFileSync(fullPath, 'utf8');
  const marker = `function ${fnName}(`;
  const start = src.indexOf(marker);
  if (start === -1) throw new Error(`extractFunctionWithGlobals: "${marker}" tidak ditemukan di ${file}`);
  const braceOpen = src.indexOf('{', start);
  let depth = 1;
  let i = braceOpen + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  let snippet = src.slice(start, i);
  if (withShopPrime) {
    const p = src.indexOf('const SHOP_PRIME_OF=');
    const q = src.indexOf('function shopPrimaryTab(');
    if (p === -1 || q === -1) throw new Error('helper SHOP_PRIME_* tidak ditemukan di ' + file);
    const bo = src.indexOf('{', q);
    let d = 1, k = bo + 1;
    while (k < src.length && d > 0) { if (src[k] === '{') d++; else if (src[k] === '}') d--; k++; }
    snippet += '\n' + src.slice(p, k);
  }
  const sandbox = { console, ...extraGlobals };
  const context = vm.createContext(sandbox);
  new vm.Script(`${snippet}\nthis.__fn = ${fnName};`, { filename: `${file}#${fnName}` }).runInContext(context);
  return context.__fn;
}

function makeEl(name) {
  const el = { name, _classes: new Set() };
  el.classList = {
    add: (c) => el._classes.add(c),
    remove: (c) => el._classes.delete(c),
    toggle: (c, force) => {
      if (force) el._classes.add(c);
      else el._classes.delete(c);
    },
    contains: (c) => el._classes.has(c),
  };
  el.style = {};
  el._attrs = {};
  el.getAttribute = (k) => (k in el._attrs ? el._attrs[k] : null);
  el.setAttribute = (k, v) => { el._attrs[k] = String(v); };
  el.removeAttribute = (k) => { delete el._attrs[k]; };
  return el;
}

// Bangun fake DOM sesuai urutan tombol AKTUAL di index.html.
function makeFakeDom() {
  const cnTabNames = ['insight', 'bbm', 'servis', 'pajak'];
  const shopTabNames = ['kasir', 'jual', 'etalase', 'kulak', 'produsen', 'riwayat', 'pelanggan', 'laporan', 'bi'];
  const cnTabs = cnTabNames.map(makeEl);
  // S3104 P1: bar Shop = 5 tombol utama (data-prime), bukan 9 tombol 1:1 dgn panel.
  const shopTabs = ['kasir', 'produk', 'kulak', 'riwayat', 'laporan'].map((n) => { const b = makeEl(n); b._attrs['data-prime'] = n; return b; });

  const byId = {};
  [...cnTabNames, 'jalan'].forEach((x) => { byId['cnTab-' + x] = makeEl('cnTab-' + x); });
  byId.carNotesFab = makeEl('carNotesFab');
  byId.cnPeriodeWrap = makeEl('cnPeriodeWrap');

  const document = {
    querySelectorAll: (sel) => {
      if (sel === '#page-carnotes .cn-tab') return cnTabs;
      if (sel === '#page-shop .cn-tab' || sel === '#page-shop .prime-tabs .cn-tab') return shopTabs;
      if (sel === '.nav-item') return [];
      return [];
    },
    querySelector: (sel) => {
      const m = /#page-shop \.cn-tab\[data-prime="([a-z]+)"\]/.exec(sel);
      return m ? (shopTabs.find((t) => t.getAttribute('data-prime') === m[1]) || null) : null;
    },
    getElementById: (id) => byId[id] || null,
  };

  return { document, cnTabs, shopTabs };
}

function makeCtx(document) {
  const noop = () => {};

  const setCnTab = extractFunctionWithGlobals('modules/vehicle/vehicle-core.js', 'setCnTab', {
    document,
    renderCnTab: noop,
  });
  const setShopTab = extractFunctionWithGlobals('modules/shop/cobek-io.js', 'setShopTab', {
    document,
    Kasir: { render: noop },
    renderProductList: noop,
    renderProdusenList: noop,
    renderShop: noop,
    renderShopGrafik: noop,
    renderShopRecent: noop,
    renderCustomerList: noop,
    Laporan: { renderTab: noop },
  }, true);

  return loadSource(['modules/finance/filter-laporan.js'], {
    document,
    showPage: noop,
    setCnTab,
    setShopTab,
  });
}


function activeNameOf(tabs) {
  const active = tabs.filter((t) => t.classList.contains('active'));
  return active.map((t) => t.name);
}

test("goToList() — BUG-011: cnTabName='servis' harus meng-highlight tombol 'servis', bukan 'bbm'", () => {
  const { document, cnTabs } = makeFakeDom();
  const ctx = makeCtx(document);

  ctx.goToList('servisReminderCard', 'carnotes', 4, null, 'servis');

  assert.deepEqual(
    activeNameOf(cnTabs),
    ['servis'],
    "BUG-011: tombol tab yang ter-highlight 'active' harus 'servis' (sesuai konten yang dibuka), bukan 'bbm'",
  );
});

test("goToList() — BUG-011: shopTabName='pelanggan' harus meng-highlight tombol 'pelanggan', bukan 'produsen'", () => {
  const { document, shopTabs } = makeFakeDom();
  const ctx = makeCtx(document);

  ctx.goToList('someShopTarget', 'shop', 2, 'pelanggan', null);

  assert.deepEqual(
    activeNameOf(shopTabs),
    ['riwayat'], // S3104: 'pelanggan' kini sub-tab dari tombol utama 'riwayat'
    "BUG-011: tab 'pelanggan' harus meng-highlight tab utama induknya ('riwayat'), bukan tombol lain (offset -1 lama = 'produsen')",
  );
});

test("goToList() — BUG-011: shopTabName='etalase' harus meng-highlight tombol 'etalase', bukan 'jual'", () => {
  const { document, shopTabs } = makeFakeDom();
  const ctx = makeCtx(document);

  ctx.goToList('someShopTarget', 'shop', 2, 'etalase', null);

  assert.deepEqual(
    activeNameOf(shopTabs),
    ['produk'], // S3104: 'etalase' kini sub-tab dari tombol utama 'produk'
    "BUG-011: tab 'etalase' harus meng-highlight tab utama induknya ('produk'), bukan 'jual'/tombol lain",
  );
});
