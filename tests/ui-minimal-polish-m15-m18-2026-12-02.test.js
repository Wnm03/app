'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const html = read('index.html');

test('M15–M18: blok CSS ada', () => {
  for (const k of ['M15 ', 'M16 ', 'M17 ', 'M18 ']) assert.ok(css.includes('/* ' + k), k);
});

test('M15: Etalase — tiga baris chip dibungkus satu rail geser; semua chip tetap tombol', () => {
  const js = read('modules/shop/cobek-etalase.js');
  assert.ok(js.includes('<div class="etalase-chip-rail"><div class="filter-scroll'));
  assert.equal((js.match(/class="etalase-chip-rail"/g) || []).length, 1);
  assert.ok(/\.etalase-chip-rail\s*\{[^}]*overflow-x:\s*auto/.test(css));
  assert.ok(/\.etalase-chip-rail \.chip-btn\s*\{[^}]*min-height:\s*40px/.test(css));
});

test('M16: Skor Kesehatan Bisnis — label tile sr-only, ikon kembar disembunyikan', () => {
  assert.ok(/#biHealthScoreWrap \.findash-card-label\s*\{[^}]*clip:\s*rect\(0,0,0,0\)/.test(css));
  assert.ok(/#biHealthScoreWrap \.findash-card-icon\s*\{\s*display:\s*none/.test(css));
  assert.ok(read('modules/shop/business-intelligence-presenter.js').includes('Skor Kesehatan Bisnis</div>'), 'label tetap ada di DOM');
});

test('M17: kartu Pengaturan lipat tertutup -> visibility:hidden (tak bisa difokus)', () => {
  assert.ok(/#page-settings \.card-collapse:not\(\.open\) > \.single-collapse-body\s*\{\s*visibility:\s*hidden/.test(css));
});

test('Pengaturan: kartu terkonversi memakai mekanisme lipat lama & default tertutup', () => {
  const seg = html.slice(html.indexOf('id="page-settings"'), html.indexOf('ℹ️ Tentang Aplikasi'));
  const ids = [...seg.matchAll(/<div class="card card-collapse" id="(cardStg[^"]+)">/g)].map((m) => m[1]);
  assert.ok(ids.length >= 25, 'jumlah kartu lipat: ' + ids.length);
  assert.equal(new Set(ids).size, ids.length, 'id unik');
  for (const id of ids) {
    assert.ok(seg.includes(`data-action="toggleSingleCardCollapse" data-args='["${id}"]'`), id);
    assert.ok(seg.includes(`id="${id}Body"`) && seg.includes(`aria-controls="${id}Body"`), id);
  }
  assert.ok(seg.includes('id="eduFundInsightCard"') && seg.includes('id="ghostAssetCleanupCard"'));
});

test('Dashboard Hub goTo membuka kartu lipat Pengaturan', () => {
  const js = read('modules/dashboard-hub/dashboard-hub.js');
  assert.ok(js.includes("el.closest('.card-collapse')") && js.includes('toggleSingleCardCollapse(kartuLipat.id)'));
});

test('M18: grid aksi cepat Beranda 4 kolom (anak ke-3 display:none)', () => {
  assert.ok(/#dashHubQuickActions\s*\{\s*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/.test(css));
});

// ---- Lintas tema (CAKUPAN TEMA 6a/6b) ----
const mBlock = css.slice(css.indexOf('MINIMAL POLISH 2026-12-02'));
test('Blok M tidak bergantung pada satu tema (kecuali diberi komentar) dan tidak memakai [data-action]/position pada ikon akun', () => {
  const noComments = mBlock.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\[data-action/.test(noComments), 'jangan pakai selector [data-action] di CSS');
  const themed = noComments.match(/\[data-theme\s*[~|^$*]?=[^\]]*\]/g) || [];
  assert.equal(themed.length, 0, 'blok M harus tema-netral: ' + themed.join(','));
  assert.ok(!/\.acc-card-edit[^{]*\{[^}]*position\s*:\s*relative/.test(noComments));
});
test('Token yang dipakai blok M terdefinisi di semua tema (dark/light/graphite/modern) atau punya cadangan', () => {
  const used = new Set([...mBlock.matchAll(/var\((--[a-z0-9-]+)\s*(,[^)]*)?\)/g)].filter((m) => !m[2]).map((m) => m[1]));
  const all = ['tokens.css', 'styles.css', 'modern-ui-layer.css', 'minimal-ui-theme.css'].map((f) => read(f)).join('\n');
  for (const tok of used) {
    const defRe = new RegExp(tok.replace(/[-]/g, '\\-') + '\\s*:');
    assert.ok(defRe.test(all), 'token tanpa definisi: ' + tok);
  }
  // tema yang di-resolve app: auto -> light/dark; tema render = dark, light, graphite, modern
  for (const tok of ['--accent', '--border', '--surface2', '--text', '--text2']) {
    for (const th of ['graphite', 'modern', 'light']) {
      const re = new RegExp('data-theme="' + th + '"[^{]*\\{[^}]*' + tok + '\\s*:');
      assert.ok(re.test(all) || new RegExp('\\[data-theme="' + th + '"\\]').test(all), th + ' ' + tok);
    }
  }
});
