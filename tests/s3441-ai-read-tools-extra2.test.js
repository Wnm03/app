'use strict';
// S3441 (Fase C, gelombang 2): alat baca get_vehicles_overview / get_fuel_log / get_service_history / get_renovation_projects
// di balik saklar D.profile.aiExtraTools (sama dengan S3440). SOT dimock dgn angka tetap; yang diuji = pemetaan, saklar,
// read-only, pengecualian kendaraan pihak lain, batas baris, dan {error} bila modul belum dimuat.
// TIDAK ada alat gaji/absensi (keputusan 5). Perilaku di HP tetap [VERIFIKASI].
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const IDS = ['get_vehicles_overview', 'get_fuel_log', 'get_service_history', 'get_renovation_projects'];

function makeD(extra) {
  const bbm = [];
  for (let i = 0; i < 30; i++) bbm.push({ id: 100 + i, vehicleId: 'veh_1', date: '2026-12-' + String((i % 28) + 1).padStart(2, '0'), km: 24000 + i * 100, liter: 4 + (i % 3), harga: 10000, cost: 40000 + i, fullTank: i % 2 === 0, jenis: 'pertalite' });
  bbm.push({ id: 900, vehicleId: 'veh_ext', date: '2026-12-10', km: 5000, liter: 20, harga: 10000, cost: 200000, fullTank: true });
  const svc = [];
  for (let i = 0; i < 30; i++) svc.push({ id: 500 + i, vehicleId: 'veh_1', date: '2026-0' + ((i % 9) + 1) + '-10', item: 'Ganti oli ' + i + ' ' + 'x'.repeat(100), km: 20000 + i * 50, cost: 60000, actionType: 'ganti' });
  svc.push({ id: 990, vehicleId: 'veh_ext', date: '2026-12-01', item: 'Servis rahasia pihak lain', km: 5000, cost: 999999, actionType: 'ganti' });
  return Object.assign({
    profile: { apiKey: 'K', apiProvider: 'openai', aiExtraTools: true },
    vehicles: [
      { id: 'veh_1', name: 'Vario 125', emoji: '🏍️', jenis: 'motor' },
      { id: 'veh_2', name: 'Avanza', emoji: '🚗', jenis: 'mobil' },
      { id: 'veh_ext', name: 'Mobil Investor', emoji: '🚙', jenis: 'mobil' },
    ],
    bbmLogs: bbm, servisLogs: svc,
    renovProjects: [
      { id: 1, name: 'Renov Dapur', status: 'berjalan', dana: 'pribadi', rab: 20000000, items: [{ id: 1, harga: 5000000 }, { id: 2, harga: 3000000 }] },
      { id: 2, name: 'Rumah Klien <b>x</b>', status: 'berjalan', dana: 'klien', rab: 50000000, items: [{ id: 3, harga: 10000000 }] },
    ],
  }, extra || {});
}

