'use strict';
// tests/s3127-peta-risiko-register.test.js
// S3127 (audit penasihat A4/A5/A6/A7): FinancialRiskDashboardAPI.riskRegister() = peta risiko berbobot (9 risiko),
// kartu + modal penjelasan awam + glosarium di presenter, dan peta risiko masuk prompt chat/laporan & AIContext.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const fmtFull = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const J = (x) => JSON.parse(JSON.stringify(x));

// Dunia "sehat": semua sumber tersedia & aman.
function sehat(over) {
  return Object.assign({
    D: { profile: { tanggungan: 0, tanggalLahir: '1990-01-01', polis: [{ jenis: 'jiwa' }] }, assets: [], accounts: [], eduFunds: [], assetAllocation: { risk: 'moderat' } },
    fmtFull,
    computeCashflowForecast: () => ({ incAvg: 5000000, expAvg: 3000000 }),
    getDanaDaruratStatus: () => ({ ada: true, saved: 30000000, target: 30000000, pct: 100, bulanCakup: 10, aman: true }),
    getProteksiStatus: () => ({ bpjs: { ada: true }, asuransi: { ada: true }, lengkap: true, polis: { total: 1 } }),
    getIncomeStability: () => ({ ok: true, level: 'stabil', cv: 0.1, months: [1, 2, 3], rekomendasiBulan: 3 }),
    DebtOptimizerAPI: { dsr: () => ({ ok: true, totalCicilan: 0, pct: 0 }) },
    DebtStrategy: { activeDebts: () => [] },
    saldoPribadiSafe: () => 10000000,
  }, over || {});
}
const load = (g) => loadSource(['modules/finance/financial-risk-dashboard-api.js'], g, ['FinancialRiskDashboardAPI']).FinancialRiskDashboardAPI;
const byId = (reg, id) => reg.find((r) => r.id === id);

test('register: dunia sehat -> 9 risiko tercantum, semua Rendah kecuali konsentrasi (tanpa aset = belum bisa dinilai)', () => {
  const reg = load(sehat()).riskRegister();
  assert.equal(reg.length, 9);
  reg.filter((r) => r.id !== 'konsentrasi_aset').forEach((r) => assert.equal(r.level, 'low', r.id));
});

test('register: tanpa aset -> konsentrasi "Belum bisa dinilai" (tidak ditebak)', () => {
  const r = byId(load(sehat()).riskRegister(), 'konsentrasi_aset');
  assert.equal(r.level, 'unknown');
  assert.equal(r.levelLabel, 'Belum bisa dinilai');
  assert.equal(r.yakin, 'kosong');
});

test('register: konsentrasi tanah 93% -> Tinggi + peringatan sulit dicairkan; 55% -> Sedang; 30% -> Rendah', () => {
  const mkD = (a, b) => ({ profile: {}, assets: [{ jenis: 'Tanah', nilai: a, ownership: 'SELF' }, { jenis: 'Emas', nilai: b, ownership: 'SELF' }], accounts: [], eduFunds: [], assetAllocation: {} });
  const t = (a, b) => byId(load(sehat({ D: mkD(a, b) })).riskRegister(), 'konsentrasi_aset');
  const hi = t(93, 7); assert.equal(hi.level, 'high'); assert.match(hi.alasan, /93%/); assert.match(hi.alasan, /sulit dicairkan/);
  assert.equal(t(55, 45).level, 'medium');
  assert.equal(t(30, 70).level, 'high');                                            // jenis terbesar 70% (Emas) -> Tinggi
  const split = loadSource(['modules/finance/financial-risk-dashboard-api.js'], sehat({ D: { profile: {}, assets: [{ jenis: 'Tanah', nilai: 40, ownership: 'SELF' }, { jenis: 'Emas', nilai: 30, ownership: 'SELF' }, { jenis: 'Kas', nilai: 30, ownership: 'SELF' }], accounts: [], eduFunds: [], assetAllocation: {} } }), ['FinancialRiskDashboardAPI']).FinancialRiskDashboardAPI;
  assert.equal(byId(split.riskRegister(), 'konsentrasi_aset').level, 'low');
});

