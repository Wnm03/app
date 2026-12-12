'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m27 = css.slice(css.indexOf('/* M27 '));

test('M27: blok CSS ada setelah M26 dan di akhir berkas, tema-netral, ada komentar rollback', () => {
  assert.ok(css.indexOf('/* M27 ') > css.indexOf('/* M26 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m27), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m27), 'tanpa [data-action]');
  assert.ok(/hapus blok ini \+ kembalikan/.test(m27.split('\n')[0]));
});

test('M27-1: label nav bawah muat di 320/360px (font 11px <=380px, 10,5px <=340px)', () => {
  assert.ok(/@media \(max-width: 380px\) \{\s*html body nav\.nav \.nav-item \{ font-size: 11px;/.test(m27));
  assert.ok(/@media \(max-width: 340px\) \{\s*html body nav\.nav \.nav-item \{ font-size: 10\.5px;/.test(m27));
});

test('M27-2: area ketuk tautan teks diperluas lewat ::after transparan, tampilan tetap', () => {
  assert.ok(/\.u-pointer\.u-cacc::after[^{]*\{ content: ""; position: absolute; inset: -9px -4px; \}/.test(m27));
  assert.ok(/\.u-pointer\.u-cacc, \.u-pointer\.u-r6, \.findash-card-sub-link, #lapAccTotal \{ position: relative; \}/.test(m27));
});

test('M27-3: tombol "Buka" Audit Keuangan Cepat tidak melar dan tidak menyusut', () => {
  assert.ok(read('modules/finance/financial-audit-presenter.js').includes('class="btn btn-ghost btn-sm fa-quick-open" data-action="openFinancialAudit30Menit">Buka</button>'));
  assert.ok(/\.fa-quick-open \{ align-self: flex-start; flex-shrink: 0; min-height: 36px; white-space: nowrap; \}/.test(m27));
});

test('M27-4: tab Insight Cepat di 320px tidak terpotong (padding 6px <=340px)', () => {
  assert.ok(/@media \(max-width: 340px\) \{\s*html body\[data-theme\] \.chip-btn\.u-flex1 \{ padding-left: 6px; padding-right: 6px; \}/.test(m27));
});

test('M27-5: filter status settlement punya nama aksesibel (aria-label) di 3 tempat; id/handler tidak berubah', () => {
  for (const [f, h] of [['modules/asset/aset.js', 'Aset.onFilterSettlementChange'], ['modules/asset/investasi-list-view.js', 'InvestmentListUI.onFilterSettlementChange'], ['modules/finance/dana-titipan-portfolio-render.js', 'DanaTitipanPortfolioPresenter.onFilterSettlementChange']]) {
    const s = read(f);
    assert.ok(s.includes('<select class="fs u-mt6" aria-label="Filter status" style="width:100%"'), f);
    assert.ok(s.includes('data-onchange="' + h + '"'), f + ' handler');
  }
});