function makeCtx(opts) {
  opts = opts || {};
  const D = opts.D || makeD();
  const calls = { write: [] };
  const ctx = {
    console, setTimeout: (fn) => { fn(); return 0; }, clearTimeout, JSON, Date, Math, D, window: undefined,
    todayStr: () => '2026-12-19',
    isVehicleOwnershipSelf: (id) => id !== 'veh_ext',
    getVehicleKm: (id) => ({ veh_1: 24500, veh_2: 80000, veh_ext: 5000 }[id] || 0),
    fuelEfficiency: (id) => (id === 'veh_2' ? { ok: false, reason: 'Data BBM kurang' } : { ok: true, vehicleId: id, kmPerLiter: 41.234, rpPerKm: 242.8, avgHarga: 10000, estMonthlyCost: 150000.7, estMonthlyKm: 620, dataQuality: { status: 'warning', flags: ['segment-outlier'], logCount: 80, segmentCount: 12, method: 'full-to-full-total-km-total-liter' }, segmentCount: 12 }),
    VehicleTrendAPI: {
      monthlyCostTrend: (a) => { calls.trendArgs = a; return { ok: true, type: 'fuel', months: 2, vehicleId: a.vehicleId || null, rows: [{ month: '2026-11', label: 'Nov 2026', fuel: 100000, service: 0, total: 100000 }, { month: '2026-12', label: 'Des 2026', fuel: 120000, service: 0, total: 120000 }], total: 220000 }; },
    },
    CarNotesSOT: { serviceHistory: (id) => D.servisLogs.filter((x) => x.vehicleId === id) },
    Renov: { totals: (p) => { const total = p.items.reduce((s, i) => s + i.harga, 0); const paid = p.id === 1 ? 5000000 : 0; return { total, paid, sisa: total - paid, count: p.items.length, paidCount: 1, overpaid: 0 }; } },
    renovClientFundState: (p) => { if (p.dana !== 'klien') return { status: 'ABU', reason: 'Belum diklasifikasi' }; return { status: 'HIJAU', reason: '', incoming: 30000000, returned: 0, cost: 10000000, danaTertahan: 20000000 }; },
    renovDanaTertahan: (p) => (p.dana === 'klien' ? 20000000 : 0),
    predictService: () => { calls.write.push('predictService'); return { ok: true, items: [] }; },
    normalizeLegacyServiceLogs: () => { calls.write.push('normalizeLegacyServiceLogs'); },
    save: () => { calls.write.push('save'); },
  };
  ['noVehicle', 'noFuel', 'noTrend', 'noSot', 'noRenov'].forEach((k) => void k);
  if (opts.noFuel) { delete ctx.fuelEfficiency; delete ctx.VehicleTrendAPI; }
  if (opts.noSot) { delete ctx.CarNotesSOT; }
  if (opts.noRenov) { delete ctx.Renov; delete ctx.renovClientFundState; delete ctx.renovDanaTertahan; }
  ctx.window = ctx;
  vm.createContext(ctx);
  ['modules/ai/ai-command-center.js', 'modules/ai/ai-tool-adapters.js', 'modules/ai/ai-read-tools.js', 'modules/ai/ai-read-tools-extra.js', 'modules/ai/ai-read-tools-extra2.js']
    .forEach((f) => vm.runInContext(read(f) + '\n;', ctx, { filename: f }));
  vm.runInContext('this.AIReadTools=AIReadTools;this.AIExtraTools=AIExtraTools;this.AIExtraTools2=AIExtraTools2;', ctx);
  ctx._calls = calls;
  return ctx;
}
const OFF = () => makeD({ profile: { apiKey: 'K', apiProvider: 'openai' } });
const run = (c, id, a) => JSON.parse(JSON.stringify(c.AIReadTools.execute(id, a || {})));

// ---------- saklar ----------
test('saklar mati (default): alat gelombang 2 tidak ditawarkan & tidak bisa dieksekusi; daftar alat = 10 (identik S3439)', () => {
  const c = makeCtx({ D: OFF() });
  const names = c.AIReadTools.neutralSpecs().map((t) => t.name);
  IDS.forEach((id) => assert.ok(!names.includes(id), id));
  assert.strictEqual(names.length, 10);
  IDS.forEach((id) => assert.ok(/alat tidak dikenal/.test(c.AIReadTools.execute(id, {}).error), id));
});
test('saklar harus persis true', () => {
  [{ aiExtraTools: 'true' }, { aiExtraTools: 1 }].forEach((p) => {
    const c = makeCtx({ D: makeD({ profile: Object.assign({ apiKey: 'K' }, p) }) });
    assert.strictEqual(c.AIReadTools.neutralSpecs().length, 10);
  });
});
test('saklar menyala: 4 alat baru + 4 alat S3440 = 18 alat; kategori extra, readOnly, ada skema; tampil di specs(OpenAI)', () => {
  const c = makeCtx();
  const names = c.AIReadTools.neutralSpecs().map((t) => t.name);
  assert.strictEqual(names.length, 18);
  IDS.forEach((id) => {
    assert.ok(names.includes(id), id);
    const cmd = c.AICommandCenter.getCommand(id);
    assert.strictEqual(cmd.category, 'ai-read-tool-extra'); assert.strictEqual(cmd.readOnly, true); assert.strictEqual(cmd.schema.type, 'object');
  });
  const oa = c.AIReadTools.specs().map((t) => t.function.name);
  IDS.forEach((id) => assert.ok(oa.includes(id), id));
});
test('TIDAK ada alat gaji/absensi', () => {
  const c = makeCtx();
  c.AIReadTools.neutralSpecs().forEach((t) => assert.ok(!/gaji|absen|salary|payroll/i.test(t.name), t.name));
});