test('register: aset yang sudah pindah ke Investasi tidak dihitung dobel', () => {
  const D = { profile: {}, assets: [{ jenis: 'Reksadana', nilai: 100, ownership: 'SELF', _migratedToInvestmentId: 'i1' }, { jenis: 'Tanah', nilai: 100, ownership: 'SELF' }], accounts: [], eduFunds: [], assetAllocation: {} };
  const r = byId(load(sehat({ D, Investment: { selfOwnedTotalValue: () => 100 } })).riskRegister(), 'konsentrasi_aset');
  assert.equal(r.persen, 50);                                                       // Tanah 100 vs Investasi 100 (Reksadana migrasi tidak dobel)
  assert.equal(r.level, 'medium');
});

test('register: dana darurat 2,3 bulan vs patokan 6 bulan (ada tanggungan) -> Tinggi; tanpa tanggungan patokan 3 bulan -> Sedang', () => {
  const dd = { ada: true, saved: 11000000, target: 35056964, pct: 31, bulanCakup: 2.33, aman: false };
  const withDep = byId(load(sehat({ D: { profile: { tanggungan: 2, tanggalLahir: 'x', polis: [1] }, assets: [], accounts: [], eduFunds: [1], assetAllocation: {} }, getDanaDaruratStatus: () => dd })).riskRegister(), 'dana_darurat');
  assert.equal(withDep.level, 'high');
  assert.match(withDep.alasan, /2,3 bulan/);
  assert.match(withDep.alasan, /6 bulan karena ada 2 tanggungan/);
  const noDep = byId(load(sehat({ getDanaDaruratStatus: () => dd })).riskRegister(), 'dana_darurat');
  assert.equal(noDep.level, 'medium');
  const none = byId(load(sehat({ getDanaDaruratStatus: () => ({ ada: false }) })).riskRegister(), 'dana_darurat');
  assert.equal(none.level, 'high');
  assert.equal(none.yakin, 'kosong');
});

test('register: arus kas defisit kecil (<=10%) Sedang, besar Tinggi, surplus Rendah', () => {
  const lv = (inc, exp) => byId(load(sehat({ computeCashflowForecast: () => ({ incAvg: inc, expAvg: exp }) })).riskRegister(), 'arus_kas').level;
  assert.equal(lv(4408895, 4715468), 'medium');       // data nyata: kurang ±7%
  assert.equal(lv(3000000, 4000000), 'high');
  assert.equal(lv(5000000, 3000000), 'low');
  assert.equal(byId(load(sehat({ computeCashflowForecast: () => ({ incAvg: 0, expAvg: 0 }) })).riskRegister(), 'arus_kas').level, 'unknown');
});

test('register: proteksi - ada tanggungan tanpa asuransi Tinggi; tanpa tanggungan Sedang; "belum terlihat" disertai catatan', () => {
  const p = { bpjs: { ada: true }, asuransi: { ada: false }, lengkap: false, polis: { total: 0 } };
  const dep = byId(load(sehat({ D: { profile: { tanggungan: 2, tanggalLahir: 'x', polis: [1] }, assets: [], accounts: [], eduFunds: [1], assetAllocation: {} }, getProteksiStatus: () => p })).riskRegister(), 'proteksi');
  assert.equal(dep.level, 'high'); assert.equal(dep.yakin, 'sebagian'); assert.match(dep.alasan, /belum tentu berarti tidak punya/);
  assert.equal(byId(load(sehat({ getProteksiStatus: () => p })).riskRegister(), 'proteksi').level, 'medium');
});

test('register: penghasilan fluktuatif Tinggi; sumber gagal/throw -> unknown, tidak melempar', () => {
  const lv = (level) => byId(load(sehat({ getIncomeStability: () => ({ ok: true, level, cv: 0.61, months: [1, 2, 3, 4, 5, 6], rekomendasiBulan: 6 }) })).riskRegister(), 'penghasilan').level;
  assert.equal(lv('fluktuatif'), 'high'); assert.equal(lv('cukup'), 'medium'); assert.equal(lv('stabil'), 'low');
  const boom = load(sehat({ getIncomeStability: () => { throw new Error('x'); }, computeCashflowForecast: () => { throw new Error('y'); } })).riskRegister();
  assert.equal(byId(boom, 'penghasilan').level, 'unknown');
  assert.equal(byId(boom, 'arus_kas').level, 'unknown');
});

