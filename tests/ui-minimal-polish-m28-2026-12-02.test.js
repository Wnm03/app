'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Pola mojibake UTF-8 yang terbaca sebagai Latin-1 (mis. "â" + karakter kontrol, "ð" + 3 byte, "Ã" + 1 byte).
const MOJIBAKE = /[\u00f0-\u00f4][\u0080-\u00bf]{3}|[\u00e0-\u00ef][\u0080-\u00bf]{2}|[\u00c2-\u00df][\u0080-\u00bf]/;

// Bundle hasil esbuild menulis karakter itu sebagai escape teks, mis. \\xE2\\x98\\x91 (bukan karakter aslinya).
const MOJIBAKE_ESC = /\\x(?:C[2-9A-F]|D[0-9A-F]|E[0-9A-F]|F[0-4])\\x[89AB][0-9A-F]/i;

function listJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listJs(rel));
    else if (e.name.endsWith('.js')) out.push(rel);
  }
  return out;
}

test('M28-1: teks modal Katalog/BBM/Speedometer sudah emoji yang benar (bukan mojibake)', () => {
  const shared = read('modules/shared/modals.js');
  assert.ok(shared.includes('☑️ Pilih Semua'), 'Pilih Semua');
  assert.ok(shared.includes('✕ Kosongkan'), 'Kosongkan');
  assert.ok(shared.includes('⚠️ Harga belum diketahui — tap 🔄 Cek Update via AI atau isi manual.'), 'petunjuk harga BBM');
  assert.ok(shared.includes('❗ Sampai keluar reserve'), 'Sampai keluar reserve');
  const asset = read('modules/asset/modals.js');
  assert.ok(asset.includes('☑️ Pilih Semua'));
  assert.ok(asset.includes('✕ Kosongkan'));
});

test('M28-2: 3 checkbox Worth It punya aria-label; id dan handler tidak berubah', () => {
  for (const f of ['modules/shared/modals.js', 'modules/asset/modals.js']) {
    const s = read(f);
    for (const id of ['wiIsDiskon', 'wlIsDiskon', 'wlSudahPunya']) {
      const m = s.match(new RegExp('<input type=\\\\?"checkbox\\\\?" id=\\\\?"' + id + '\\\\?" aria-label=\\\\?"[^"\\\\]+\\\\?"'));
      assert.ok(m, f + ' ' + id + ' harus punya aria-label');
    }
  }
  const shared = read('modules/shared/modals.js');
  assert.ok(shared.includes('data-onchange=\\"WorthIt.toggleDiskon\\"'));
  assert.ok(shared.includes('data-onchange=\\"WorthIt.toggleDiskonList\\"'));
  assert.ok(shared.includes('data-onchange=\\"WorthIt.toggleSudahPunya\\"'));
});

test('M28-3: gerbang tanpa mojibake untuk seluruh modules/*.js dan kedua bundle', () => {
  const files = [...listJs('modules'), 'app-bundle-a.min.js', 'app-bundle-b.min.js'];
  const bad = [];
  for (const f of files) {
    const s = read(f);
    const m = s.match(MOJIBAKE) || s.match(MOJIBAKE_ESC);
    if (m) bad.push(f + ' @' + s.indexOf(m[0]) + ' ' + JSON.stringify(m[0]));
  }
  assert.deepStrictEqual(bad, [], 'mojibake ditemukan:\n' + bad.join('\n'));
});
