// S3406: kartu BI bisa diklik, Ringkasan Eksekutif terisi, kartu Siap Pulang muncul.
//   node e2e/s3406-shop-bi-klik.js   (opsional BACKUP=/path/backup.json; data pribadi tidak ikut repo)
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const fs = require('fs');
const harness = require('./dana-proyek-browser/harness');
(async () => {
  const H = await harness.start(); const { p, errs } = H; const bad = [];
  if (process.env.BACKUP) {
    await p.evaluate((d) => applyRestoredData(d), JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8')));
    await p.waitForTimeout(1500);
  }
  await p.evaluate(() => { showPage('shop'); setShopTab('bi'); });
  await p.waitForTimeout(800);
  const exec = await p.locator('#biExecutiveSummaryGrid .findash-card').count();
  if (!exec) bad.push('Ringkasan Eksekutif kosong');
  for (const g of ['biHealthScoreGrid', 'biDecisionPanelGrid', 'biTrendGrid', 'biExecutiveSummaryGrid']) {
    const card = p.locator(`#${g} [data-action="BusinessIntelligencePresenter.openDrillDown"]`).first();
    if (!(await card.count())) { bad.push(g + ': tidak ada kartu klik'); continue; }
    await card.click(); await p.waitForTimeout(350);
    const r = await p.evaluate(() => ({ open: document.getElementById('biDrillDownModal').classList.contains('open'), len: document.getElementById('biDrillDownBody').innerText.trim().length }));
    console.log(g, JSON.stringify(r));
    if (!r.open || !r.len) bad.push(g + ': modal tidak terbuka/kosong');
    await p.locator('#biDrillDownModal .modal-close').click(); await p.waitForTimeout(350);
    if (await p.evaluate(() => document.getElementById('biDrillDownModal').classList.contains('open'))) bad.push(g + ': modal tidak tertutup');
  }
  // Siap Pulang: tersembunyi tanpa pre-order, muncul kalau ada order belum diserahkan (di memori saja)
  const sp = await p.evaluate(() => {
    const vis = () => getComputedStyle(document.getElementById('siapPulangCard')).display !== 'none';
    D.cobek = D.cobek || []; SiapPulang.render(); const before = D.cobek.some((c) => c.items && c.delivered === false) ? null : vis();
    D.cobek.push({ id: 'e2e-sp', date: '2026-12-17', delivered: false, items: [{ name: 'Cobek uji', qty: 2 }] });
    SiapPulang.render(); const after = vis(); D.cobek.pop(); SiapPulang.render();
    return { before, after };
  });
  console.log('exec', exec, 'siapPulang', JSON.stringify(sp));
  if (sp.before === true || !sp.after) bad.push('Siap Pulang salah tampil');
  if (errs.length) bad.push('error: ' + errs.slice(0, 3).join(' | '));
  await H.close();
  console.log(bad.length ? 'GAGAL ' + bad.join('; ') : 'OK');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
