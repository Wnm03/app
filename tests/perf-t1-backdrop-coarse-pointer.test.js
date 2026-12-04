'use strict';
// PERF T1 (v3083): di layar sentuh, header/nav/overlay tidak boleh memakai backdrop-filter.
// Regresi yang dijaga: guard lama (styles.css, specificity 0,1,0) kalah dari `#mainHeader.header, nav.nav#mainNav`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'modern-ui-layer.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const marker = '@media (hover: none) and (pointer: coarse)';

function coarseBlock() {
  const i = css.lastIndexOf(marker);
  assert.ok(i > 0, 'blok @media coarse T1 harus ada di modern-ui-layer.css');
  let depth = 0, j = css.indexOf('{', i);
  const start = j;
  for (; j < css.length; j++) {
    if (css[j] === '{') depth++;
    else if (css[j] === '}') { depth--; if (depth === 0) break; }
  }
  return { start: i, text: css.slice(start + 1, j) };
}

test('T1: blok coarse mematikan backdrop-filter untuk selector ber-ID header & nav', () => {
  const { text } = coarseBlock();
  assert.match(text, /#mainHeader\.header/);
  assert.match(text, /nav\.nav#mainNav/);
  assert.match(text, /backdrop-filter:\s*none/);
  assert.match(text, /-webkit-backdrop-filter:\s*none/);
  assert.match(text, /\.overlay\s*\{[^}]*backdrop-filter:\s*none/);
});

test('T1: blok coarse berada SETELAH semua rule blur ber-ID (menang di kaskade)', () => {
  const { start } = coarseBlock();
  const re = /(#mainHeader\.header|nav\.nav#mainNav|body\[data-theme\] \.nav)[^{}]*\{[^}]*blur\(/g;
  let m, last = -1;
  while ((m = re.exec(css))) last = m.index;
  assert.ok(last >= 0 && last < start, 'rule blur ber-ID harus muncul sebelum blok coarse');
});

test('T1: tidak ada rule blur ber-ID di luar @media setelah blok coarse', () => {
  const { start } = coarseBlock();
  const tail = css.slice(start + 1);
  assert.doesNotMatch(tail.replace(/@media[^{]*\{[\s\S]*?\n\}/g, ''), /#mainHeader[^{}]*\{[^}]*blur\(/);
});

test('T1: desktop (pointer:fine) tetap punya blur di rule dasar', () => {
  assert.match(css, /#mainHeader\.header,\s*nav\.nav#mainNav\s*\{[^}]*backdrop-filter:\s*saturate\(160%\)\s*blur\(14px\)/);
});

test('T1: will-change statis pada .card dimatikan di layar sentuh', () => {
  const { text } = coarseBlock();
  assert.match(text, /\.card\s*\{\s*will-change:\s*auto/);
});
