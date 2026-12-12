// S3201 — lanjutan audit UI browser 2026-12-07: pagar regresi font 16px untuk kolom isian di layar sentuh.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'docs/css-annotated/modern-ui-layer.annotated.css'), 'utf8');
const blok = css.slice(css.indexOf('S3201 — Lanjutan audit UI browser'), css.indexOf('/* M32 '));

test('S3201-1: .fi/.fs dan #chatInput 16px di <=1023px', () => {
  assert.ok(blok.length > 0, 'blok S3201 harus ada');
  assert.match(blok, /@media \(max-width: 1023px\)/);
  assert.match(blok, /\.fi:not[\s\S]*.fs[\s\S]*#chatInput[\s\S]*#laporanPeriodeSelect[^}]*font-size: 16px/);
});
test('S3201-2: blok tema-netral dan tanpa selector [data-action] (kontrak S2103)', () => {
  assert.ok(!/\[data-action/.test(blok));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(blok));
});
test('S3201-3: blok S3200 tetap ada (akumulatif)', () => {
  assert.ok(css.includes('S3200 — Audit UI browser 2026-12-07'));
});
