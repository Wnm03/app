'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const aset = read('modules/asset/aset-misc.js');
const chat = read('ai-chat.js');
const m26 = css.slice(css.indexOf('/* M26 '));

test('M26: blok CSS ada setelah M25 dan di akhir berkas, tema-netral', () => {
  assert.ok(css.indexOf('/* M25 ') > 0 && css.indexOf('/* M26 ') > css.indexOf('/* M25 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m26), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m26), 'tanpa [data-action]');
});

test('M26-1: titik dekoratif ruang kerja disembunyikan (aria-hidden di markup)', () => {
  assert.ok(/\.pwa-workspace-dot \{ display: none; \}/.test(m26));
  assert.ok(read('index.html').includes('class="pwa-workspace-dot" aria-hidden="true"'));
});

test('M26-2: Dasbor Aset — tile ke-3 selebar baris di kartu sempit (container query), grid dasar tidak diubah', () => {
  assert.ok(/#assetDashboard \{ container-type: inline-size; \}/.test(m26));
  assert.ok(/@container \(max-width: 473px\)[\s\S]*nth-child\(3\):last-child \{ grid-column: 1 \/ -1; \}/.test(m26));
  assert.ok(css.includes('#assetDashboard .budget-summary-grid,#assetInvestasiDashboard .budget-summary-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));}'), 'grid auto-fit 150px berubah: sinkronkan ambang 473px (3x150 + 2x12 + padding)');
});

test('M26-3: label performa aset — tunggal "Performa", negatif "Penurunan terkecil", positif "Performa terbaik"', () => {
  const label = (n, pct) => n === 1 ? 'Performa' : (pct < 0 ? 'Penurunan terkecil' : 'Performa terbaik');
  assert.ok(aset.includes("const _perfLabel=tracked.length===1?'Performa':(best.pct<0?'Penurunan terkecil':'Performa terbaik');"));
  assert.strictEqual(label(1, -33.3), 'Performa');
  assert.strictEqual(label(3, -2), 'Penurunan terkecil');
  assert.strictEqual(label(3, 5), 'Performa terbaik');
});

test('M26-4: sapaan chat AI — maks 3 pengingat + ringkasan sisa, semua di-escape', () => {
  assert.ok(chat.includes('const _CHAT_REMINDER_MAX=3;'));
  assert.ok(chat.includes('reminders.slice(0,_CHAT_REMINDER_MAX).map(r=>`• ${escapeHtml(r)}`)'));
  assert.ok(chat.includes('reminders.length-_CHAT_REMINDER_MAX'));
  const run = (n) => { const r = Array.from({ length: n }, (_, i) => 'r' + i); let l = r.slice(0, 3).join('|'); if (r.length > 3) l += '+' + (r.length - 3); return l; };
  assert.strictEqual(run(2), 'r0|r1');
  assert.strictEqual(run(7), 'r0|r1|r2+4');
});
