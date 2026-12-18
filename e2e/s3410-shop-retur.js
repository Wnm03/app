// S3410: retur parsial di UI, kartu omzet UMKM & laba per kanal di Laporan, edit terblokir, batal membersihkan retur.
//   node e2e/s3410-shop-retur.js   (opsional BACKUP=/path/backup.json)
process.env.ROOT = require('path').resolve(process.env.ROOT || require('path').join(__dirname, '..'));
const fs = require('fs');
const harness = require('./dana-proyek-browser/harness');
(async () => {
  const H = await harness.start(); const { p, errs } = H;
  if (process.env.BACKUP) { await p.evaluate((d) => applyRestoredData(d), JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8'))); await p.waitForTimeout(1500); }
  await p.evaluate(() => { showPage('shop'); setShopTab('kasir'); });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => {
    const wait = () => new Promise((res) => setTimeout(res, 700));
    const p_roundtrip = async () => { const copy = JSON.parse(JSON.stringify(D)); return { ret: (copy.shopReturns || []).length, refund: (copy.cobek.find((x) => x.returnRefund) || {}).returnRefund }; };
    const bal = (id) => recalcAccBalance(id);
    const confirmYes = async () => { await wait(); const y = document.querySelector('#confirmModalOverlay.open'); if (y) [...y.querySelectorAll('button')].pop().click(); await wait(); return !!y; };
    const out = {};
    D.products.push({ id: 'e2eR', name: 'Cobek retur', stock: 5, hargaBeli: 60000, hargaJual: 100000 });
    Kasir.cart = [{ productId: 'e2eR', qty: 3 }]; Kasir.renderCart();
    const acc = document.getElementById('kasirAcc').value; const b0 = bal(acc);
    const n = D.cobek.length; Kasir.checkout(); await wait();
    const s = D.cobek[n]; const prod = D.products.find((x) => x.id === 'e2eR');
    out.jual = { kas: bal(acc) - b0, stok: prod.stock, laba: s.profit };
    const row = Order.rowHTML(s);
    out.tombol = row.includes('ShopReturn.open');
    ShopReturn.open(s.id); await wait();
    out.modalBuka = !!document.querySelector('#shopReturnModal.open');
    const inp = document.querySelector('#shopReturnBody [data-ret-pid="e2eR"]');
    inp.value = '1'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('shopRetFee').value = '5000'; document.getElementById('shopRetFee').dispatchEvent(new Event('input', { bubbles: true }));
    out.preview = document.getElementById('shopRetPreview').textContent;
    const sub = ShopReturn.submit(); out.konfirmasi = await confirmYes(); await sub; await wait();
    out.retur = { kas: bal(acc) - b0, stok: prod.stock, laba: s.profit, refund: s.returnRefund, badge: Order.rowHTML(s).includes('Retur sebagian</span>'), modalTutup: !document.querySelector('#shopReturnModal.open') };
    out.omzet = Laporan.revenueAmount(s);
    Order.openEditModal(s.id); await wait();
    out.editBlok = !document.querySelector('#orderModal.open');
    showPage('shop'); setShopTab('laporan'); await wait(); Laporan.renderTab(); await wait();
    out.kartu = { pajak: !!document.getElementById('shopTaxTrackCard'), kanal: !!document.getElementById('shopChannelReportCard'), teks: (document.getElementById('shopTaxTrackCard') || {}).textContent || '' };
    const rt = await p_roundtrip();
    out.simpan = rt;
    const del = Laporan.delete(s.id); await wait(); await confirmYes(); await del; await wait();
    out.hapus = { stok: prod.stock, kas: bal(acc) - b0, ada: D.cobek.some((x) => x.id === s.id), sisaRetur: D.transactions.some((t) => t.cobekReturnId) };
    return out;
  });
  console.log(JSON.stringify(r)); console.log('errs', errs.slice(0, 3));
  await H.close();
  const ok = r.jual.kas === 300000 && r.jual.stok === 2 && r.jual.laba === 120000 && r.tombol && r.modalBuka && r.konfirmasi
    && r.retur.kas === 300000 - 105000 && r.retur.stok === 3 && r.retur.refund === 100000 && r.retur.laba === 120000 - 100000 + 60000 - 5000 && r.retur.badge && r.retur.modalTutup
    && r.omzet === 200000 && r.editBlok && r.kartu.pajak && r.kartu.kanal && /Omzet UMKM/.test(r.kartu.teks) && r.simpan.ret === 1 && r.simpan.refund === 100000 && r.hapus.stok === 5 && r.hapus.kas === 0 && !r.hapus.ada && !r.hapus.sisaRetur && errs.length === 0;
  console.log(ok ? 'OK' : 'GAGAL'); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
