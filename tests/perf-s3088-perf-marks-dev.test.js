'use strict';
// S3088: perf-marks.js — penanda performa mode dev; tidak boleh mengubah perilaku fungsi yang dibungkus.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'modules/shared/perf-marks.js'), 'utf8');

function boot(extra = {}) {
  const measures = [];
  const win = Object.assign({
    performance: { now: () => Date.now(), measure: (n, o) => measures.push([n, o]) },
    setTimeout: () => 0,
  }, extra);
  win.window = win; win.globalThis = win;
  vm.runInNewContext(src, win);
  return { win, measures };
}

test('membungkus refreshCurrentPage: hasil, this, argumen dan exception tetap', () => {
  let seen;
  const o = { refreshCurrentPage: function (a, b) { seen = [this, a, b]; return a + b; }, save: function () { throw new Error('boom'); } };
  const { win, measures } = boot({ refreshCurrentPage: o.refreshCurrentPage, save: o.save });
  assert.equal(win.refreshCurrentPage.call(o, 2, 3), 5);
  assert.deepEqual([seen[0] === o, seen[1], seen[2]], [true, 2, 3]);
  assert.throws(() => win.save(), /boom/);
  const s = win.__kwPerf.summary();
  assert.equal(s.fungsi.refreshCurrentPage.n, 1);
  assert.equal(s.fungsi.save.n, 1, 'durasi dicatat juga saat exception');
  assert.ok(measures.some((m) => m[0] === 'kw:refreshCurrentPage'));
});

test('membungkus DashboardHub.renderSection pada objek; target hilang -> TIDAK terpasang, tanpa error', () => {
  const { win } = boot({ DashboardHub: { renderSection: (t) => t + '!' } });
  assert.equal(win.DashboardHub.renderSection('x'), 'x!');
  const st = win.__kwPerf.status().join('|');
  assert.match(st, /DashboardHub\.renderSection: terpasang/);
  assert.match(st, /save: TIDAK terpasang/);
});

test('attach() memasang target yang baru muncul; idempoten (tidak dibungkus dua kali)', () => {
  const { win } = boot();
  win.save = () => 1;
  win.__kwPerf.attach(); win.__kwPerf.attach();
  win.save(); win.save();
  assert.equal(win.__kwPerf.summary().fungsi.save.n, 2);
});

test('reset() mengosongkan catatan', () => {
  const { win } = boot({ save: () => 1 });
  win.save(); win.__kwPerf.reset();
  assert.equal(JSON.stringify(win.__kwPerf.summary().fungsi), '{}');
});

test('tidak ada performance -> tidak memasang apa pun', () => {
  const win = { setTimeout: () => 0 }; win.window = win; win.globalThis = win;
  vm.runInNewContext(src, win);
  assert.equal(win.__kwPerf, undefined);
});

test('dev-only: loader di boot-early.js berada di dalam guard dev; tidak diprecache; tidak di bundle', () => {
  const boot = fs.readFileSync(path.join(root, 'modules/shared/boot-early.js'), 'utf8');
  const i = boot.indexOf("if(!dev)return;");
  const j = boot.indexOf("modules/shared/perf-marks.js");
  assert.ok(i > -1 && j > i, 'loader perf-marks harus setelah guard if(!dev)return');
  assert.ok(!fs.readFileSync(path.join(root, 'sw.js'), 'utf8').includes('perf-marks'), 'jangan diprecache');
  assert.ok(!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('perf-marks'), 'jangan dirujuk langsung di HTML');
  assert.ok(!fs.readFileSync(path.join(root, 'scripts/build.js'), 'utf8').includes('perf-marks'), 'jangan masuk bundle');
});
