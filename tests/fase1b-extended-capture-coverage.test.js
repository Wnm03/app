'use strict';
// Static guard: the extended capture runner must cover the documented missing UI states.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const runner = fs.readFileSync(path.join(__dirname, '..', 'tools', 'capture-fase1b-extended.py'), 'utf8');

test('Fase 1B capture: all seven Finance tabs are represented in source and runner', () => {
  // S3104 P1: bar Uang kini 4 tombol utama (keuPrimaryTab); 7 panel lama dicapai lewat
  // chip pasangan (tagihan/utangpiutang) dan menu Lainnya (keuOpenMore). Runner tetap 7 tab lama.
  for (const p of ['ringkasan', 'transaksi', 'tagihan', 'lainnya']) {
    assert.match(html, new RegExp(`data-action=\"keuPrimaryTab\"[^>]*data-args='\\[\"${p}\"\\]'`), `keuPrimaryTab ${p}`);
  }
  for (const tab of ['tagihan', 'utangpiutang']) {
    assert.match(html, new RegExp(`data-action=\"setKeuanganTab\"[^>]*data-args='\\[\"${tab}\"\\]'`), `chip setKeuanganTab ${tab}`);
  }
  for (const k of ['budget', 'laporan', 'akun', 'asetproyek', 'pengaturan']) {
    assert.match(html, new RegExp(`data-action=\"keuOpenMore\"[^>]*data-args='\\[\"${k}\"\\]'`), `keuOpenMore ${k}`);
  }
  for (const tab of ['kelola', 'tagihan', 'budget', 'utangpiutang', 'asetproyek', 'laporan', 'akun']) {
    assert.ok(html.includes(`id="keuanganTab-${tab}"`), `panel keuanganTab-${tab} harus tetap ada`);
    assert.ok(runner.includes(`('${tab}'`), `runner missing Finance tab ${tab}`);
  }
});

test('Fase 1B capture: all eight Shop tabs are represented in source and runner', () => {
  // S3104 P1: bar Shop kini 5 tombol utama (shopPrimaryTab); sub-tab lama lewat chip pasangan.
  for (const p of ['kasir', 'produk', 'kulak', 'riwayat', 'laporan']) {
    assert.match(html, new RegExp(`data-action=\"shopPrimaryTab\"[^>]*data-args='\\[\"${p}\"\\]'`), `shopPrimaryTab ${p}`);
  }
  for (const tab of ['kasir', 'jual', 'etalase', 'produsen', 'riwayat', 'pelanggan', 'laporan', 'bi']) {
    assert.match(html, new RegExp(`data-action=\"setShopTab\"[^>]*data-args='\\[\"${tab}\"\\]'`), `chip setShopTab ${tab}`);
    assert.ok(html.includes(`id="shopTab-${tab}"`), `panel shopTab-${tab} harus tetap ada`);
    assert.ok(runner.includes(`('${tab}'`), `runner missing Shop tab ${tab}`);
  }
});

test('Fase 1B capture: report subtabs, transaction modal, viewport and evidence log are covered', () => {
  for (const tab of ['ringkasan', 'aruskas', 'transaksi', 'titipan']) assert.ok(runner.includes(`('${tab}'`));
  assert.match(runner, /openTxModal/);
  for (const vp of [390, 768, 1440]) assert.ok(runner.includes(String(vp)));
  assert.match(runner, /capture-report\.json/);
});
