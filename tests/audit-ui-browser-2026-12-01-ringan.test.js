'use strict';
// AUDIT-UI-BROWSER 2026-12-01 — perbaikan ringan (B1, B2, B4, P1/P2/P3 CSS). Pemeriksaan sumber, tanpa browser.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('B1: briefing armada tidak membocorkan null/100', () => {
  const src = read('modules/cross/unified-ai-briefing.js');
  assert.ok(src.includes('Number.isFinite(fleet.avgHealth)'));
  assert.ok(src.includes('belum tersedia'));
});

test('B2: kontrol klik kasir/tile ringkasan dapat dijangkau keyboard', () => {
  const src = read('modules/shared/a11y-action-controls.js');
  for (const sel of ['.kasir-tile[data-action]', '.dhb-ov-tile[data-action]', '.findash-card[data-action]', '.dashhub-cat-head[data-action]']) {
    assert.ok(src.includes(sel), sel);
  }
});

test('B4: toast adalah live region di kedua HTML', () => {
  for (const f of ['index.html', 'app_production.html']) {
    assert.ok(read(f).includes('id="toast" role="status" aria-live="polite"'), f);
  }
});

test('CSS: angka tile nowrap + kontras subteks + area sentuh', () => {
  const css = read('modern-ui-layer.css');
  assert.ok(/\.budget-sum-val[\s\S]*white-space:\s*nowrap/.test(css));
  assert.ok(/\.findash-card-sub\s*\{\s*opacity:\s*1/.test(css));
  assert.ok(css.includes('.dashhub-fav-star::after'));
});

test('Sedang: landmark main, heading halaman, nama aksesibel kontrol tanpa label', () => {
  const src = read('modules/shared/a11y-action-controls.js');
  assert.ok(src.includes("setAttribute('role','main')"));
  assert.ok(src.includes("setAttribute('role','heading')"));
  assert.ok(src.includes('function _a11yEnhanceStructure'));
  assert.ok(src.includes("setAttribute('aria-label',nm)"));
});

test('B5: toast validasi menandai field yang labelnya cocok + memindahkan fokus (DOM tiruan)', () => {
  const vm = require('node:vm');
  const src = read('modules/shared/a11y-action-controls.js');
  const start = src.indexOf('const _A11Y_VALID_MSG_RE');
  const end = src.indexOf('function _a11yEnhanceStructure');
  assert.ok(start > 0 && end > start);
  const mkField = (id, label, value) => {
    const attrs = {}; let focused = false; const ls = {};
    const lb = { textContent: label };
    return {
      id, value, disabled: false, offsetParent: {}, lb,
      closest: () => ({ querySelector: () => lb }),
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      removeAttribute: (k) => { delete attrs[k]; },
      addEventListener: (t, f) => { ls[t] = f; }, removeEventListener: () => {},
      focus: () => { focused = true; }, _attrs: attrs, _focused: () => focused, _ls: ls,
    };
  };
  const nama = mkField('accName', 'Nama Akun', '');
  const tgl = mkField('accTgl', 'Tanggal', '');
  const modal = { querySelectorAll: () => [nama, tgl], querySelector: () => null };
  const ctx = { document: { querySelectorAll: () => [modal] }, window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(src.slice(start, end) + '\nthis.run=_a11yValidationFocus;', ctx);
  assert.strictEqual(ctx.run('⚠️ Nama akun wajib diisi'), true);
  assert.strictEqual(nama._attrs['aria-invalid'], 'true');
  assert.strictEqual(nama._attrs['aria-describedby'], 'toast');
  assert.ok(nama._focused());
  assert.strictEqual(tgl._attrs['aria-invalid'], undefined);
  nama._ls.input();
  assert.strictEqual(nama._attrs['aria-invalid'], undefined);
  // pesan non-validasi / tanpa kecocokan label: tidak menebak
  assert.strictEqual(ctx.run('✅ Tersimpan'), false);
  assert.strictEqual(ctx.run('⚠️ Pilih kendaraan dulu'), false);
});

test('B5: toast validasi menandai & memfokus field yang labelnya cocok (fake DOM), tanpa menebak', () => {
  const src = read('modules/shared/a11y-action-controls.js');
  const start = src.indexOf('const _A11Y_VALID_MSG_RE');
  const end = src.indexOf('function _a11yEnhanceStructure');
  assert.ok(start > 0 && end > start);
  const mkField = (id, labelText, value) => {
    const attrs = {}; const listeners = {}; const f = {
      id, value, disabled: false, offsetParent: {}, focused: false,
      getAttribute: (k) => (k in attrs ? attrs[k] : null), setAttribute: (k, v) => { attrs[k] = String(v); },
      removeAttribute: (k) => { delete attrs[k]; },
      addEventListener: (e, fn) => { listeners[e] = fn; }, removeEventListener() {},
      focus() { f.focused = true; }, closest: () => ({ querySelector: () => ({ textContent: labelText }) }), _attrs: attrs, _l: listeners,
    };
    return f;
  };
  const nominal = mkField('a', 'Nominal pembayaran', '');
  const nama = mkField('b', 'Nama tagihan', 'Listrik');
  const modal = { querySelectorAll: () => [nominal, nama], querySelector: () => null };
  const doc = { querySelectorAll: (s) => (s === '.overlay.open' ? [modal] : []) };
  const run = new Function('document', 'window', src.slice(start, end) + '\nreturn _a11yValidationFocus;');
  const fn = run(doc, {});
  assert.strictEqual(fn('Pilih kategori'), false, 'tidak ada label cocok -> tidak menebak');
  assert.strictEqual(fn('Info biasa'), false, 'bukan pola validasi');
  assert.strictEqual(fn('\u26A0\uFE0F Nominal pembayaran wajib diisi'), true);
  assert.strictEqual(nominal._attrs['aria-invalid'], 'true');
  assert.strictEqual(nominal.focused, true);
  assert.strictEqual(nama._attrs['aria-invalid'], undefined);
  nominal._l.input();
  assert.strictEqual(nominal._attrs['aria-invalid'], undefined, 'penanda hilang saat user mengetik');
});

test('Q3: render tab Insight dipecah per presenter dengan yield + token pembatalan', () => {
  const src = read('modules/dashboard-hub/dashboard-hub.js');
  assert.ok(src.includes('_insightRenderToken'));
  assert.ok(/setTimeout\(\(\) => runNext\(i \+ 1\), 0\)/.test(src));
  for (const n of ['CrossInsightPresenter', 'UnifiedBriefingPresenter', 'FinancialAuditDashboardInsight', 'DecisionCenterHome', 'DashboardHubTrend']) {
    assert.ok(src.includes("'" + n + "'"), n);
  }
  // tren tetap sinkron (sebelum runNext(0)), konten frame pertama tidak kosong
  assert.ok(src.indexOf("safe('DashboardHubTrend'") < src.indexOf('runNext(0)'));
});

test('Q3: kartu tab Widget dipecah hanya di jalur hubLive:false; loop sinkron asli tetap utuh', () => {
  const src = read('modules/shared/modules-render-b.js');
  assert.ok(src.includes('renderDashboard._cardToken'));
  assert.ok(src.includes('options.hubLive===false&&typeof setTimeout===\'function\''));
  assert.ok(src.includes('for(const key of dashCardRenderOrder){\nconst cardDef=DASH_CARD_BY_KEY[key];'));
});

test('V3: kartu insight tanpa temuan disembunyikan (FeatureInsightUI.renderInto)', () => {
  const src = read('modules/ai/feature-insights.js');
  assert.ok(src.includes("if(!items.length){card.classList.add('u-dnone');box.__fiLastHtml=null;return;}"));
  assert.ok(src.indexOf('if(!items.length){card.classList') < src.indexOf("card.classList.remove('u-dnone')"));
});

// ---- Lanjutan ringan (item 1-4) ----
test('V3: insight Aset disembunyikan bila tanpa isi khusus', () => {
  const src = read('modules/asset/aset-misc.js');
  assert.ok(/if\(!insights\.length\)\{card\.classList\.add\('u-dnone'\)/.test(src));
});

test('V3/V10/V5: CSS spanduk Mobil, judul Pengaturan, ikon Atur, tombol Shop', () => {
  const css = read('modern-ui-layer.css');
  assert.ok(css.includes('.pwa-domain-car .pwa-domain-hero{display:flex'));
  assert.ok(css.includes('.card-title:has(> svg.ico:only-child){justify-content:flex-start}'));
  assert.ok(css.includes('[data-theme="graphite"] .card-title .card-collapse-toggle'));
  assert.ok(css.includes('#dashCashProjSettingsToggle,.card-setting-btn{display:inline-flex'));
  assert.ok(css.includes('#page-shop .btn.btn-ghost.btn-full.btn-sm.u-mb8{background:transparent'));
});

// ---- Lanjutan sedang (item 6-10) ----
test('V8: istilah campur di markup utama diganti, index & app_production sinkron', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const h = read(f);
    assert.ok(h.includes('<span>Perbarui KM</span>'));
    assert.ok(h.includes('Cek Pembaruan via AI'));
    assert.ok(h.includes('</svg> Dasbor BBM <span'));
    assert.ok(!h.includes('>Update KM<'));
  }
});

test('V4: petunjuk geser tab juga untuk Mobil & Pajak; V5: menu Hapus berjarak', () => {
  const css = read('modern-ui-layer.css');
  assert.ok(css.includes('#page-carnotes .cn-tabs.sw-hint-r'));
  assert.ok(css.includes('#page-pajak .cn-tabs.sw-hint-l'));
  assert.ok(css.includes('.bill-action-row.danger{margin-top:14px}'));
});

test('B4: h1 hero diturunkan ke aria-level 2 (satu level-1 per halaman)', () => {
  const src = read('modules/shared/a11y-action-controls.js');
  assert.ok(src.includes(".pwa-domain-hero h1:not([aria-level])"));
});

// ---- V6 (BERAT, bertahap): skala radius ----
test('V6: radius tunggal 13/14/17/18px dipetakan ke token --r-md/--r-xl (skala 14/16/18)', () => {
  for (const f of ['styles.css', 'modern-ui-layer.css']) {
    assert.ok(!/border-radius:\s*(13|14|17|18)px(?=\s*(;|}|!important))/.test(read(f)), f + ' masih punya radius literal di luar skala');
  }
  assert.ok(!/border-radius:\s*(13|17)px/.test(read('pwa-ui-layer.css')), 'pwa-ui-layer: 13/17px dirapikan ke 14/18px (literal, demi anggaran 15 KB)');
  const t = read('styles.css');
  assert.ok(/--r-md:\s*14px/.test(t) && /--r-xl:\s*18px/.test(t));
});

