// E2E S3366 (opt-in): sub-tab Laporan > Dana Titipan dirender lazy di Chromium dgn backup asli.
//   BACKUP=/path/backup.json ROOT=/path/app [THROTTLE=4] [RUNS=3] node e2e/s3366-subtab-titipan-browser.js
// Memeriksa: (1) isi #danaTitipanTabList sebelum/sesudah sub-tab dibuka, (2) hash isi 8 grid Laporan tidak berubah,
// (3) waktu buka tab Laporan & waktu buka sub-tab titipan, (4) tanpa error konsol. Angka hanya perkiraan sandbox.
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
const BACKUP = process.env.BACKUP; if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP: set BACKUP'); process.exit(3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require(path.join(__dirname, 'dana-proyek-browser/harness'));
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const THROTTLE = Number(process.env.THROTTLE || 4); const RUNS = Number(process.env.RUNS || 3);
const GRIDS = ['budgetRecoGrid', 'cashflowProjGrid', 'financialGoalGrid', 'investPlannerGrid', 'debtOptimizerGrid', 'retirementPlannerGrid', 'financialHealthScoreGrid', 'financialRiskDashboardGrid'];
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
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
    const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
    const timed = async (fn) => { await sleep(300); const t0 = Date.now(); await p.evaluate(fn); await settle(); await settle(); return Date.now() - t0; };
    const titipanHtml = () => p.evaluate(() => { const e = document.getElementById('danaTitipanTabList'); return e ? e.innerHTML : null; });
    const grids = () => p.evaluate((g) => g.map((id) => { const e = document.getElementById(id); return e ? e.innerHTML.length : -1; }), GRIDS);
    for (let r = 0; r < RUNS; r++) {
      const run = {};
      await p.evaluate(() => { showPage('dashboard-hub'); }); await sleep(600);
      await p.evaluate(() => { showPage('keuangan'); }); await sleep(400);
      await p.evaluate(() => { setLaporanTab('ringkasan'); }); await sleep(200);
      run.openLaporan = await timed(() => keuOpenMore('laporan'));
      const before = await titipanHtml(); run.titipanLenBefore = before ? before.length : 0;
      run.grids = await grids();
      run.openTitipan = await timed(() => setLaporanTab('titipan'));
      const after = await titipanHtml(); run.titipanLenAfter = after ? after.length : 0; run.titipanHash = after ? sha(after.replace(/\s+/g, ' ')) : null;
      await p.evaluate(() => { setLaporanTab('ringkasan'); }); await sleep(200);
      out.runs.push(run);
    }
    const last = out.runs[out.runs.length - 1];
    out.gridHash = sha(JSON.stringify(last.grids)); out.grids = last.grids;
    out.titipanLenBefore = last.titipanLenBefore; out.titipanLenAfter = last.titipanLenAfter; out.titipanHash = last.titipanHash;
    out.openLaporan_median_ms = median(out.runs.map((x) => x.openLaporan)); out.openTitipan_median_ms = median(out.runs.map((x) => x.openTitipan));
    out.errors = errs.slice(0, 8);
  } catch (e) { out.fails.push('harness: ' + e.message); }
  console.log(JSON.stringify(out)); await H.close(); process.exit(out.fails.length ? 2 : 0);
})();
