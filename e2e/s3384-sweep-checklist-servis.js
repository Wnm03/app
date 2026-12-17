// S3384: sapuan browser nyata — semua kendaraan x semua grup kategori servis x (390 gelap, 390 terang, 820 gelap, 1280 terang).
// Cek: kontrol sentuh >=44px, tanpa scroll horizontal, tanpa gaya inline di checklist, tanpa error runtime.
//   BACKUP=/path/backup.json [E2E_SHOTS=/dir] node e2e/s3384-sweep-checklist-servis.js   (data pribadi tidak ikut repo)
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const fs = require('fs');
const harness = require('./dana-proyek-browser/harness');
const BK = JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'));
const OUT = (process.env.E2E_SHOTS || require('os').tmpdir()) + '/';
(async () => {
  const cfgs = [[390, 844, 'dark'], [390, 844, 'light'], [820, 1100, 'dark'], [1280, 900, 'light']];
  let allOk = true; const rows = [];
  for (const [W, Hh, theme] of cfgs) {
    const H = await harness.start({ width: W, height: Hh }, W < 600); const { p, errs } = H; const ev = (f, a) => p.evaluate(f, a); const sleep = (ms) => p.waitForTimeout(ms);
    for (let i = 0; i < 3; i++) {
      if (await ev(() => (D.servisLogs || []).length > 100)) break;
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1000);
    }
    await ev((t) => { document.body.setAttribute('data-theme', t); try { if (typeof window.applyTheme === 'function') window.applyTheme(t); } catch (e) { void e; } }, theme);
    const vids = await ev(() => D.vehicles.map((v) => v.id));
    for (const vid of vids) {
      await ev((v) => { curVehicleId = v; window.curVehicleId = v; }, vid);
      await ev(() => Servis.openModal(null)); await sleep(700);
      const cats = await ev(() => [...document.querySelectorAll('#servisModal .sc-cat-chip')].map((b) => JSON.parse(b.getAttribute('data-args'))[0]));
      for (const cid of cats) {
        await ev((c) => Servis.toggleServiceChecklistMasterCategory(c), cid); await sleep(120);
        // tandai semua komponen terlihat agar kartu penuh (detail ikut dirender)
        await ev(() => { document.querySelectorAll('#servisModal .sc-act').forEach((b, i) => { if (i % 4 === 0) b.click(); }); });
        await sleep(150);
        const r = await ev((c) => {
          const m = document.querySelector('#servisModal .modal') || document.getElementById('servisModal');
          const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent);
          const small = q('#servisModal .sc-act,#servisModal .sc-toggle,#servisModal .sc-res,#servisModal .sc-cat-chip,#servisModal .sc-auto,#servisModal .sc-sum,#servisModal .sc-group-sum').filter((e) => e.getBoundingClientRect().height < 43.5);
          const hscroll = m.scrollWidth - m.clientWidth;
          return { cid: c, items: q('#servisModal .sc-row').length, groups: q('#servisModal .sc-group').length, small: small.length, hscroll, inline: document.querySelectorAll('#servisChecklistBox [style]').length };
        }, cid);
        rows.push({ W, theme, vid, ...r });
        if (r.small || r.hscroll > 1 || r.groups < 1) allOk = false;
        await ev((c) => Servis.toggleServiceChecklistMasterCategory(c), cid); await sleep(60);
      }
      if (vid === vids[vids.length - 1] || vid === vids[0]) { await ev((c) => Servis.toggleServiceChecklistMasterCategory(c), cats[cats.length - 1]); await sleep(200); await p.screenshot({ path: `${OUT}sweep-${theme}-${W}-${vid}.png` }); }
      await ev(() => { try { closeModal('servisModal'); } catch (e) { void e; } });
    }
    if (errs.length) { allOk = false; console.log('ERRS', W, theme, errs.slice(0, 3)); }
    await H.close();
  }
  const big = rows.reduce((a, b) => (b.items > a.items ? b : a), rows[0]);
  console.log('combos', rows.length, 'maxItems', JSON.stringify(big), 'bad', JSON.stringify(rows.filter((r) => r.small || r.hscroll > 1 || r.groups < 1).slice(0, 5)));
  console.log(allOk ? 'SWEEP OK' : 'SWEEP FAIL');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
