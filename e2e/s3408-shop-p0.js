// S3408: panel kanal di Kasir, checkout Shopee mengurangi laba, field Order & ongkos angkut terpasang.
//   node e2e/s3408-shop-p0.js   (opsional BACKUP=/path/backup.json)
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const fs = require('fs');
const harness = require('./dana-proyek-browser/harness');
(async () => {
  const H = await harness.start(); const { p, errs } = H; const bad = [];
  if (process.env.BACKUP) { await p.evaluate((d) => applyRestoredData(d), JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'))); await p.waitForTimeout(1500); }
  await p.evaluate(() => { showPage('shop'); setShopTab('kasir'); });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    D.products.push({ id: 'e2eP', name: 'Cobek uji', stock: 5, hargaBeli: 60000, hargaJual: 100000 });
    Kasir.cart = [{ productId: 'e2eP', qty: 1 }]; Kasir.renderCart();
    const box = document.getElementById('kasirChWrap'); if (!box) return { box: false };
    box.open = true;
    document.getElementById('kasirCh_channel').value = 'shopee';
    document.getElementById('kasirCh_adminPct').value = '8';
    const preview = Kasir.computeTotals().profit;
    const n = D.cobek.length;
    Kasir.checkout(); await new Promise((res) => setTimeout(res, 800));
    const s = D.cobek[n];
    const hpp = ShopHPP.backfillCandidates().length;
    Order.openModal();
    return { box: true, preview, saved: s && { channel: s.channel, profit: s.profit, fee: s.fees && s.fees.total }, orderBox: !!document.getElementById('oChWrap'), reset: document.getElementById('kasirCh_adminPct').value, hpp,
      overflow: document.documentElement.scrollWidth > window.innerWidth };
  });
  console.log(JSON.stringify(r));
  if (!r.box) bad.push('panel Kasir tidak ada');
  if (r.preview !== 32000) bad.push('pratinjau laba ' + r.preview);
  if (!r.saved || r.saved.profit !== 32000 || r.saved.fee !== 8000 || r.saved.channel !== 'shopee') bad.push('record salah');
  if (!r.orderBox) bad.push('panel Order tidak ada');
  if (r.reset !== '') bad.push('isian tidak direset');
  if (errs.length) bad.push('error: ' + errs.slice(0, 3).join(' | '));
  await H.close();
  console.log(bad.length ? 'GAGAL ' + bad.join('; ') : 'OK');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
