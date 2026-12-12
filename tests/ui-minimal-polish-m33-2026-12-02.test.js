'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m33 = css.slice(css.indexOf('/* M33 '));

test('M33: blok CSS ada setelah M32 dan di akhir berkas, tema-netral, ada komentar rollback', () => {
  assert.ok(css.indexOf('/* M33 ') > css.indexOf('/* M32 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m33), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m33), 'tanpa [data-action]');
  assert.ok(/hapus blok ini/.test(m33.split('\n')[0]));
});

test('M33-1: angka merah/hijau pratinjau onboarding memakai token uang tema; sumber onboarding.js (warna hard-coded) tidak berubah', () => {
  assert.ok(/#obPreviewBox b\[style\*="#ef4444"\] \{ color: var\(--money-neg\) !important; \}/.test(m33));
  assert.ok(/#obPreviewBox b\[style\*="#22c55e"\] \{ color: var\(--money-pos\) !important; \}/.test(m33));
  const src = read('modules/shared/onboarding.js');
  assert.ok(src.includes("'#22c55e':'#ef4444'"), 'selector atribut masih cocok dengan markup sumber');
  assert.ok(/--money-pos/.test(read('docs/css-annotated/styles.annotated.css')) && /--money-neg/.test(read('docs/css-annotated/styles.annotated.css')));
});