test('register: DSR 3,9% Rendah; 32% Sedang; 40% Tinggi; tanpa cicilan Rendah', () => {
  const lv = (totalCicilan, pct) => byId(load(sehat({ DebtOptimizerAPI: { dsr: () => ({ ok: true, totalCicilan, pct }) } })).riskRegister(), 'cicilan').level;
  assert.equal(lv(170560, 3.87), 'low'); assert.equal(lv(1, 32), 'medium'); assert.equal(lv(1, 40), 'high'); assert.equal(lv(0, 0), 'low');
});

test('register: utang tanpa jadwal vs dana yang bisa langsung dipakai', () => {
  const lv = (list, saldo, inv) => byId(load(sehat({ DebtStrategy: { activeDebts: () => list }, saldoPribadiSafe: () => saldo, Investment: { selfOwnedTotalValue: () => inv } })).riskRegister(), 'utang_tanpa_jadwal');
  const free = [{ nilai: 350000, cicilanBulanan: 0, jatuhTempo: '' }, { nilai: 427247, cicilanBulanan: 0, jatuhTempo: '' }];
  assert.equal(lv(free, -5297096, 15184590).level, 'low');                           // data nyata: 777rb vs 15,2jt
  assert.equal(lv(free, -5000000, 0).level, 'high');                                 // tak ada dana likuid
  assert.equal(lv([{ nilai: 100, cicilanBulanan: 10 }, { nilai: 5, jatuhTempo: '2027-01-01' }], 0, 0).level, 'low');
});

test('register: kualitas data menyebut saldo minus, tanggal lahir, polis, dana pendidikan; persen kelengkapan', () => {
  const D = { profile: { tanggungan: 2 }, assets: [], accounts: [{ id: 'a', name: 'Cash' }], eduFunds: [], assetAllocation: {} };
  const r = byId(load(sehat({ D, recalcAccBalance: () => -5175660, getProteksiStatus: () => ({ bpjs: { ada: true }, asuransi: { ada: false }, lengkap: false, polis: { total: 0 } }) })).riskRegister(), 'kualitas_data');
  assert.equal(r.level, 'high');
  const k = J(r.kelengkapan);
  assert.equal(k.kosong.length, 4);
  assert.match(k.kosong[0], /saldo akun minus \(Cash\)/);
  assert.equal(k.persen, 20);
  assert.equal(byId(load(sehat()).riskRegister(), 'kualitas_data').kelengkapan.persen, 100);
});

test('register: profil agresif + dana darurat Tinggi -> Tinggi; profil moderat -> Rendah; tanpa profil -> risiko tidak dicantumkan', () => {
  const dd = { ada: true, saved: 1, target: 100, pct: 1, bulanCakup: 0.2, aman: false };
  const mk = (risk) => load(sehat({ D: { profile: {}, assets: [], accounts: [], eduFunds: [], assetAllocation: risk ? { risk } : {} }, getDanaDaruratStatus: () => dd })).riskRegister();
  assert.equal(byId(mk('agresif'), 'kapasitas_risiko').level, 'high');
  assert.equal(byId(mk('moderat'), 'kapasitas_risiko').level, 'low');
  assert.equal(byId(mk(null), 'kapasitas_risiko'), undefined);
});

test('register: urut dari Tinggi ke Rendah; "belum bisa dinilai" di antara Tinggi dan Sedang; summary memuat ringkasan', () => {
  const api = load(sehat({ getDanaDaruratStatus: () => ({ ada: false }) }));
  const reg = api.riskRegister();
  const rank = (r) => (r.score == null ? 1.5 : r.score);
  for (let i = 1; i < reg.length; i++) assert.ok(rank(reg[i - 1]) >= rank(reg[i]));
  const s = api.summary();
  assert.equal(s.ok, true);
  assert.ok(Array.isArray(s.register));
  const r = J(s.registerRingkas);
  assert.equal(r.tinggi + r.sedang + r.rendah + r.belum, s.register.length);
});