test('V6 font: nilai pecahan/di luar skala dirapikan (12.5→12, 13.5/14.5→14, 19/21→20)', () => {
  for (const f of ['styles.css', 'modern-ui-layer.css', 'pwa-ui-layer.css']) {
    assert.ok(!/font-size:\s*(12\.5|13\.5|14\.5|19|21)px/.test(read(f)), f);
  }
});

// ---- V9 (BERAT, bertahap): ikon SVG BBM/servis ----
test('V9: baris riwayat BBM & servis memakai FeatureIcons dengan fallback emoji', () => {
  const fi = read('modules/shared/feature-icons.js');
  for (const e of ['✏️', '🗑', '🔗']) assert.ok(fi.includes("'" + e + "':"), 'ikon ' + e);
  const fuel = read('modules/vehicle/fuel-history.js');
  assert.ok(fuel.includes("FeatureIcons.render('⛽',{size:20}):'⛽'"));
  const sv = read('modules/vehicle/servis-b.js');
  for (const e of ['🔧', '✏️', '🗑', '🔗']) assert.ok(sv.includes("FeatureIcons.render('" + e + "'"), e);
  assert.ok(sv.includes("typeof FeatureIcons!=='undefined'"));
});

// ---- V9 tahap 2: kartu produk Etalase ----
test('V9: kartu produk Etalase memakai FeatureIcons (tag & aksi) dengan fallback emoji', () => {
  const fi = read('modules/shared/feature-icons.js');
  for (const e of ['🔓', '⚠️']) assert.ok(fi.includes("'" + e + "':"), 'ikon ' + e);
  const et = read('modules/shop/cobek-etalase.js');
  for (const e of ['✏️']) { // S3411: tag tanpa ikon, aksi jadi teks/menu
    assert.ok(et.includes("FeatureIcons.render('" + e + "'"), e);
  }
  assert.ok(et.includes("typeof FeatureIcons!=='undefined'"));
});
