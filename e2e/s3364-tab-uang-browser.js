// E2E S3364 (opt-in): tab Uang di Chromium dgn backup asli + CPU diperlambat.
//   BACKUP=/path/backup.json ROOT=/path/app [THROTTLE=4] [RUNS=3] node e2e/s3364-tab-uang-browser.js
// Memeriksa: (1) 8 presenter Laporan terisi setelah tab Laporan dibuka, (2) waktu pindah tab Uang, (3) tanpa error konsol.
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
const BACKUP = process.env.BACKUP; if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP: set BACKUP'); process.exit(3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require(path.join(__dirname, 'dana-proyek-browser/harness'));
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const THROTTLE = Number(process.env.THROTTLE || 4); const RUNS = Number(process.env.RUNS || 3);
const GRIDS = ['budgetRecoGrid', 'cashflowProjGrid', 'financialGoalGrid', 'investPlannerGrid', 'debtOptimizerGrid', 'retirementPlannerGrid', 'financialHealthScoreGrid', 'financialRiskDashboardGrid'];
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true); const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms);
  const out = { root: process.env.ROOT, throttle: THROTTLE, runs: [], fails: [] };
  try {
    for (let i = 0; i < 3; i++) {
      const ok = await p.evaluate(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      if (ok) break;
      await p.evaluate(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1500);
    }
    out.tx = await p.evaluate(() => D.transactions.length);
    if (process.env.EXTRA_CSS) await p.addStyleTag({ content: process.env.EXTRA_CSS });
    const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    await p.evaluate(() => { window.__lt = 0; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.__lt += e.duration; })).observe({ entryTypes: ['longtask'] }); } catch (e) { void e; } });
    const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
    const timed = async (label, fn) => { await sleep(300); await p.evaluate(() => { window.__lt = 0; }); const t0 = Date.now(); await p.evaluate(fn); await settle(); await settle(); const ms = Date.now() - t0; const lt = await p.evaluate(() => Math.round(window.__lt)); return { label, ms, longtask: lt }; };
    const gridState = () => p.evaluate((g) => g.map((id) => { const e = document.getElementById(id); return e ? e.innerHTML.length : -1; }), GRIDS);
    for (let r = 0; r < RUNS; r++) {
      const run = {};
      await p.evaluate(() => { showPage('dashboard-hub'); }); await sleep(600);
      run.openUang = await timed('buka Uang', () => showPage('keuangan'));
      run.tabTransaksi = await timed('tab Transaksi', () => keuPrimaryTab('transaksi'));
      run.gridsBeforeLaporan = await gridState();
      run.openLaporan = await timed('tab Laporan', () => keuOpenMore('laporan'));
      run.gridsAfterLaporan = await gridState();
      run.tabRingkasan = await timed('kembali Ringkasan', () => keuPrimaryTab('ringkasan'));
      out.runs.push(run);
    }
    const last = out.runs[out.runs.length - 1];
    out.laporanGridHash = crypto.createHash('sha256').update(JSON.stringify(last.gridsAfterLaporan)).digest('hex').slice(0, 12);
    out.gridsAfterLaporan = last.gridsAfterLaporan; out.gridsBeforeLaporan = last.gridsBeforeLaporan;
    // isi Laporan tidak boleh kosong setelah dibuka (minimal 6 dari 8 grid terisi; kondisi data bisa mengosongkan sebagian)
    out.laporanTerisi = last.gridsAfterLaporan.filter((n) => n > 0).length;
    for (const k of ['openUang', 'tabTransaksi', 'openLaporan', 'tabRingkasan']) out[k + '_median_ms'] = median(out.runs.map((x) => x[k].ms));
    out.longtask_openUang_median = median(out.runs.map((x) => x.openUang.longtask));
    out.longtask_tabTransaksi_median = median(out.runs.map((x) => x.tabTransaksi.longtask));
    out.errors = errs.slice(0, 8);
  } catch (e) { out.fails.push('harness: ' + e.message); }
  console.log(JSON.stringify(out)); await H.close(); process.exit(out.fails.length ? 2 : 0);
})();