// ---------- read-only ----------
test('semua alat read-only: D identik sebelum/sesudah; tanpa save(); predictService/normalizeLegacyServiceLogs (bisa menulis log lama) TIDAK dipanggil', () => {
  const c = makeCtx();
  const before = JSON.stringify(c.D);
  IDS.forEach((id) => c.AIReadTools.execute(id, { vehicleId: 'veh_1', limit: 5, months: 3 }));
  IDS.forEach((id) => c.AIReadTools.execute(id, {}));
  assert.strictEqual(JSON.stringify(c.D), before);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c._calls.write)), []);
});

// ---------- get_vehicles_overview ----------
test('get_vehicles_overview: hanya kendaraan milik sendiri; kendaraan pihak lain TIDAK muncul (nama/angka/id)', () => {
  const c = makeCtx();
  const r = run(c, 'get_vehicles_overview');
  assert.strictEqual(r.jumlah, 2);
  assert.deepStrictEqual(r.kendaraan.map((v) => v.id), ['veh_1', 'veh_2']);
  const s = JSON.stringify(r);
  assert.ok(!s.includes('veh_ext') && !s.includes('Investor') && !s.includes('999999'));
});
test('get_vehicles_overview: angka dari SOT (km, km/L dibulatkan 1 desimal); BBM belum cukup data = null; servis terakhir dari log', () => {
  const c = makeCtx();
  const v = run(c, 'get_vehicles_overview').kendaraan;
  assert.strictEqual(v[0].kmSekarang, 24500);
  assert.strictEqual(v[0].bbm.kmPerLiter, 41.2);
  assert.strictEqual(v[0].bbm.biayaPerKm, 243);
  assert.strictEqual(v[1].bbm, null);
  assert.strictEqual(v[0].jumlahServisTercatat, 30);
  assert.ok(v[0].servisTerakhir && v[0].servisTerakhir.tanggal);
  assert.strictEqual(v[1].servisTerakhir, null);
});
test('get_vehicles_overview: dataQuality berbentuk OBJEK seperti fuelEfficiency asli → status string + penanda, bukan "[object Object]"', () => {
  const c = makeCtx();
  const v = run(c, 'get_vehicles_overview').kendaraan;
  assert.strictEqual(v[0].bbm.kualitasData, 'warning');
  assert.deepStrictEqual(v[0].bbm.penandaKualitas, ['segment-outlier']);
  assert.ok(!JSON.stringify(run(c, 'get_vehicles_overview')).includes('[object Object]'));
  const one = run(c, 'get_fuel_log', { vehicleId: 'veh_1' });
  assert.strictEqual(one.efisiensi.kualitasData, 'warning');
  assert.ok(!JSON.stringify(one).includes('[object Object]'));
});
test('get_service_history: baris tanpa biaya diberi keterangan "bukan berarti gratis" + jumlahTanpaBiaya dari SEMUA log', () => {
  const c = makeCtx();
  const r = run(c, 'get_service_history', { vehicleId: 'veh_1', limit: 3 });
  assert.strictEqual(typeof r.jumlahTanpaBiaya, 'number');
  assert.strictEqual(r.jumlahTanpaBiaya, 0);
  assert.ok(/BUKAN berarti gratis/.test(r.catatanBiaya));
  assert.ok(r.riwayat.length <= 3);
});
test('get_fuel_log: bulan berjalan ditandai parsial; kualitas warning memunculkan catatan', () => {
  const c = makeCtx();
  const d = new Date(); const bi = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  c.VehicleTrendAPI.monthlyCostTrend = () => ({ ok: true, rows: [{ month: '2020-01', fuel: 1000 }, { month: bi, fuel: 2000 }] });
  const r = run(c, 'get_fuel_log', { vehicleId: 'veh_1' });
  assert.strictEqual(r.bulanBerjalan.bulan, bi);
  assert.ok(/parsial/.test(r.bulanBerjalan.catatan));
  assert.ok(/warning/.test(r.catatanKualitas));
  c.VehicleTrendAPI.monthlyCostTrend = () => ({ ok: true, rows: [{ month: '2020-01', fuel: 1000 }] });
  assert.strictEqual(run(c, 'get_fuel_log', { vehicleId: 'veh_1' }).bulanBerjalan, undefined);
  assert.ok(/warning/.test(run(c, 'get_vehicles_overview').catatanKualitas));
});
test('get_service_history: filter bulan YYYY-MM (total mengikuti filter); format salah = error; tanpa filter = semua', () => {
  const c = makeCtx();
  const r = run(c, 'get_service_history', { vehicleId: 'veh_1', bulan: '2026-03' });
  assert.strictEqual(r.filterBulan, '2026-03');
  assert.strictEqual(r.totalServis, 4);
  assert.strictEqual(r.totalBiaya, 240000);
  assert.ok(r.riwayat.every((x) => x.tanggal.startsWith('2026-03')));
  assert.ok(run(c, 'get_service_history', { bulan: '2026-13' }).error);
  assert.ok(run(c, 'get_service_history', { bulan: 'bulan ini' }).error);
  const all = run(c, 'get_service_history', { vehicleId: 'veh_1' });
  assert.strictEqual(all.filterBulan, null);
  assert.strictEqual(all.totalServis, 30);
  assert.strictEqual(run(c, 'get_service_history', { vehicleId: 'veh_1', bulan: '2019-01' }).totalServis, 0);
});
test('get_vehicles_overview: teks bebas dipotong 60 karakter; hasil ≤ 40 baris', () => {
  const c = makeCtx({ D: makeD({ vehicles: Array.from({ length: 60 }, (_, i) => ({ id: 'v' + i, name: 'N'.repeat(200), jenis: 'motor' })) }) });
  const r = run(c, 'get_vehicles_overview');
  assert.ok(r.kendaraan.length <= 25);
  assert.ok(r.kendaraan[0].nama.length <= 60);
  assert.ok(r.kendaraan.length <= 40);
});

