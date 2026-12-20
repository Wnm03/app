'use strict';
// S3445b: daftar ID DOM "basi" di smoke-test dev harus tetap JUJUR. Banner merah [DEV] tidak boleh menyala karena ID lama yang sudah ditriase,
// tetapi ID yang kembali punya definisi (atau pembaca baru yang berisiko crash) harus memaksa daftar ini diperbarui.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const smoke = fs.readFileSync(path.join(ROOT, 'modules/shared/smoke-test.js'), 'utf8');
const arr = /var KNOWN_STALE_DOM_IDS = \[([\s\S]*?)\];/.exec(smoke);
const KNOWN = arr ? Array.from(arr[1].matchAll(/'([^']+)'/g)).map((m) => m[1]) : [];
const larr = /var KNOWN_LAZY_DOM_IDS = \[([\s\S]*?)\];/.exec(smoke);
const LAZY = larr ? Array.from(larr[1].matchAll(/'([^']+)'/g)).map((m) => m[1]) : [];
function sources() {
  const out = []; const skip = /(^|\/)(node_modules|backups|tests|docs|e2e|\.git)(\/|$)/;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const rel = path.relative(ROOT, path.join(d, e.name));
      if (skip.test(rel)) continue;
      if (e.isDirectory()) walk(path.join(d, e.name));
      else if (/\.(js|html)$/.test(e.name) && !/\.min\./.test(e.name) && e.name !== 'app_production.html') out.push([rel, fs.readFileSync(path.join(ROOT, rel), 'utf8')]);
    }
  })(ROOT);
  return out;
}
const SRC = sources();
const SRC_NO_SMOKE = SRC.filter(([f]) => f !== 'modules/shared/smoke-test.js');

test('daftar: 58 ID basi + 8 ID lazy, unik dan tidak tumpang tindih', () => {
  assert.strictEqual(KNOWN.length, 58); assert.strictEqual(LAZY.length, 8);
  assert.strictEqual(new Set(KNOWN.concat(LAZY)).size, 66);
});
test('ID lazy: definisinya MASIH ada di modul lazy yang dimaksud (kalau hilang, jadi hilang sungguhan)', () => {
  const where = { renovBhSave: 'modules/home/renovasi.js' };
  const bad = LAZY.filter((id) => {
    const f = where[id] || 'modules/asset/modals.js';
    const t = (SRC.find(([n]) => n === f) || [, ''])[1];
    return !new RegExp('\\bid=\\\\?([\'"])' + id + '\\\\?\\1').test(t);
  });
  assert.deepStrictEqual(bad, []);
});
test('tidak satu pun ID basi punya definisi di source (HTML statis, id="..", .id=, setAttribute)', () => {
  const defined = [];
  for (const id of KNOWN) {
    const re = new RegExp('\\bid=\\\\?([\'"])' + id + '\\\\?\\1|\\.id\\s*=\\s*\\\\?([\'"])' + id + '\\\\?\\2|setAttribute\\(\\s*[\'"]id[\'"]\\s*,\\s*[\'"]' + id + '[\'"]');
    const hit = SRC_NO_SMOKE.find(([, t]) => re.test(t));
    if (hit) defined.push(id + ' ← ' + hit[0]);
  }
  assert.deepStrictEqual(defined, [], 'ID ini kini punya definisi: keluarkan dari KNOWN_STALE_DOM_IDS di smoke-test.js');
});
test('tiap ID basi masih dirujuk getElementById() di suatu tempat (kalau tidak, hapus dari daftar)', () => {
  const orphan = KNOWN.filter((id) => !SRC_NO_SMOKE.some(([, t]) => new RegExp('getElementById\\(\\s*[\'"`]' + id + '[\'"`]\\s*\\)').test(t)));
  assert.deepStrictEqual(orphan, []);
});
test('tidak ada pembaca BARU yang langsung men-dereference ID basi (selain checkBills yang sudah dijaga lebih dulu)', () => {
  const allowed = { 'modules/finance/tagihan-kalender.js': ['billBannerTitle', 'billBannerSub'] };
  const bad = [];
  for (const [f, t] of SRC_NO_SMOKE) {
    for (const id of KNOWN) {
      const re = new RegExp('getElementById\\(\\s*[\'"`]' + id + '[\'"`]\\s*\\)\\s*\\.(?!\\?)', 'g');
      if (re.test(t) && !((allowed[f] || []).includes(id))) bad.push(f + ':' + id);
    }
  }
  assert.deepStrictEqual(bad, []);
  const tk = fs.readFileSync(path.join(ROOT, 'modules/finance/tagihan-kalender.js'), 'utf8');
  assert.ok(/function checkBills\(\)\{\s*const banner=document\.getElementById\('billBanner'\);\s*if\(!banner\)return;/.test(tk), 'checkBills harus keluar dulu bila #billBanner tak ada');
});
test('splitKnownStale: ID tertriase dipisah, ID baru tetap dilaporkan sebagai hilang', () => {
  const fn = /function splitKnownStale\(missing\) \{[\s\S]*?\n  \}/.exec(smoke);
  assert.ok(fn);
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext('var KNOWN_STALE_DOM_IDS=' + JSON.stringify(KNOWN) + ';var KNOWN_LAZY_DOM_IDS=' + JSON.stringify(LAZY) + ';' + fn[0] + ';this.r=splitKnownStale(["dashAccList","ldrNum","idRegresiBaru","servisChecklistBody","servisPartQtyWrap"]);', ctx);
  assert.deepStrictEqual(Array.from(ctx.r.fresh), ['idRegresiBaru']);
  assert.deepStrictEqual(Array.from(ctx.r.stale), ['dashAccList', 'ldrNum', 'servisChecklistBody']);
  assert.deepStrictEqual(Array.from(ctx.r.lazy), ['servisPartQtyWrap']);
});
test('pelaporan: banner & hitungan problems memakai ID baru saja; ID basi tampil sebagai catatan debug', () => {
  assert.ok(/result\.domMissing = _dm\.fresh;/.test(smoke) && /result\.domStale = _dm\.stale;/.test(smoke));
  assert.ok(/var problems = result\.domMissing\.length \+ result\.actionMissing\.length;/.test(smoke));
  assert.ok(/ID lazy sah \(tidak dihitung\)/.test(smoke) && /result\.domLazy = _dm\.lazy;/.test(smoke));
});
