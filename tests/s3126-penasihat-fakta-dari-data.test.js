'use strict';
// tests/s3126-penasihat-fakta-dari-data.test.js
// S3126 (audit penasihat profesional A1-A3): fakta penasihat AI harus berasal dari DATA, bukan teks hardcode.
//  A1 -- prompt chat tidak lagi memuat "Dana darurat Rp 10jt ✅", "Kios Borobudur", "toko mebel Borobudur", "Pekalongan".
//  A2 -- proteksi (getProteksiStatus) & dana darurat (getDanaDaruratStatus) masuk prompt chat/laporan DAN AIContext.snapshot().
//  A3 -- kekayaan bersih di chat/laporan = Kekayaan.currentNetWorth() (SSOT sama dgn Dashboard), fallback rumus lama bila tak ada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fmtFull = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');

function loadDD(D, extra) {
  return loadSource(['modules/finance/cash-projection.js'],
    Object.assign({ D, totalSaldoAkun: () => 0 }, extra || {}),
    ['getDanaDaruratStatus']);
}
function loadChat(D, extra) {
  return loadSource(['ai-chat.js'],
    Object.assign({ D, fmtFull, escapeHtml: (s) => String(s), save: () => {} }, extra || {}),
    ['chatNetWorthSSOT', 'chatDanaDaruratText', 'chatProteksiText', 'chatProfilText']);
}

// ---------- getDanaDaruratStatus ----------
test('getDanaDaruratStatus: 11jt dari 35,06jt, pengeluaran 3,72jt/bln -> 31%, ±3 bulan, BELUM aman', () => {
  const D = { targets: [{ id: 1, name: 'Dana Darurat', amount: 35056964, saved: 11000000, isDanaDarurat: true }] };
  const r = loadDD(D, { suggestEmergencyFundTarget: () => ({ ok: true, monthlyExpenseAvg: 3719657 }) }).getDanaDaruratStatus();
  assert.equal(r.ada, true);
  assert.equal(r.pct, 31);
  assert.equal(r.aman, false);
  assert.ok(Math.abs(r.bulanCakup - 2.957) < 0.01);
});

test('getDanaDaruratStatus: tanpa target -> ada:false; saved>=target -> aman; accountId memakai saldo akun', () => {
  assert.equal(loadDD({ targets: [] }).getDanaDaruratStatus().ada, false);
  const ok = loadDD({ targets: [{ amount: 1000, saved: 1500, isDanaDarurat: true }] }).getDanaDaruratStatus();
  assert.equal(ok.aman, true);
  assert.equal(ok.bulanCakup, null);                          // tanpa suggestEmergencyFundTarget -> tidak ada klaim bulan
  const viaAcc = loadDD({ targets: [{ amount: 1000, saved: 0, accountId: 'a1', isDanaDarurat: true }] }, { recalcAccBalance: () => 400 }).getDanaDaruratStatus();
  assert.equal(viaAcc.saved, 400);
  assert.equal(viaAcc.pct, 40);
});

// ---------- teks prompt ----------
test('chatDanaDaruratText: menyebut persen & BELUM tercapai, tidak ada centang aman', () => {
  const st = { ada: true, saved: 11000000, target: 35056964, pct: 31, bulanCakup: 2.96, pengeluaranBulanan: 3719657, aman: false };
  const t = loadChat({ profile: {} }, { getDanaDaruratStatus: () => st }).chatDanaDaruratText();
  assert.match(t, /31%/);
  assert.match(t, /BELUM tercapai/);
  assert.match(t, /2,9 bulan|3,0 bulan/);
  assert.ok(!t.includes('✅'));
});

test('chatDanaDaruratText: tanpa target -> larangan menyimpulkan aman; fungsi belum dimuat -> aman tanpa throw', () => {
  const none = loadChat({ profile: {} }, { getDanaDaruratStatus: () => ({ ada: false }) }).chatDanaDaruratText();
  assert.match(none, /Belum ada Target Dana Darurat/);
  assert.match(loadChat({ profile: {} }).chatDanaDaruratText(), /belum tersedia/);
});

