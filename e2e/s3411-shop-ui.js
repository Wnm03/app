// S3411: menu aksi "⋯" (etalase + riwayat), satuan barang, tanpa error konsol.
//   node e2e/s3411-shop-ui.js   (opsional BACKUP=/path/backup.json)
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const fs = require('fs');
const harness = require('./dana-proyek-browser/harness');
(async () => {
  const H = await harness.start(); const { p, errs } = H;
  if (process.env.BACKUP) { await p.evaluate((d) => applyRestoredData(d), JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'))); await p.waitForTimeout(1500); }
  const out = {};
  const openCount = () => p.evaluate(() => document.querySelectorAll('.row-menu-panel:not([hidden])').length);
  const modalOpen = (sel) => p.evaluate((s) => !!document.querySelector(s + '.open'), sel);
  // --- Etalase ---
  await p.evaluate(() => { showPage('shop'); setShopTab('etalase'); }); await p.waitForTimeout(1200);
  out.etalaseMenuAda = await p.locator('#page-shop .shop-product-card .row-menu-btn').count();
  const btn = p.locator('#page-shop .shop-product-card .row-menu-btn').first();
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await p.waitForTimeout(300);
  out.bukaSatu = await openCount();
  out.ukuranTombol = await btn.evaluate((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
  const item = p.locator('#page-shop .row-menu-panel:not([hidden]) .row-menu-item').first();
  out.itemTinggi = await item.evaluate((e) => Math.round(e.getBoundingClientRect().height));
  // klik di sela panel (bukan item) tidak boleh membuka modal edit baris
  await p.locator('#page-shop .row-menu-panel:not([hidden])').click({ position: { x: 2, y: 2 } }); await p.waitForTimeout(300);
  out.modalSetelahKlikPanel = await modalOpen('#cobekModal') || await modalOpen('#productModal');
  await p.mouse.click(5, 300); await p.waitForTimeout(300);
  out.tutupLuar = await openCount();
  // buka lagi lalu buka menu kedua: yang pertama harus tertutup
  const btns = p.locator('#page-shop .shop-product-card .row-menu-btn');
  await btns.nth(0).click(); await btns.nth(1).click(); await p.waitForTimeout(300);
  out.hanyaSatuTerbuka = await openCount();
  await p.mouse.click(5, 300); await p.waitForTimeout(200);
  // tombol Ubah membuka modal dengan kolom satuan
  await p.locator('#page-shop .shop-product-card .shop-edit-btn').first().click(); await p.waitForTimeout(600);
  out.satuanField = await p.evaluate(() => !!document.getElementById('pSatuan') && !!document.getElementById('pSatuanList'));
  await p.evaluate(() => { const o = document.querySelector('.modal-overlay.open'); if (o) o.classList.remove('open'); });
  // --- Riwayat ---
  await p.evaluate(() => { showPage('shop'); setShopTab('riwayat'); }); await p.waitForTimeout(1200);
  const rb = p.locator('#page-shop #shopTab-riwayat .row-menu-btn').first();
  out.riwayatMenuAda = await p.locator('#page-shop #shopTab-riwayat .row-menu-btn').count();
  if (out.riwayatMenuAda) {
    await rb.scrollIntoViewIfNeeded(); await rb.click(); await p.waitForTimeout(300);
    out.riwayatBuka = await openCount();
    out.riwayatModalTerbuka = await modalOpen('#orderModal');
    out.riwayatItem = await p.locator('#page-shop .row-menu-panel:not([hidden]) .row-menu-item').allTextContents();
    // item menu harus benar-benar menjalankan aksinya (bukan tertelan pencegat klik baris)
    await p.locator('#page-shop .row-menu-panel:not([hidden]) .row-menu-item', { hasText: 'Retur sebagian' }).click(); await p.waitForTimeout(700);
    out.returTerbuka = await modalOpen('#shopReturnModal');
    out.menuTertutupSetelahPilih = await openCount();
  }
  console.log(JSON.stringify(out)); console.log('errs', errs.slice(0, 3));
  await H.close();
  const ok = out.etalaseMenuAda > 0 && out.bukaSatu === 1 && out.ukuranTombol[0] >= 44 && out.ukuranTombol[1] >= 44 && out.itemTinggi >= 44
    && !out.modalSetelahKlikPanel && out.tutupLuar === 0 && out.hanyaSatuTerbuka === 1 && out.satuanField
    && out.riwayatMenuAda > 0 && out.riwayatBuka === 1 && !out.riwayatModalTerbuka && out.returTerbuka && out.menuTertutupSetelahPilih === 0 && errs.length === 0;
  console.log(ok ? 'OK' : 'GAGAL'); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
