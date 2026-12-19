'use strict';
// S3411: tombol/elemen interaktif yang isinya cuma ikon (✕, ★) wajib punya aria-label,
// baik di index.html maupun di template HTML dalam modules/*.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const pat = /<(button|div|span|a)\b([^<>]*?)>\s*([^<>A-Za-z0-9\s]{1,8})\s*<\/\1>/g;
function offenders(file) {
  const out = [];
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    let m; pat.lastIndex = 0;
    while ((m = pat.exec(l))) {
      const [, tag, at] = m;
      if ((at.includes('data-action') || at.includes('onclick') || tag === 'button') && !/aria-label|aria-hidden|title=/.test(at) && !/\$\{[^}]*$/.test(m[3])) out.push(path.relative(ROOT, file) + ':' + (i + 1));
    }
  });
  return out;
}
test('S3411: tombol ikon-saja di modules/*.js punya aria-label', () => {
  const files = walk(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && !f.endsWith('.min.js'));
  assert.deepStrictEqual(files.flatMap(offenders), []);
});
test('S3411: tombol ikon-saja di index.html punya aria-label', () => {
  assert.deepStrictEqual(offenders(path.join(ROOT, 'index.html')), []);
});
test('S3411: #dashHubDanaDaruratLine punya aria-label', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /id="dashHubDanaDaruratLine"[^>]*aria-label="[^"]+"/);
});
test('S3411: self-test mendaftarkan shopReturnModal & biDrillDownModal', () => {
  const s = fs.readFileSync(path.join(ROOT, 'self-test.js'), 'utf8');
  assert.ok(/id:'shopReturnModal'/.test(s) && /id:'biDrillDownModal'/.test(s));
});