test('chatProteksiText: memuat tanggungan, BPJS/asuransi, polis, dan catatan "belum terlihat bukan berarti tidak punya"', () => {
  const s = { tanggungan: 2, bpjs: { ada: true, sumber: 'tagihan' }, asuransi: { ada: false }, pesan: 'Ada 2 tanggungan, tetapi belum terlihat tagihan/pembayaran asuransi di catatan.',
    polis: { total: 1, list: [{ nama: 'Prudential', jenis: 'jiwa', status: 'aktif', pertanggungan: 500000000 }] } };
  const t = loadChat({ profile: {} }, { getProteksiStatus: () => s }).chatProteksiText();
  assert.match(t, /tanggungan 2 orang/);
  assert.match(t, /BPJS: terlihat \(tagihan\)/);
  assert.match(t, /Asuransi: belum terlihat/);
  assert.match(t, /Prudential \(jiwa, aktif, UP/);
  assert.match(t, /BUKAN berarti tidak punya/);
  const kosong = loadChat({ profile: {} }, { getProteksiStatus: () => ({ tanggungan: 0, bpjs: { ada: false }, asuransi: { ada: false }, polis: { total: 0, list: [] }, pesan: '' }) }).chatProteksiText();
  assert.match(kosong, /Polis resmi tercatat: belum ada/);
});

test('chatProfilText: dari data profil, tidak berasumsi pekerjaan/domisili', () => {
  const t = loadChat({ profile: { statusPekerjaan: 'karyawan', statusKawin: true, tanggungan: 2, tanggalLahir: null } }).chatProfilText();
  assert.match(t, /karyawan/);
  assert.match(t, /menikah/);
  assert.match(t, /2 tanggungan/);
  assert.match(t, /tanggal lahir belum diisi/);
  assert.match(t, /Jangan berasumsi/);
});

// ---------- A3: SSOT kekayaan bersih ----------
test('chatNetWorthSSOT: pakai Kekayaan.currentNetWorth() bila ada, fallback bila tidak/NaN/throw', () => {
  const withK = loadChat({ profile: {} }, { Kekayaan: { currentNetWorth: () => 333034265 } });
  assert.equal(withK.chatNetWorthSSOT(1), 333034265);
  assert.equal(loadChat({ profile: {} }).chatNetWorthSSOT(7), 7);
  assert.equal(loadChat({ profile: {} }, { Kekayaan: { currentNetWorth: () => NaN } }).chatNetWorthSSOT(8), 8);
  assert.equal(loadChat({ profile: {} }, { Kekayaan: { currentNetWorth: () => { throw new Error('x'); } } }).chatNetWorthSSOT(9), 9);
});

// ---------- regresi sumber ----------
test('ai-chat.js: fakta hardcode usang hilang; kerangka nasihat & SSOT terpasang di chat DAN widget', () => {
  const src = read('ai-chat.js');
  ['Rp 10jt (BKK)', 'Kios Borobudur', 'toko mebel Borobudur', 'Pekalongan', 'RDPU Bibit'].forEach((s) => assert.ok(!src.includes(s), 'masih ada: ' + s));
  assert.match(src, /KERANGKA NASIHAT/);
  assert.match(src, /bukan nasihat investasi berlisensi/);
  assert.equal((src.match(/chatNetWorthSSOT\(totalSaldoAkun\(\)/g) || []).length, 2);   // chat + widget
  assert.match(src, /PROTEKSI \(BPJS\/asuransi\): \$\{chatProteksiText\(\)\}/);
  assert.match(src, /- Dana darurat: \$\{c\.ddInfo\}/);
  assert.match(src, /- Proteksi \(BPJS\/asuransi\): \$\{c\.proteksiInfo\}/);
});

// ---------- AIContext ----------
test('AIContext.snapshot(): memuat proteksi & cadangan; available:false bila fungsi belum dimuat', () => {
  const ctx = loadSource(['modules/ai/ai-core.js'], {
    D: { profile: {}, targets: [] },
    getProteksiStatus: () => ({ tanggungan: 2, bpjs: { ada: true }, asuransi: { ada: false }, polis: { total: 0, list: [] }, lengkap: false }),
    getDanaDaruratStatus: () => ({ ada: true, saved: 11000000, target: 35056964, pct: 31, bulanCakup: 2.96, aman: false }),
  }, ['AIContext']);
  const s = ctx.AIContext.snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(s.proteksi)), { available: true, tanggungan: 2, bpjsTerlihat: true, asuransiTerlihat: false, polisTercatat: 0, lengkap: false });
  assert.equal(s.cadangan.persen, 31);
  assert.equal(s.cadangan.tercapai, false);
  const bare = loadSource(['modules/ai/ai-core.js'], { D: { profile: {} } }, ['AIContext']).AIContext.snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(bare.proteksi)), { available: false });
  assert.deepEqual(JSON.parse(JSON.stringify(bare.cadangan)), { available: false });
});