// ---------- get_fuel_log ----------
test('get_fuel_log: efisiensi dari fuelEfficiency, tren dari monthlyCostTrend(type fuel), baris log terbatas & terbaru dulu', () => {
  const c = makeCtx();
  const r = run(c, 'get_fuel_log', { vehicleId: 'veh_1', limit: 5, months: 3 });
  assert.strictEqual(r.kendaraan.id, 'veh_1');
  assert.strictEqual(r.efisiensi.kmPerLiter, 41.2);
  assert.strictEqual(r.efisiensi.biayaPerKm, 243);
  assert.strictEqual(r.efisiensi.estimasiBiayaBulanan, 150001);
  assert.strictEqual(c._calls.trendArgs.type, 'fuel');
  assert.strictEqual(c._calls.trendArgs.months, 3);
  assert.strictEqual(c._calls.trendArgs.vehicleId, 'veh_1');
  assert.strictEqual(r.biayaBulanan.length, 2);
  assert.strictEqual(r.logTerbaru.length, 5);
  const dates = r.logTerbaru.map((l) => l.tanggal);
  assert.deepStrictEqual(dates, dates.slice().sort().reverse());
  assert.strictEqual(r.totalLogTercatat, 30);
});
test('get_fuel_log: batas limit (maks 25) & months (maks 12); tanpa kendaraan = armada milik sendiri saja', () => {
  const c = makeCtx();
  const r = run(c, 'get_fuel_log', { limit: 999, months: 999 });
  assert.ok(r.logTerbaru.length <= 25);
  assert.strictEqual(c._calls.trendArgs.months, 12);
  assert.ok(!JSON.stringify(r).includes('veh_ext') && !JSON.stringify(r).includes('200000'));
});
test('get_fuel_log: kendaraan pihak lain / tidak ada → {error} tanpa membocorkan data', () => {
  const c = makeCtx();
  ['veh_ext', 'Mobil Investor', 'tidak-ada'].forEach((id) => {
    const r = run(c, 'get_fuel_log', { vehicleId: id });
    assert.ok(r.error, id);
    assert.ok(!JSON.stringify(r).includes('200000'));
  });
});
test('get_fuel_log: boleh cari kendaraan dengan nama (tidak peka huruf besar)', () => {
  const c = makeCtx();
  assert.strictEqual(run(c, 'get_fuel_log', { vehicleId: 'vario 125' }).kendaraan.id, 'veh_1');
});
test('get_fuel_log: modul BBM belum dimuat → {error}, tidak throw', () => {
  const c = makeCtx({ noFuel: true });
  assert.ok(run(c, 'get_fuel_log', { vehicleId: 'veh_1' }).error);
});

