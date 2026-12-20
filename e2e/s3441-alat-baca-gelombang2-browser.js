// E2E browser nyata (opt-in) S3441: 4 alat baca gelombang 2 (get_vehicles_overview, get_fuel_log, get_service_history, get_renovation_projects)
// di balik saklar aiExtraTools. Bundle PRODUKSI + backup nyata.   BACKUP=/path/backup.json node e2e/s3441-alat-baca-gelombang2-browser.js
// Dibuktikan: saklar mati = 10 alat, nyala = 18; semua alat READ-ONLY (D identik); tak ada "[object Object]" (bentuk data asli, bukan mock);
// kendaraan non-SELF tak pernah muncul; angka alat = SOT yang sama dgn layar Kendaraan; ukuran hasil <= 6000 karakter.
'use strict';
const fs = require('node:fs'), path = require('node:path');
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
if (!process.env.BACKUP || !fs.existsSync(process.env.BACKUP)) { console.log('BACKUP=/path/backup.json wajib'); process.exit(2); }
const BK = JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'));
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); };
const NEW = ['get_vehicles_overview', 'get_fuel_log', 'get_service_history', 'get_renovation_projects'];
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  try {
    const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
    for (let i = 0; i < 3 && !(await loaded()); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    ck('Backup produksi termuat', await loaded());
    // backup produksi bisa sudah menyimpan aiExtraTools=true: paksa MATI dulu agar kondisi "mati" benar-benar diuji.
    await ev(() => { D.profile.aiExtraTools = false; });
    const off = await ev(() => ({ n: AIReadTools.neutralSpecs().length, names: AIReadTools.neutralSpecs().map((s) => s.name), exec: AIReadTools.execute('get_fuel_log', {}) }));
    ck('Saklar mati: 10 alat, alat baru tidak ditawarkan & ditolak', off.n === 10 && !NEW.some((x) => off.names.includes(x)) && /tidak dikenal/.test(JSON.stringify(off.exec)), off.n);
    await ev(() => { D.profile.aiExtraTools = true; });
    const on = await ev(() => { const n = AIReadTools.neutralSpecs(); return { n: n.length, names: n.map((s) => s.name), valid: AIToolAdapters.validate(n).length === 0 }; });
    ck('Saklar nyala: 18 alat, 4 alat baru tersedia & valid', on.n === 18 && NEW.every((x) => on.names.includes(x)) && on.valid, on.n);
    const run = await ev(() => {
      const snap = JSON.stringify(D); const out = {};
      ['get_vehicles_overview', 'get_fuel_log', 'get_service_history', 'get_renovation_projects'].forEach((n) => { try { out[n] = AIReadTools.execute(n, {}); } catch (e) { out[n] = { threw: String(e && e.message) }; } });
      const nonSelf = (D.vehicles || []).filter((v) => !isVehicleOwnershipSelf(v.id)).map((v) => ({ id: v.id, nama: v.name }));
      const self = (D.vehicles || []).filter((v) => isVehicleOwnershipSelf(v.id)).map((v) => v.id);
      return { out, same: JSON.stringify(D) === snap, nonSelf, self };
    });
    ck('Semua alat READ-ONLY: D identik sebelum/sesudah', run.same);
    ck('Tiap alat mengembalikan data tanpa error/exception pada data produksi', NEW.every((n) => run.out[n] && !run.out[n].threw && !run.out[n].error), NEW.map((n) => Object.keys(run.out[n] || {}).slice(0, 3)));
    const all = JSON.stringify(run.out);
    ck('Tidak ada "[object Object]" / "undefined" / "NaN" di keluaran (bentuk data asli)', !/\[object Object\]|"undefined"|NaN/.test(all));
    ck('Ukuran hasil tiap alat <= 6.000 karakter', NEW.every((n) => JSON.stringify(run.out[n]).length <= 6000), NEW.map((n) => JSON.stringify(run.out[n]).length));
    ck('Kendaraan non-SELF (FAMILY/THIRD_PARTY) tak pernah muncul di alat mana pun', run.nonSelf.every((v) => !all.includes(v.id) && !all.includes('"' + v.nama + '"')), run.nonSelf);
    ck('Overview memuat tepat kendaraan SELF', JSON.stringify(run.out.get_vehicles_overview.kendaraan.map((v) => v.id).sort()) === JSON.stringify(run.self.slice().sort()), run.self);
    const cmp = await ev(() => {
      const id = D.vehicles.find((v) => isVehicleOwnershipSelf(v.id)).id; const f = fuelEfficiency(id);
      const svc = CarNotesSOT.serviceHistory(id); const sumAll = svc.reduce((s, x) => s + (Number(x.cost) || 0), 0);
      return { id, km: Math.round(getVehicleKm(id)), kmPerL: Math.round(f.kmPerLiter * 10) / 10, rpKm: Math.round(f.rpPerKm), nSvc: svc.length, sumSvc: Math.round(sumAll), q: f.dataQuality && f.dataQuality.status };
    });
    const ov = run.out.get_vehicles_overview.kendaraan.find((v) => v.id === cmp.id);
    ck('Overview: KM, km/L, biaya/km, jumlah servis = SOT', ov.kmSekarang === cmp.km && ov.bbm.kmPerLiter === cmp.kmPerL && ov.bbm.biayaPerKm === cmp.rpKm && ov.jumlahServisTercatat === cmp.nSvc, { alat: [ov.kmSekarang, ov.bbm.kmPerLiter, ov.bbm.biayaPerKm, ov.jumlahServisTercatat], sot: cmp });
    ck('Overview: kualitasData = status dataQuality asli (bukan objek)', ov.bbm.kualitasData === cmp.q && Array.isArray(ov.bbm.penandaKualitas), { kualitasData: ov.bbm.kualitasData, penanda: ov.bbm.penandaKualitas });
    ck('Riwayat servis: totalServis & totalBiaya (SEMUA log) = SOT', run.out.get_service_history.totalServis === cmp.nSvc && run.out.get_service_history.totalBiaya === cmp.sumSvc, { alat: [run.out.get_service_history.totalServis, run.out.get_service_history.totalBiaya], sot: [cmp.nSvc, cmp.sumSvc] });
    ck('Log BBM: totalLogTercatat = jumlah log BBM kendaraan SELF', run.out.get_fuel_log.totalLogTercatat === (BK.bbmLogs || []).filter((l) => run.self.includes(l.vehicleId)).length, run.out.get_fuel_log.totalLogTercatat);
    const renov = await ev(() => { const o = AIReadTools.execute('get_renovation_projects', {}); const ps = (D.renovProjects || D.renovasiProjects || []); return { jumlahAlat: o.jumlah, jumlahData: ps.length, tertahan: o.totalDanaTertahan }; });
    ck('Renovasi: jumlah proyek alat = jumlah proyek di data', renov.jumlahAlat === renov.jumlahData, renov);
    // angka di LAYAR: halaman Catatan Kendaraan memuat km/L yang sama dengan alat
    const scr = await ev(async (v) => { showPage('carnotes'); await new Promise((r) => setTimeout(r, 1200)); const t = document.body.innerText; const f = (n) => [String(n).replace('.', ','), String(n)]; return { kmL: f(v.kmPerL).some((s) => t.includes(s)), km: [v.km.toLocaleString('id-ID'), String(v.km)].some((s) => t.includes(s)) }; }, cmp);
    ck('Layar Catatan Kendaraan menampilkan km/L yang sama dengan alat', scr.kmL, scr);
    ck('Layar Catatan Kendaraan menampilkan KM sekarang yang sama dengan alat', scr.km, scr);
    // layar Renovasi (daftar dirender fungsi aplikasi sendiri Renov.render() ke #renovList; showPage('renovasi') saja tak menampilkannya di harness): nama proyek & angka alat tampil
    const rv = await ev(async () => {
      const o = AIReadTools.execute('get_renovation_projects', {});
      showPage('home'); showPage('renovasi'); await new Promise((r) => setTimeout(r, 800)); Renov.render(); await new Promise((r) => setTimeout(r, 300));
      const el = document.getElementById('renovList'); const t = el ? el.innerText.replace(/\s+/g, ' ') : '';
      const fmt = (n) => Math.round(n).toLocaleString('id-ID');
      return { len: t.length, txt: t.slice(0, 200), rows: o.proyek.map((x) => ({ nama: x.nama, ada: t.toLowerCase().includes(String(x.nama).toLowerCase()), total: t.includes(fmt(x.totalItem)), terbayar: t.includes(fmt(x.terbayar)), vals: [x.totalItem, x.terbayar] })) };
    });
    ck('Layar Renovasi: tiap proyek dari alat tampil (nama)', rv.len > 0 && rv.rows.length > 0 && rv.rows.every((x) => x.ada), rv);
    ck('Layar Renovasi: total item & terbayar proyek sama dengan alat', rv.rows.every((x) => x.total && x.terbayar), rv.rows);
    const sh = await ev(() => { const o = AIReadTools.execute('get_service_history', {}); return { n: o.jumlahTanpaBiaya, note: /BUKAN berarti gratis/.test(o.catatanBiaya || ''), exp: CarNotesSOT.serviceHistory(D.vehicles.find((v) => isVehicleOwnershipSelf(v.id)).id).filter((x) => !(Number(x.cost) > 0)).length }; });
    ck('Riwayat servis: jumlahTanpaBiaya = SOT & ada catatan "bukan berarti gratis"', sh.n === sh.exp && sh.note, sh);
    const ex = await ev(() => {
      const id = D.vehicles.find((v) => isVehicleOwnershipSelf(v.id)).id;
      const bi = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
      const f = AIReadTools.execute('get_service_history', { bulan: bi });
      const expN = CarNotesSOT.serviceHistory(id).filter((x) => String(x.date || '').slice(0, 7) === bi);
      const fl = AIReadTools.execute('get_fuel_log', {});
      return { bi, filterBulan: f.filterBulan, n: f.totalServis, expN: expN.length, sum: f.totalBiaya, expSum: Math.round(expN.reduce((a, x) => a + (Number(x.cost) || 0), 0)), bad: AIReadTools.execute('get_service_history', { bulan: 'bulan ini' }).error, bulanBerjalan: fl.bulanBerjalan && fl.bulanBerjalan.bulan, ck: fl.catatanKualitas };
    });
    ck('Riwayat servis: filter bulan ini = SOT (jumlah & total biaya); format salah ditolak', ex.filterBulan === ex.bi && ex.n === ex.expN && ex.sum === ex.expSum && !!ex.bad, ex);
    ck('Log BBM: bulan berjalan ditandai parsial; kualitas warning memunculkan catatan', ex.bulanBerjalan === ex.bi && /warning/.test(ex.ck || ''), ex);
    const real = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada error JS tak terduga', real.length === 0, real);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
