// S3366 PERF: sub-tab Dana Titipan (#danaTitipanTabList) di Laporan hanya dirender saat sub-tab tampil.
// Perilaku: (1) renderLaporan() melewati renderInto('danaTitipanTabList') bila pane titipan tersembunyi,
// (2) setLaporanTab('titipan') mengisinya setelah pane ditampilkan, (3) pane tidak ada = perilaku lama.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');
const renderB = fs.readFileSync(path.join(ROOT, 'modules/shared/modules-render-b.js'), 'utf8');

function makeEl(id) {
  const set = new Set();
  return { id, style: {}, textContent: '', classList: {
    toggle(c, f) { const on = f !== undefined ? !!f : !set.has(c); if (on) set.add(c); else set.delete(c); },
    contains(c) { return set.has(c); }, add(c) { set.add(c); }, remove(c) { set.delete(c); },
  } };
}
function makeDom() {
  const reg = new Map();
  return {
    getElementById(id) { if (!reg.has(id)) reg.set(id, makeEl(id)); return reg.get(id); },
    querySelectorAll() { return []; },
  };
}
function makeCtx(dom, calls) {
  return loadSource(['modules/finance/tx-list-cashflow.js'], {
    document: dom,
    renderLaporan: () => {},
    DanaTitipanPortfolioPresenter: { renderInto: (id) => calls.push(id) },
  }, ['setLaporanTab']);
}

test('S3366: renderLaporan menjaga renderInto(danaTitipanTabList) dengan cek pane titipan tersembunyi', () => {
  const guard = renderB.indexOf("const _titPaneEl=document.getElementById('laporanTab-titipan')");
  assert.ok(guard > 0, 'guard pane titipan harus ada');
  const call = renderB.indexOf("DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList')", guard);
  const cond = renderB.indexOf("if(!_titPaneEl||!_titPaneEl.classList.contains('u-dnone')){", guard);
  assert.ok(cond > guard && call > cond, 'renderInto harus berada di dalam guard');
  assert.ok(call - cond < 300, 'renderInto langsung di dalam guard');
});

test('S3366: setLaporanTab("titipan") mengisi #danaTitipanTabList setelah pane ditampilkan', () => {
  const dom = makeDom(); const calls = [];
  ['ringkasan', 'aruskas', 'transaksi', 'titipan'].forEach((t) => dom.getElementById('laporanTab-' + t));
  const ctx = makeCtx(dom, calls);
  ctx.setLaporanTab('titipan', null);
  assert.deepEqual(calls, ['danaTitipanTabList']);
  assert.equal(dom.getElementById('laporanTab-titipan').classList.contains('u-dnone'), false);
});

test('S3366: sub-tab lain TIDAK memicu render titipan', () => {
  const dom = makeDom(); const calls = [];
  ['ringkasan', 'aruskas', 'transaksi', 'titipan'].forEach((t) => dom.getElementById('laporanTab-' + t));
  const ctx = makeCtx(dom, calls);
  ['ringkasan', 'aruskas', 'transaksi'].forEach((t) => ctx.setLaporanTab(t, null));
  assert.deepEqual(calls, []);
});

test('S3366: tiap membuka sub-tab titipan merender ulang (selalu segar)', () => {
  const dom = makeDom(); const calls = [];
  ['ringkasan', 'aruskas', 'transaksi', 'titipan'].forEach((t) => dom.getElementById('laporanTab-' + t));
  const ctx = makeCtx(dom, calls);
  ctx.setLaporanTab('titipan', null); ctx.setLaporanTab('ringkasan', null); ctx.setLaporanTab('titipan', null);
  assert.equal(calls.length, 2);
});

test('S3366: setLaporanTab("titipan") tanpa pane titipan di DOM tidak throw dan tidak render', () => {
  const calls = [];
  const reg = new Map();
  const dom = { getElementById(id) { if (id === 'laporanTab-titipan') return null; if (!reg.has(id)) reg.set(id, makeEl(id)); return reg.get(id); }, querySelectorAll() { return []; } };
  const ctx = makeCtx(dom, calls);
  assert.doesNotThrow(() => ctx.setLaporanTab('titipan', null));
  assert.deepEqual(calls, []);
});
