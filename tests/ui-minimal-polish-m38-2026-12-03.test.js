'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('M38: margin-bawah judul dilepas hanya bila isi kartu tertutup (root dan docs)', () => {
  for (const f of ['docs/css-annotated/modern-ui-layer.annotated.css']) {
    const css = read(f);
    const i = css.indexOf('M38 (audit UI kartu');
    assert.ok(i > 0, f);
    const blok = css.slice(i);
    assert.match(blok, /:has\(\+ \.card-collapse-body\.collapsed\)\s*\{\s*margin-bottom: 0 !important;\s*\}/, f);
    assert.ok(!/\.card-collapse-body(?!\.collapsed)[^.]*\{[^}]*margin-bottom/.test(blok.split('\n').slice(3).join('\n')), 'tidak menyentuh kartu terbuka');
  }
});
