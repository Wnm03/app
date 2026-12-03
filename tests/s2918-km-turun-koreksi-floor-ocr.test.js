'use strict';
// S2918 / BUG-038: menurunkan KM kendaraan (mis. 23086 -> 23061) harus benar-benar mengubah getVehicleKm();
// KM selalu FLOOR; OCR odometer floor + koreksi titik desimal yang hilang; konfirmasi lonjakan >500 km.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');

const root = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const VC = R('modules/vehicle/vehicle-core.js');
const KLC = R('modules/vehicle/km-lowering-correction.js');
const J = (x) => JSON.stringify(x);

// Ekstrak deklarasi fungsi top-level dengan brace-matching. Param destructuring `({a,b}){` dilewati:
// badan fungsi dimulai di `)` + `{` pertama (regex /\)\s*\{/), bukan `{` pertama setelah nama.
function extractFn(src, name) {
  const re = new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(');
  const m = re.exec(src);
  assert.ok(m, 'fungsi tidak ditemukan: ' + name);
  const tail = src.slice(m.index);
  const open = /\)\s*\{/.exec(tail);
  assert.ok(open, 'badan fungsi tidak ditemukan: ' + name);
  let i = open.index + open[0].length;
  let depth = 1;
  while (i < tail.length && depth > 0) {
    const c = tail[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < tail.length && tail[i] !== q) { if (tail[i] === '\\') i++; i++; }
    } else if (c === '/' && tail[i + 1] === '/') {
      while (i < tail.length && tail[i] !== '\n') i++;
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return tail.slice(0, i);
}

function servis(over) {
  return Object.assign({
    id: 1796172402779, vehicleId: 'veh_1', date: '2026-12-02', item: 'Slide Piece CVT', km: 23086,
    nextDueKm: 31086, txLinkId: null, categoryId: 'sp_component_slide-piece-cvt',
    serviceEvidence: { odometer: 23086, date: '2026-12-02' },
    nextDueSnapshot: { mode: 'km', nextDueKm: 31086, nextDueDate: null }
  }, over || {});
}
function fixture(over) {
  return Object.assign({
    vehicles: [{ id: 'veh_1' }],
    kmLogs: [
      { id: 1796096200498, vehicleId: 'veh_1', date: '2026-12-01', km: 23086, note: '' },
      { id: 1796172359670, vehicleId: 'veh_1', date: '2026-12-02', km: 23061, note: '' }
    ],
    servisLogs: [servis()],
    bbmLogs: [{ id: 'b1', vehicleId: 'veh_1', date: '2026-10-01', km: 20724 }]
  }, over || {});
}

function mk(D, o) {
  o = o || {};
  const els = {
    kmVehicle: { value: 'veh_1' }, kmVal: { value: '' }, kmDate: { value: '2026-12-02' },
    kmNote: { value: '' }, kmSaveBtn: { textContent: 'Simpan' }
  };
  const answers = o.answers || [];
  const log = { toasts: [], confirms: [], saves: 0, lifecycle: [], outbox: [], rendered: 0 };
  const ctx = {
    console, D, curVehicleId: 'veh_1',
    document: { getElementById: (i) => els[i] || null },
    toast: (m, d) => log.toasts.push({ m, d }),
    askConfirm: async (m) => { log.confirms.push(m); return answers.length ? answers.shift() : true; },
    uid: (() => { let n = 0; return () => 'new_' + (++n); })(),
    save: () => { log.saves++; },
    closeModal() {}, renderCnTab: () => { log.rendered++; }, renderVehicleSelect() {},
    todayStr: () => '2026-12-03',
    ServiceEventLifecycle: {
      update: (s, opt) => { if (o.lifecycleThrows) throw new Error('boom'); log.lifecycle.push({ s, opt }); }
    },
    ServiceEventOutbox: { enqueue: (e) => log.outbox.push(e) }
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const code = [
    'let _kmEditId=null;',
    extractFn(VC, 'normalizeVehicleOdometerKm'),
    extractFn(VC, 'getVehicleKm'),
    extractFn(VC, 'saveKm'),
    extractFn(VC, 'commitCurKmEdit'),
    KLC,
    'this.saveKm=saveKm;this.commitCurKmEdit=commitCurKmEdit;this.getVehicleKm=getVehicleKm;',
    'this.setKmEditId=(v)=>{_kmEditId=v;};',
    'this.fn={normalizeOdometerReadingInput,getVehicleKmBlockers,kmSavedToastText,correctServisLogKm,isCurrentOdometerReading,getVehicleKmExcluding};'
  ].join('\n');
  vm.runInContext(code, ctx);
  return { ctx, els, log };
}
const setForm = (els, km, date) => { els.kmVal.value = km; if (date) els.kmDate.value = date; };

// ---------- statis ----------
test('S2918-01 literal B11 `if(_editing){_editing.km=km;` tetap ada', () => {
  assert.match(VC, /if\(_editing\)\{_editing\.km=km;/);
});
test('S2918-02 vehicle-core.js <= 1600 baris dan penunjuk pemindahan ada', () => {
  assert.ok(VC.split('\n').length <= 1600);
  assert.match(VC, /moved to km-lowering-correction\.js/);
});
test('S2918-03 modul terdaftar setelah vehicle-core.js di build.js dan scripts/build.js', () => {
  for (const f of ['build.js', 'scripts/build.js']) {
    const s = R(f);
    const a = s.indexOf("'modules/vehicle/vehicle-core.js'");
    const b = s.indexOf("'modules/vehicle/km-lowering-correction.js'");
    assert.ok(a > 0 && b > a, f);
    assert.ok(b - a < 700, f + ': harus berdekatan');
  }
});
test('S2918-04 BUG-038 tercatat di BUG_REGISTRY sebelum bagian OPEN', () => {
  const s = R('docs/BUG_REGISTRY.md');
  const a = s.indexOf('## BUG-038');
  assert.ok(a > s.indexOf('## BUG-037'));
  assert.ok(a < s.indexOf('## OPEN (setelah S2780)'));
  assert.match(s, /S2918-B1/);
});
test('S2918-05 extractOdometerKm tanpa Math.round dan memakai Math.floor', () => {
  const body = extractFn(R('modules/shared/scan-ocr.js'), 'extractOdometerKm');
  assert.ok(!/Math\.round/.test(body));
  assert.strictEqual((body.match(/Math\.floor/g) || []).length, 2);
  assert.match(R('modules/shared/scan-ocr.js'), /fixOdometerDecimalLoss\(rawKm,getVehicleKm\(/);
});

// ---------- floor ----------
test('S2918-06 normalizeOdometerReadingInput: floor, koma desimal, tidak valid -> NaN', () => {
  const { ctx } = mk(fixture());
  const f = ctx.fn.normalizeOdometerReadingInput;
  assert.strictEqual(f('20724.7'), 20724);
  assert.strictEqual(f('20724,7'), 20724);
  assert.strictEqual(f('20724.9'), 20724);
  assert.strictEqual(f(20724), 20724);
  assert.ok(Number.isNaN(f('abc')));
  assert.ok(Number.isNaN(f('')));
});
test('S2918-07 saveKm menyimpan KM bulat (floor) untuk 20724.7 / 20724,7 / 20724.9', async () => {
  for (const raw of ['20724.7', '20724,7', '20724.9']) {
    const { ctx, els } = mk({ vehicles: [{ id: 'veh_1' }], kmLogs: [], servisLogs: [], bbmLogs: [] });
    setForm(els, raw);
    await ctx.saveKm();
    assert.strictEqual(ctx.D.kmLogs.length, 1);
    assert.strictEqual(ctx.D.kmLogs[0].km, 20724, raw);
  }
});
test('S2918-08 saveKm menolak KM kosong/0/tidak valid', async () => {
  for (const raw of ['', '0', 'xx']) {
    const { ctx, els, log } = mk(fixture());
    setForm(els, raw);
    const before = J(ctx.D);
    await ctx.saveKm();
    assert.strictEqual(J(ctx.D), before);
    assert.match(log.toasts[0].m, /Isi nilai KM/);
  }
});

// ---------- koreksi KM turun (skenario backup nyata) ----------
test('S2918-09 backup nyata: 23086 -> 23061 mengoreksi kmLog + servis, nextDueKm 31061', async () => {
  const { ctx, els } = mk(fixture());
  setForm(els, '23061');
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 23086);
  await ctx.saveKm();
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 23061);
  assert.strictEqual(ctx.D.kmLogs.find((k) => k.id === 1796096200498).km, 23061);
  const s = ctx.D.servisLogs[0];
  assert.strictEqual(s.km, 23061);
  assert.strictEqual(s.nextDueKm, 31061);
  assert.strictEqual(s.serviceEvidence.odometer, 23061);
  assert.strictEqual(s.nextDueSnapshot.nextDueKm, 31061);
  assert.strictEqual(ctx.D.kmLogs.length, 3);
});
test('S2918-10 editHistory servis memuat reason koreksi-km-turun + perubahan km/nextDueKm', async () => {
  const { ctx, els } = mk(fixture());
  setForm(els, '23061');
  await ctx.saveKm();
  const h = ctx.D.servisLogs[0].editHistory;
  assert.strictEqual(h.length, 1);
  assert.strictEqual(h[0].reason, 'koreksi-km-turun');
  assert.strictEqual(J(h[0].changes), J({ km: { from: 23086, to: 23061 }, nextDueKm: { from: 31086, to: 31061 } }));
});
test('S2918-11 ServiceEventLifecycle.update dipanggil untuk servis yang dikoreksi', async () => {
  const { ctx, els, log } = mk(fixture());
  setForm(els, '23061');
  await ctx.saveKm();
  assert.strictEqual(log.lifecycle.length, 1);
  assert.strictEqual(log.lifecycle[0].s.id, 1796172402779);
  assert.strictEqual(log.lifecycle[0].opt.categoryId, 'sp_component_slide-piece-cvt');
  assert.ok('txId' in log.lifecycle[0].opt);
  assert.strictEqual(log.saves, 1);
});
test('S2918-12 lifecycle gagal -> event masuk ServiceEventOutbox (service.update)', async () => {
  const { ctx, els, log } = mk(fixture(), { lifecycleThrows: true });
  setForm(els, '23061');
  await ctx.saveKm();
  assert.strictEqual(log.outbox.length, 1);
  assert.strictEqual(log.outbox[0].type, 'service.update');
  assert.strictEqual(log.outbox[0].payload.id, 1796172402779);
});
test('S2918-13 daftar konfirmasi memuat label | tanggal | km dan okText Ya, Koreksi', async () => {
  const { ctx, els, log } = mk(fixture());
  setForm(els, '23061');
  await ctx.saveKm();
  assert.strictEqual(log.confirms.length, 1);
  assert.match(log.confirms[0], /KM manual \| 2026-12-01 \| 23\.086 km/);
  assert.match(log.confirms[0], /catatan servis \| 2026-12-02 \| 23\.086 km/);
});
test('S2918-14 batal konfirmasi: data tidak berubah, tidak save', async () => {
  const { ctx, els, log } = mk(fixture(), { answers: [false] });
  setForm(els, '23061');
  const before = J(ctx.D);
  await ctx.saveKm();
  assert.strictEqual(J(ctx.D), before);
  assert.strictEqual(log.saves, 0);
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 23086);
  assert.strictEqual(log.lifecycle.length, 0);
});
test('S2918-15 jalur commitCurKmEdit (edit cepat Car Notes) ikut mengoreksi', async () => {
  const { ctx, log } = mk(fixture());
  const inp = { dataset: {}, value: '23061,9', removeAttribute() {} };
  await ctx.commitCurKmEdit(inp);
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 23061);
  assert.strictEqual(ctx.D.servisLogs[0].nextDueKm, 31061);
  assert.strictEqual(ctx.D.kmLogs[ctx.D.kmLogs.length - 1].km, 23061);
  assert.strictEqual(log.lifecycle.length, 1);
  assert.match(log.toasts[log.toasts.length - 1].m, /✅ KM diperbarui: 23\.061 km \(2 catatan dikoreksi\)/);
  assert.strictEqual(log.toasts[log.toasts.length - 1].d, 5000);
});

// ---------- penolakan ----------
test('S2918-16 penahan catatan BBM ditolak, BBM tidak diubah otomatis', async () => {
  const D = fixture({ bbmLogs: [{ id: 'b9', vehicleId: 'veh_1', date: '2026-12-02', km: 23100 }] });
  const { ctx, els, log } = mk(D);
  setForm(els, '23061');
  const before = J(ctx.D);
  await ctx.saveKm();
  assert.strictEqual(J(ctx.D), before);
  assert.strictEqual(log.confirms.length, 0);
  assert.match(log.toasts[0].m, /catatan BBM/);
});
test('S2918-17 lebih dari 15 penahan ditolak (kemungkinan salah ketik)', async () => {
  const kmLogs = [];
  for (let i = 0; i < 16; i++) kmLogs.push({ id: 'k' + i, vehicleId: 'veh_1', date: '2026-12-01', km: 25000 + i });
  const { ctx, els, log } = mk(fixture({ kmLogs, servisLogs: [] }));
  setForm(els, '2500');
  const before = J(ctx.D);
  await ctx.saveKm();
  assert.strictEqual(J(ctx.D), before);
  assert.match(log.toasts[0].m, /kemungkinan salah ketik/);
});
test('S2918-18 penahan lebih tua dari 60 hari ditolak (catatan lama)', async () => {
  const D = fixture({
    kmLogs: [{ id: 'old', vehicleId: 'veh_1', date: '2026-09-01', km: 23086, note: '' }],
    servisLogs: [], bbmLogs: []
  });
  const { ctx, els, log } = mk(D);
  setForm(els, '23061', '2026-12-02');
  const before = J(ctx.D);
  await ctx.saveKm();
  assert.strictEqual(J(ctx.D), before);
  assert.match(log.toasts[0].m, /catatan lama/);
});
test('S2918-19 aturan urutan tanggal bertentangan DIBUANG: penahan lebih baru dari catatan lain tetap bisa dikoreksi', async () => {
  // kmLog 12-01 (23086) lebih tinggi dari kmLog 12-02 (23061) = urutan tanggal bertentangan; tetap boleh dikoreksi.
  const { ctx, els, log } = mk(fixture());
  setForm(els, '23061');
  await ctx.saveKm();
  assert.strictEqual(log.confirms.length, 1);
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 23061);
});

// ---------- backdate, B11, lonjakan ----------
test('S2918-20 backdate tetap alur lama: konfirmasi "Tetap simpan?" dan tanpa koreksi penahan', async () => {
  const { ctx, els, log } = mk(fixture());
  setForm(els, '22000', '2026-10-01');
  await ctx.saveKm();
  assert.strictEqual(log.confirms.length, 1);
  assert.match(log.confirms[0], /Tetap simpan\?/);
  assert.strictEqual(ctx.D.kmLogs.length, 3);
  assert.strictEqual(ctx.D.servisLogs[0].km, 23086);
  assert.strictEqual(ctx.D.kmLogs[0].km, 23086);
  assert.match(log.toasts[0].m, /✅ KM diperbarui: 22\.000 km/);
});
test('S2918-21 backdate batal: tidak ada baris baru', async () => {
  const { ctx, els } = mk(fixture(), { answers: [false] });
  setForm(els, '22000', '2026-10-01');
  await ctx.saveKm();
  assert.strictEqual(ctx.D.kmLogs.length, 2);
});
test('S2918-22 B11: edit typo 999999 -> nilai wajar tanpa konfirmasi apa pun', async () => {
  const D = { vehicles: [{ id: 'veh_1' }], servisLogs: [], bbmLogs: [], kmLogs: [
    { id: 'a', vehicleId: 'veh_1', date: '2026-11-01', km: 1000 },
    { id: 'b', vehicleId: 'veh_1', date: '2026-11-02', km: 999999 }
  ] };
  const { ctx, els, log } = mk(D);
  ctx.setKmEditId('b');
  setForm(els, '1100', '2026-11-02');
  await ctx.saveKm();
  assert.strictEqual(log.confirms.length, 0);
  assert.strictEqual(ctx.D.kmLogs.find((k) => k.id === 'b').km, 1100);
  assert.strictEqual(ctx.getVehicleKm('veh_1'), 1100);
});
test('S2918-23 lonjakan >500 km minta konfirmasi; batal = tidak tersimpan; tepat 500 tidak ditanya', async () => {
  const D = () => ({ vehicles: [{ id: 'veh_1' }], servisLogs: [], bbmLogs: [], kmLogs: [{ id: 'a', vehicleId: 'veh_1', date: '2026-12-01', km: 10000 }] });
  let h = mk(D(), { answers: [false] });
  setForm(h.els, '10501', '2026-12-02');
  await h.ctx.saveKm();
  assert.strictEqual(h.log.confirms.length, 1);
  assert.match(h.log.confirms[0], /Lonjakan KM lebih dari 500 km/);
  assert.strictEqual(h.ctx.D.kmLogs.length, 1);
  h = mk(D());
  setForm(h.els, '10501', '2026-12-02');
  await h.ctx.saveKm();
  assert.strictEqual(h.ctx.D.kmLogs.length, 2);
  h = mk(D());
  setForm(h.els, '10500', '2026-12-02');
  await h.ctx.saveKm();
  assert.strictEqual(h.log.confirms.length, 0);
  assert.strictEqual(h.ctx.D.kmLogs.length, 2);
});

// ---------- toast jujur ----------
test('S2918-24 toast jujur: peringatan bila KM kendaraan tidak berubah, ✅ bila berubah / backdate', () => {
  const { ctx } = mk(fixture());
  const t = ctx.fn.kmSavedToastText;
  assert.match(t('veh_1', 23000, [], true), /^⚠️ KM tersimpan, tetapi KM kendaraan masih 23\.086 km/);
  assert.match(t('veh_1', 23086, [], true), /^✅ KM diperbarui: 23\.086 km$/);
  assert.match(t('veh_1', 23000, [], false), /^✅ KM diperbarui: 23\.000 km$/);
  assert.match(t('veh_1', 23086, [{}, {}], true), /\(2 catatan dikoreksi\)/);
});

// ---------- OCR ----------
const ocr = () => loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js'], { D: { assets: [] } },
  ['extractOdometerKm', 'fixOdometerDecimalLoss']);
test('S2918-25 extractOdometerKm memakai floor (jalur label km dan fallback)', () => {
  const f = ocr().extractOdometerKm;
  assert.strictEqual(f('20724.7 km'), 20724);
  assert.strictEqual(f('20724,7 km'), 20724);
  assert.strictEqual(f('ODO 20724.9'), 20724);
  assert.strictEqual(f('12.345 km'), 12345);
});
test('S2918-26 fixOdometerDecimalLoss: 10x lipat dikoreksi, selain itu floor', () => {
  const f = ocr().fixOdometerDecimalLoss;
  assert.strictEqual(J(f(207247, 20724)), J({ km: 20724, adjusted: true }));
  assert.strictEqual(J(f(20725, 20724)), J({ km: 20725, adjusted: false }));
  assert.strictEqual(J(f(20724.9, 0)), J({ km: 20724, adjusted: false }));
  assert.strictEqual(J(f(150000, 20724)), J({ km: 150000, adjusted: false }));
  assert.strictEqual(J(f(30000, 20724)), J({ km: 30000, adjusted: false }));
});
