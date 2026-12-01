const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const src = fs.readFileSync('modules/shared/profil-pengaturan.js', 'utf8');
const m = src.match(/function _hintRibuan\(v\)\{[\s\S]*?\n\}/);
const mAngka = src.match(/function _angkaNominal\(v\)\{[\s\S]*?\n\}/);

test('petunjuk ribuan: _hintRibuan memformat angka tanpa mengubah input', () => {
  assert.ok(m, '_hintRibuan harus ada');
  const f = new Function(mAngka[0] + m[0] + '; return _hintRibuan;')();
  assert.equal(f('65000'), '= Rp 65.000');
  assert.equal(f(500000), '= Rp 500.000');
  assert.equal(f('139000'), '= Rp 139.000');
  assert.equal(f(''), '');
  assert.equal(f('0'), '');
  assert.equal(f('abc'), '');
  assert.equal(f(null), '');
});

test('petunjuk ribuan: field nominal Pengaturan terdaftar dan render memanggil updateMoneyHints', () => {
  for (const id of ['sGaji', 'sGajiPokokMingguan', 'sGajiBulananTetap', 'sKirim', 'sTarifMinggu']) {
    assert.ok(src.includes("'" + id + "'"), id);
  }
  const render = fs.readFileSync('modules/shared/modules-render-b.js', 'utf8');
  assert.ok(render.includes("updateMoneyHints"));
});

test('field nominal: "65.000" terbaca 65000, teks bukan angka NaN, desimal/ekspresi tidak salah baca', () => {
  assert.ok(mAngka, '_angkaNominal harus ada');
  const f = new Function(mAngka[0] + '; return _angkaNominal;')();
  assert.equal(f('65.000'), 65000);
  assert.equal(f('1.250.000'), 1250000);
  assert.equal(f('65000'), 65000);
  assert.equal(f(' 500000 '), 500000);
  assert.ok(Number.isNaN(f('')));
  assert.ok(Number.isNaN(f('abc')));
  assert.ok(Number.isNaN(f('50000+15000')));
  assert.ok(Number.isNaN(f('65.00')));
});

test('field nominal Pengaturan bertipe text numeric dan semua pembaca memakai _angkaNominal', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  for (const id of ['sGaji', 'sGajiPokokMingguan', 'sGajiBulananTetap', 'sKirim', 'sTarifMinggu']) {
    assert.match(html, new RegExp('id="' + id + '" type="text" inputmode="numeric"'), id);
  }
  assert.ok(!/parseInt\(sGajiPokokMingguanEl\.value\)/.test(src));
  assert.ok(!/parseInt\(sGajiBulananTetapEl\.value\)/.test(src));
});
