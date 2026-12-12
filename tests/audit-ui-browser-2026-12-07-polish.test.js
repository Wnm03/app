// S3200 — audit UI browser 2026-12-07: pagar regresi untuk perbaikan tampilan + pengaman NaN.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = R('docs/css-annotated/modern-ui-layer.annotated.css');
const blok = css.slice(css.indexOf('S3200 — Audit UI browser 2026-12-07'), css.indexOf('/* M32 '));

test('S3200-1: input/select 14px dinaikkan ke 16px di layar sentuh (cegah zoom iOS)', () => {
  assert.ok(blok.length > 0, 'blok S3200 harus ada');
  for (const id of ['kasirSearch', 'kasirAcc', 'cnPeriodeSelect']) assert.match(blok, new RegExp('#' + id + '[\\s\\S]*font-size: 16px'));
  assert.match(blok, /@media \(max-width: 1023px\)/);
});
test('S3200-2: tab Advisor boleh membungkus; nama fitur 3 baris di <=380px', () => {
  assert.match(blok, /advisorTabBtn-[^{]*\{[^}]*white-space: normal/);
  assert.match(blok, /max-width: 380px[\s\S]*line-clamp: 3/);
});
test('S3200-3: persentase target dan grafik servis kebal terhadap data tak lengkap', () => {
  assert.match(R('modules/shared/modules-render-b.js'), /const pct=t\.amount>0&&Number\.isFinite\(saved\)\?/);
  assert.match(R('modules/vehicle/sparepart-servis-ui.js'), /const _cv=c=>Number\.isFinite\(c\.value\)\?c\.value:0;/);
});
test('S3200: blok tema-netral dan tanpa selector [data-action] (kontrak S2103)', () => {
  assert.ok(!/\[data-action/.test(blok));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(blok));
});