test('presenter: kartu Peta Risiko + kontrak: tiap id risiko punya penjelasan awam; modal & glosarium ada', () => {
  const src = read('modules/finance/financial-risk-dashboard-presenter.js');
  const api = read('modules/finance/financial-risk-dashboard-api.js');
  const ids = [...api.matchAll(/mk\('([a-z_]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 9);
  new Set(ids).forEach((id) => assert.ok(new RegExp('\\b' + id + ': \\[').test(src), 'penjelasan awam hilang untuk: ' + id));
  ['DSR', 'Dana darurat', 'Likuiditas', 'Konsentrasi', 'Nisab', 'SWR', 'PTKP', 'NAV', 'Uang pertanggungan'].forEach((t) => assert.ok(src.includes(t), 'glosarium: ' + t));
  assert.match(src, /bukan nasihat investasi berlisensi/);
  assert.match(src, /openPetaRisikoModal/);
  const pres = loadSource(['modules/finance/financial-risk-dashboard-presenter.js'], { escapeHtml: (s) => String(s), FINRISK_NAV_TARGETS: {} }, ['FinancialRiskDashboardPresenter']).FinancialRiskDashboardPresenter;
  const card = J(pres._petaCard([{ level: 'high', label: 'Dana darurat' }, { level: 'low', label: 'Cicilan' }], { tinggi: 1, sedang: 0, rendah: 1, belum: 0 }));
  assert.equal(card.value, '1 tinggi · 0 sedang · 1 rendah');
  assert.equal(card.cls, 'red');
  assert.match(card.sub, /Dana darurat/);
  assert.equal(J(pres._petaCard([], null)).value, '—');
});

test('chat/laporan/AIContext: peta risiko masuk prompt dan snapshot', () => {
  const chat = read('ai-chat.js');
  assert.match(chat, /PETA RISIKO \(dinilai aplikasi dari data/);
  assert.match(chat, /petaInfo:chatPetaRisikoText\(\)/);
  assert.match(chat, /Peta risiko \(dinilai aplikasi; jadikan dasar bagian Rekomendasi Prioritas\)/);
  const reg = [{ id: 'dana_darurat', label: 'Dana darurat', levelLabel: 'Tinggi', level: 'high', alasan: 'A', yakin: 'lengkap' }, { id: 'cicilan', label: 'Beban cicilan', levelLabel: 'Rendah', level: 'low', alasan: 'B', yakin: 'lengkap' }];
  const c = loadSource(['ai-chat.js'], { D: { profile: {} }, fmtFull, escapeHtml: (s) => String(s), save: () => {}, FinancialRiskDashboardAPI: { riskRegister: () => reg } }, ['chatPetaRisikoText']);
  const t = c.chatPetaRisikoText();
  assert.match(t, /- Dana darurat: TINGGI — A \(keyakinan data: lengkap\)/);
  assert.match(t, /- Beban cicilan: RENDAH — B/);
  assert.match(loadSource(['ai-chat.js'], { D: { profile: {} }, fmtFull, escapeHtml: (s) => String(s), save: () => {} }, ['chatPetaRisikoText']).chatPetaRisikoText(), /belum tersedia/);
  const ai = loadSource(['modules/ai/ai-core.js'], { D: { profile: {} }, FinancialRiskDashboardAPI: { riskRegister: () => reg } }, ['AIContext']).AIContext.snapshot().risiko;
  assert.deepEqual(J(ai), { available: true, tinggi: ['dana_darurat'], sedang: [], belumBisaDinilai: [] });
});

// A10 — kontrak cakupan: setiap domain penasihat HARUS punya sinyal di AIContext.snapshot().
test('kontrak AIContext: kunci domain minimum tidak boleh hilang (finance, asset, vehicle, shop, proteksi, cadangan, risiko)', () => {
  const snap = loadSource(['modules/ai/ai-core.js'], { D: { profile: {} } }, ['AIContext']).AIContext.snapshot();
  ['finance', 'asset', 'vehicle', 'shop', 'proteksi', 'cadangan', 'risiko'].forEach((k) => assert.ok(k in snap, 'domain hilang dari snapshot: ' + k));
});
