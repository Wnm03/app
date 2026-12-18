const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const order = fs.readFileSync('modules/shop/cobek-order.js', 'utf8');
const render = fs.readFileSync('modules/shared/modules-render.js', 'utf8');

test('Shop: kartu ringkasan dirender lewat Laporan.renderKpi (terpisah dari daftar riwayat)', () => {
  assert.match(order, /renderKpi\(inRangeArg\)\{/);
  // render() memakai renderKpi, bukan menghitung ulang sendiri
  assert.match(order, /render\(\)\{[\s\S]*?this\.renderKpi\(inRange\);/);
  for (const id of ['cTrip', 'cSet', 'cUntung']) {
    const m = order.match(new RegExp("getElementById\\('" + id + "'\\)"));
    assert.ok(m, id + ' harus diisi');
  }
  assert.ok(order.includes('Etalase.renderModalStat();'));
});

test('Shop: masuk halaman Shop selalu memanggil renderKpi, apa pun sub-tab aktifnya', () => {
  const i = render.indexOf("if(name==='shop'){");
  assert.ok(i > 0);
  const branch = render.slice(i, i + 900);
  const kpiAt = branch.indexOf('Laporan.renderKpi()');
  const tabAt = branch.indexOf("if(tab==='kasir')");
  assert.ok(kpiAt > 0 && tabAt > 0 && kpiAt < tabAt, 'renderKpi harus dipanggil sebelum percabangan sub-tab');
});

test('Shop: label kartu ringkasan menyebut periode aktif (bukan hanya angka)', () => {
  const i = order.indexOf('renderKpi(inRangeArg){');
  const body = order.slice(i, i + 2200);
  assert.match(body, /Hari ini[\s\S]*Bulan ini[\s\S]*Tahun ini/);
  // S3411: label diringkas "Total Untung" -> "Untung" (brief redesain Shop); yang dikunci tetap: label ikut periode aktif.
  assert.match(body, /'Untung'/);
});