// ---------- get_service_history ----------
test('get_service_history: terbaru dulu, dibatasi limit (maks 25), total biaya SEMUA yang cocok, teks dipotong', () => {
  const c = makeCtx();
  const r = run(c, 'get_service_history', { vehicleId: 'veh_1', limit: 4 });
  assert.strictEqual(r.riwayat.length, 4);
  assert.strictEqual(r.totalServis, 30);
  assert.strictEqual(r.totalBiaya, 1800000);
  const dates = r.riwayat.map((x) => x.tanggal);
  assert.deepStrictEqual(dates, dates.slice().sort().reverse());
  r.riwayat.forEach((x) => assert.ok(x.item.length <= 60));
  assert.ok(run(c, 'get_service_history', { vehicleId: 'veh_1', limit: 999 }).riwayat.length <= 25);
});
test('get_service_history: tanpa kendaraan = armada milik sendiri; kendaraan pihak lain tidak bocor', () => {
  const c = makeCtx();
  const s = JSON.stringify(run(c, 'get_service_history', {}));
  assert.ok(!s.includes('rahasia') && !s.includes('999999') && !s.includes('veh_ext'));
  const e = run(c, 'get_service_history', { vehicleId: 'veh_ext' });
  assert.ok(e.error); assert.ok(!JSON.stringify(e).includes('rahasia'));
});
test('get_service_history: modul belum dimuat → {error}', () => {
  const c = makeCtx({ noSot: true });
  assert.ok(run(c, 'get_service_history', { vehicleId: 'veh_1' }).error);
});

// ---------- get_renovation_projects ----------
test('get_renovation_projects: anggaran (RAB), total item, terbayar, sisa, dana tertahan (hanya dana klien) dari SOT', () => {
  const c = makeCtx();
  const r = run(c, 'get_renovation_projects');
  assert.strictEqual(r.jumlah, 2);
  const a = r.proyek[0], b = r.proyek[1];
  assert.strictEqual(a.anggaranRab, 20000000);
  assert.strictEqual(a.totalItem, 8000000);
  assert.strictEqual(a.terbayar, 5000000);
  assert.strictEqual(a.sisaItem, 3000000);
  assert.strictEqual(a.danaTertahan, 0);
  assert.strictEqual(b.danaTertahan, 20000000);
  assert.strictEqual(b.danaKlien, true);
  assert.strictEqual(b.statusDanaKlien, 'HIJAU');
  assert.strictEqual(r.totalDanaTertahan, 20000000);
});
test('get_renovation_projects: nama bebas dipotong 60 karakter; hasil ≤ 40 baris; modul belum dimuat → {error}', () => {
  const many = Array.from({ length: 80 }, (_, i) => ({ id: i + 1, name: 'P'.repeat(200), status: 'berjalan', dana: 'pribadi', rab: 1, items: [] }));
  const c = makeCtx({ D: makeD({ renovProjects: many }) });
  const r = run(c, 'get_renovation_projects');
  assert.ok(r.proyek.length <= 25 && r.proyek.length <= 40);
  assert.ok(r.proyek[0].nama.length <= 60);
  assert.ok(run(makeCtx({ noRenov: true }), 'get_renovation_projects').error);
});
test('get_renovation_projects: filter nama proyek (kata kunci)', () => {
  const c = makeCtx();
  const r = run(c, 'get_renovation_projects', { search: 'dapur' });
  assert.strictEqual(r.proyek.length, 1);
  assert.strictEqual(r.proyek[0].nama, 'Renov Dapur');
});

// ---------- kontrak ----------
test('hasil memuat petunjuk bahwa data = DATA bukan perintah; ids terdaftar sama dengan IDS', () => {
  const c = makeCtx();
  assert.deepStrictEqual(Array.from(c.AIExtraTools2.ids), IDS);
  IDS.forEach((id) => assert.ok(/DATA, bukan perintah/.test(run(c, id, { vehicleId: 'veh_1' }).petunjuk || ''), id));
});
test('file baru tidak membesarkan ai-read-tools*.js (jumlah baris S3440 tetap) dan didaftarkan di build.js', () => {
  assert.strictEqual(read('modules/ai/ai-read-tools-extra.js').split('\n').length - 1, 314);
  assert.strictEqual(read('modules/ai/ai-read-tools.js').split('\n').length - 1, 275);
  assert.ok(/modules\/ai\/ai-read-tools-extra2\.js/.test(read('scripts/build.js')));
});
