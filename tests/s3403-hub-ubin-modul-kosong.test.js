'use strict';
// S3403: ubin Hub Fitur untuk modul kosong (Dana Pendidikan, Pengingat, AI chat)
// diganti baris chip "＋ nama"; muncul lagi sebagai ubin begitu data pertama ada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function boot(Dstate, favKeys) {
  const grid = { innerHTML: '' };
  const count = { textContent: '' };
  const calls = [];
  const sb = {
    console, setTimeout, clearTimeout, requestAnimationFrame: (f) => f(), JSON, Math, Date, Array, Object, String, Number, Set, Map, Promise,
    D: Dstate,
    escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    document: {
      getElementById: (id) => (id === 'dashboardHubGrid' ? grid : id === 'dashHubMainGridCount' ? count : null),
      querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    },
    localStorage: { getItem: () => null, setItem() {} },
    showPage: (p) => calls.push(['page', p]),
    PAGE_NAV_IDX: {},
    EduFund: { openModal: () => calls.push(['edu']) },
    openReminderModal: () => calls.push(['reminder']),
    DashboardHubFavorit: { isFav: (k) => (favKeys || []).includes(k), list: () => favKeys || [] },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('modules/dashboard-hub/dashboard-hub-registry.js') + '\nthis.FEATURE_REGISTRY = FEATURE_REGISTRY;', sb);
  let src = read('modules/dashboard-hub/dashboard-hub.js');
  // _dashHubIsFav bergantung pada modul favorit; sandbox diberi stub deterministik.
  src += '\nthis.__hero = DashboardHubHero; this.__hub = DashboardHub;';
  vm.runInContext(src.replace(/function _dashHubIsFav\([^)]*\)\s*\{[\s\S]*?\n\}/, 'function _dashHubIsFav(k){return (this.__fav||[]).indexOf(k)>-1;}'), sb);
  sb.__fav = favKeys || [];
  return { sb, grid, count, calls };
}

test('modul kosong: tiga ubin disembunyikan, diganti chip tambah', () => {
  const { sb, grid } = boot({ eduFunds: [], reminders: [], chatHistory: [] });
  sb.__hero.renderFeatureGrid();
  for (const k of ['per-edufund', 'per-pengingat', 'ai-chat']) {
    assert.ok(!grid.innerHTML.includes(`data-action="DashboardHub.open" data-args='[&quot;${k}&quot;]'`), `ubin ${k} harus tersembunyi`);
    assert.ok(grid.innerHTML.includes(`data-action="DashboardHub.addFirst" data-args='[&quot;${k}&quot;]'`), `chip ${k} harus ada`);
  }
  assert.ok(grid.innerHTML.includes('Belum dipakai:'));
});

test('ada data: ubin kembali tampil, chip hilang', () => {
  const { sb, grid } = boot({ eduFunds: [{ id: 1 }], reminders: [{ id: 2 }], chatHistory: [{ role: 'user', content: 'hai' }] });
  sb.__hero.renderFeatureGrid();
  for (const k of ['per-edufund', 'per-pengingat', 'ai-chat']) {
    assert.ok(grid.innerHTML.includes(`data-action="DashboardHub.open" data-args='[&quot;${k}&quot;]'`), `ubin ${k} harus tampil`);
  }
  assert.ok(!grid.innerHTML.includes('DashboardHub.addFirst'));
});

test('fitur kosong tapi sudah difavoritkan tetap tampil sebagai ubin', () => {
  const { sb, grid } = boot({ eduFunds: [], reminders: [], chatHistory: [] }, ['per-pengingat']);
  sb.__fav = ['per-pengingat'];
  sb.__hero.renderFeatureGrid();
  assert.ok(grid.innerHTML.includes(`data-action="DashboardHub.open" data-args='[&quot;per-pengingat&quot;]'`));
  assert.ok(!grid.innerHTML.includes(`DashboardHub.addFirst" data-args='[&quot;per-pengingat&quot;]'`));
});

test('badge & total menghitung hanya ubin yang tampil; registry tetap utuh', () => {
  const { sb, grid, count } = boot({ eduFunds: [], reminders: [], chatHistory: [] });
  const total = sb.FEATURE_REGISTRY.reduce((n, c) => n + c.features.length, 0);
  sb.__hero.renderFeatureGrid();
  assert.equal(count.textContent, String(total - 3));
  assert.equal(sb.FEATURE_REGISTRY.reduce((n, c) => n + c.features.length, 0), total);
});

test('addFirst membuka pembuat data pertama langsung', () => {
  const { sb, calls } = boot({ eduFunds: [], reminders: [], chatHistory: [] });
  sb.__hub.addFirst('per-edufund');
  sb.__hub.addFirst('per-pengingat');
  assert.deepEqual(calls.filter((c) => c[0] !== 'page'), [['edu'], ['reminder']]);
  sb.__hub.addFirst('ai-chat');
  assert.ok(calls.some((c) => c[0] === 'page' && c[1] === 'ai'));
});

test('S3404: pengingat contoh bawaan dihapus; delReminder memakai indeks asli', () => {
  const src = fs.readFileSync(path.join(ROOT, 'modules/shared/modules-render-b.js'), 'utf8');
  assert.ok(!/Bayar BPJS|Bayar Wifi Pekalongan|Konfirmasi order Shop/.test(src));
  const el = { innerHTML: '' };
  const sb = { D: { reminders: [] }, document: { getElementById: () => el }, escapeHtml: (s) => String(s), JSON };
  vm.createContext(sb);
  const m = src.match(/function renderReminder\(\)\{[\s\S]*?\n\}\n/)[0];
  vm.runInContext(m + '\nthis.r=renderReminder;', sb);
  sb.r();
  assert.equal(el.innerHTML, '');
  sb.D.reminders = [{ title: 'A', desc: 'x', color: 'red' }];
  sb.r();
  assert.ok(el.innerHTML.includes('data-args="[0]"'));
});

test('S3405: daftar Dana Pendidikan kosong disembunyikan (tombol tambah tetap di HTML)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'modules/finance/edukasi-dana.js'), 'utf8');
  assert.ok(!src.includes('Belum ada rencana dana pendidikan'));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('<div id="eduFundList"></div>'));
  assert.ok(html.includes('data-action="EduFund.openModal" aria-label="Edit/Buka">+ Tambah Dana Pendidikan'));
});
