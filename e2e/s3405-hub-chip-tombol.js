// S3405: chip "＋ nama" di Hub membuka form pembuat data pertama.
//   node e2e/s3405-hub-chip-tombol.js
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
(async () => {
  const H = await harness.start(); const { p, errs } = H; const bad = [];
  for (const [key, modal] of [['per-edufund', 'eduFundModal'], ['per-pengingat', 'reminderModal'], ['ai-chat', null]]) {
    await p.evaluate(() => { showPage('dashboard-hub'); DashboardHubHero.renderFeatureGrid(); });
    await p.waitForTimeout(400);
    const chip = p.locator(`[data-action="DashboardHub.addFirst"][data-args*="${key}"]`).first();
    if (!(await chip.count())) { bad.push(key + ': chip tidak ada'); continue; }
    await chip.evaluate((el) => el.click()); await p.waitForTimeout(900);
    const ok = await p.evaluate((m) => m ? document.getElementById(m).classList.contains('open') : document.activeElement === document.getElementById('chatInput') || !!document.getElementById('chatInput').offsetParent, modal);
    console.log(key, ok);
    if (!ok) bad.push(key + ': tujuan tidak terbuka');
    if (modal) await p.evaluate((m) => closeModal(m), modal);
  }
  if (errs.length) bad.push('error: ' + errs.slice(0, 3).join(' | '));
  await H.close();
  console.log(bad.length ? 'GAGAL ' + bad.join('; ') : 'OK');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
