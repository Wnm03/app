'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'docs/css-annotated/modern-ui-layer.annotated.css'), 'utf8');

test('Minimal polish: blok M1–M9 ada', () => {
  assert.ok(css.includes('MINIMAL POLISH 2026-12-02'));
  for (const k of ['M1 ', 'M2 ', 'M3 ', 'M4 ', 'M5 ', 'M6 ', 'M7 ', 'M8 ', 'M9 ']) assert.ok(css.includes('/* ' + k), k);
});
test('Minimal polish: hero Shop disembunyikan visual (bukan display:none) agar nama aksesibel tetap ada', () => {
  assert.ok(/#page-shop \.pwa-domain-hero \.pwa-domain-hero-main\s*\{[^}]*clip:\s*rect\(0 0 0 0\)/.test(css));
});
test('Minimal polish: hero Pajak & Mobil hanya disembunyikan via CSS', () => {
  assert.ok(/#page-pajak \.pwa-domain-hero,\s*#page-carnotes \.pwa-domain-hero\s*\{\s*display:\s*none/.test(css));
});

test('Minimal polish M10–M14: aturan lanjutan ada', () => {
  for (const k of ['M10 ', 'M11 ', 'M12 ', 'M13 ', 'M14 ']) assert.ok(css.includes('/* ' + k), k);
  assert.ok(!/acc-card-edit\s*,\s*html body \.acc-card-del\s*\{\s*position:\s*relative/.test(css), 'jangan menimpa position:absolute ikon akun');
});
