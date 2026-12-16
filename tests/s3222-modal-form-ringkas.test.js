'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const modals = rd('modules/shared/modals.js');

const PASANGAN = [
  ['debtTanggal', 'debtJatuhTempo'], ['piutangTanggal', 'piutangJatuhTempo'],
  ['vehTaxTahunan', 'vehBiayaTahunan'], ['vehTaxLimaTahun', 'vehBiayaLimaTahun'], ['vehTaxUji', 'vehBiayaUji'],
  ['bbmDate', 'bbmKm'], ['bbmLiter', 'bbmJenis'], ['bbmHarga', 'bbmCost'], ['eduInflasi', 'eduReturn'],
];

test('S3222: pasangan field pendek dibungkus .modal-pair dan semua id input tetap ada', () => {
  assert.strictEqual((modals.match(/grid2 modal-pair/g) || []).length, PASANGAN.length);
  for (const [a, b] of PASANGAN) {
    const re = new RegExp('grid2 modal-pair\\\\">(?:(?!modal-pair).)*?id=\\\\"' + a + '\\\\"(?:(?!modal-pair).)*?id=\\\\"' + b + '\\\\"', 's');
    assert.match(modals, re, a + ' + ' + b + ' berdampingan');
    assert.strictEqual((modals.match(new RegExp('id=\\\\"' + a + '\\\\"', 'g')) || []).length, 1);
    assert.strictEqual((modals.match(new RegExp('id=\\\\"' + b + '\\\\"', 'g')) || []).length, 1);
  }
});

test('S3222: CSS ringkas hanya di layar HP dan tinggi field tetap >=44px', () => {
  for (const f of ['modern-ui-layer.css', 'docs/css-annotated/modern-ui-layer.annotated.css']) {
    const s = rd(f);
    const i = s.indexOf('.modal .modal-pair { gap: 10px; }');
    assert.ok(i > 0, f);
    const head = s.slice(Math.max(0, i - 700), i);
    assert.match(head, /@media \(max-width: 600px\) \{/);
    assert.doesNotMatch(s.slice(i - 700, i + 900), /min-height:\s*(?:[0-3]\d|4[0-3])px/);
  }
  assert.match(rd('pwa-ui-layer.css'), /min-height:44px/);
});

test('S3223: lipatan opsional investasi & akun aset memakai data-fold-auto + data-fold-select, field tetap di DOM', () => {
  assert.match(modals, /id=\\"investOptionalFold\\" data-fold-auto data-fold-select/);
  assert.match(modals, /id=\\"assetAccFold\\" data-fold-auto data-fold-select/);
  for (const id of ['investPurchaseDate', 'investNotes', 'investCustodian', 'investAssetId', 'investAccId', 'assetAccId']) {
    assert.strictEqual((modals.match(new RegExp('id=\\\\"' + id + '\\\\"', 'g')) || []).length, 1, id);
  }
  const f = modals.slice(modals.indexOf('id=\\"investOptionalFold\\"'));
  const body = f.slice(0, f.indexOf('</details>'));
  for (const id of ['investPurchaseDate', 'investNotes', 'investCustodian', 'investAssetId', 'investAccId']) assert.ok(body.includes(id), id + ' di dalam lipatan');
  assert.ok(!body.includes('investmentOwnersBtn') && !body.includes('InvestmentListUI.save'), 'tombol aksi tetap di luar lipatan');
  // Order modal TIDAK dilipat statis (sudah ditangani pwa-ux-performance saat runtime)
  assert.doesNotMatch(modals, /orderCustFold/);
});

test('S3223: _syncFoldAutoOpen membuka lipatan bila select bernilai non-kosong (hanya data-fold-select)', () => {
  const nav = rd('modules/shared/modal-navigasi.js');
  assert.match(nav, /hasAttribute\('data-fold-select'\)/);
  const fn = nav.slice(nav.indexOf('function _syncFoldAutoOpen'), nav.indexOf('function openModal('));
  const mk = (val, sel, selAttr) => {
    const f = { value: val, tagName: 'INPUT' }; const s = { value: sel };
    const d = { open: false, hasAttribute: n => n === 'data-fold-select' && selAttr, querySelectorAll: q => (q.startsWith('select') ? [s] : [f]) };
    const root = { querySelectorAll: () => [d] };
    new Function('root', 'reset', fn + '; _syncFoldAutoOpen(root,reset);')(root, true);
    return d.open;
  };
  assert.strictEqual(mk('', '', true), false);
  assert.strictEqual(mk('', 'akun1', true), true);
  assert.strictEqual(mk('', 'akun1', false), false, 'tanpa atribut, select diabaikan (perilaku lama)');
  assert.strictEqual(mk('teks', '', false), true);
});
