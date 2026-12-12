'use strict';
// S3102 — Fase 1B audit UI: merah hanya untuk bahaya nyata (gauge BBM) + kontrak blok CSS S3102.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'docs/css-annotated/modern-ui-layer.annotated.css'), 'utf8');
const block = css.slice(css.indexOf('/* ===== S3102 FASE 1B'));

function gaugeHtml(liter, reserveLiter) {
  const ctx = loadSource(['modules/vehicle/fuel-card.js'], {
    escapeHtml: (s) => String(s),
    D: {},
    FuelTankProfile: { get: () => ({ tankCapacityLiter: 10, fuelBarCount: 10, reserveLiter }) },
    FuelGaugeEngine: { calculateFuelBar: (vid, l) => ({ ok: true, bar: l }) },
    FuelStateEstimator: { estimateCurrentLiter: () => ({ ok: true, liter, estimationLimited: false }) },
  }, ['FuelCard']);
  return ctx.FuelCard._gaugeHtml('v1');
}

test('S3102 gauge BBM: tangki hampir penuh -> tidak ada segmen merah (cadangan)', () => {
  const html = gaugeHtml(8.7, 2);
  assert.match(html, /fbc-seg-fill/);
  assert.doesNotMatch(html, /fbc-seg-reserve/);
});

test('S3102 gauge BBM: level di zona cadangan -> segmen terisi merah, tidak ada hijau', () => {
  const html = gaugeHtml(1, 2);
  assert.match(html, /fbc-seg-reserve/);
  assert.doesNotMatch(html, /fbc-seg-fill/);
});

test('S3102 gauge BBM: tepat di batas cadangan dihitung cadangan', () => {
  const html = gaugeHtml(2, 2);
  assert.match(html, /fbc-seg-reserve/);
});

test('S3102 CSS: blok ada di akhir file dan hanya berisi aturan yang dijanjikan', () => {
  assert.ok(block.length > 200, 'blok S3102 tidak ditemukan');
  assert.match(block, /:is\(\.pwa-domain-page, #page-aset, #page-settings\) > \.cn-tabs > \.cn-tab\.active/);
  assert.match(block, /\.card-collapse:not\(\.open\) > \.card-collapse-head \{ margin-bottom: 0 !important; \}/);
  assert.match(block, /\.kasir-tile\.stock-out \{ border-left: 1px solid var\(--border\); \}/);
  assert.match(block, /#assetDashKategori \.budget-bar-fill \{ background: var\(--accent\) !important; \}/);
  assert.match(block, /@media \(prefers-reduced-motion: reduce\)/);
});

test('S3102 CSS: tidak menambah backdrop-filter, @import, url() atau aset baru', () => {
  assert.doesNotMatch(block, /backdrop-filter\s*:\s*(?!none)/);
  assert.doesNotMatch(block, /@import|url\(|@font-face/);
});

test('S3102 CSS: kurung kurawal seimbang di seluruh file', () => {
  const o = (css.match(/\{/g) || []).length;
  const c = (css.match(/\}/g) || []).length;
  assert.equal(o, c);
});
