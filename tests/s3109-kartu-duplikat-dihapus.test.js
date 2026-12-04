'use strict';
// S3109: kartu duplikat diminimalkan tanpa menghilangkan informasi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const render = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modules-render-b.js'), 'utf8');
const fd = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/finance-dashboard.js'), 'utf8');

test('kartu Financial Forecast dihapus, Proyeksi Kas (pengganti) tetap ada', () => {
  assert.equal(html.includes('id="forecastWrap"'), false);
  assert.equal(html.includes('id="forecastGrid"'), false);
  assert.equal(html.includes('id="cashflowProjWrap"'), true);
  assert.equal(/FinancialForecastPresenter\.render\(\)/.test(render), false);
});
test('findash: tile skor kesehatan dihapus (kartu Financial Health Score tetap), sparepart 1 kartu', () => {
  assert.equal(fd.includes('this._healthCard('), false);
  assert.equal(html.includes('id="financialHealthScoreWrap"'), true);
  assert.equal((fd.match(/icon: '/g) || []).length > 0, true);
  assert.equal(/Total Pembelian Sparepart|Tren Pemakaian Bulanan/.test(fd), false);
});
