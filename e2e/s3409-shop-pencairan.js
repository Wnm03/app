// S3409: preset tarif, penjualan marketplace masuk Piutang, pencairan, buka lagi, hapus.
//   node e2e/s3409-shop-pencairan.js   (opsional BACKUP=/path/backup.json)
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
    const bal = (id) => recalcAccBalance(id);
    const out = {};
    D.products.push({ id: 'e2eP', name: 'Cobek uji', stock: 5, hargaBeli: 60000, hargaJual: 100000 });
    Kasir.cart = [{ productId: 'e2eP', qty: 1 }]; Kasir.renderCart();
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('kasirCh_channel', 'shopee'); document.getElementById('kasirCh_adminPct').value = '8';
    document.querySelector('#kasirChWrap [data-preset]').click();
    set('kasirCh_channel', 'offline'); out.kosong = document.getElementById('kasirCh_adminPct').value;
    set('kasirCh_channel', 'shopee'); out.preset = document.getElementById('kasirCh_adminPct').value;
    const acc = document.getElementById('kasirAcc').value; const b0 = bal(acc);
    const n = D.cobek.length; Kasir.checkout(); await wait();
    const s = D.cobek[n]; const pi = D.piutang.find((x) => x.id === s.piutangLinkId);
    out.jual = { kas: bal(acc) - b0, piutang: pi && pi.nilai };
    ShopPayout.mount(); out.antre = ShopPayout.pending().some((x) => x.id === s.id);
    out.rec = ShopPayout.record(s.id, 90000);
    out.cair = { kas: bal(acc) - b0, laba: s.profit, lunas: pi.lunas };
    reverseShopReceivablePayoff(pi); pi.lunas = false; save();
    out.buka = { kas: bal(acc) - b0, laba: s.profit, tx: D.transactions.filter((t) => t.cobekFeeId === s.id || t.cobekPayoffId === s.id).length };
    out.rec2 = ShopPayout.record(s.id, 90000).ok;
    const del = Laporan.delete(s.id); await wait();
    const yes = document.querySelector('#confirmModalOverlay.open');
    out.konfirmasi = !!yes;
    if (yes) { [...yes.querySelectorAll('button')].pop().click(); await del; await wait(); }
    out.hapus = { kas: bal(acc) - b0, ada: D.cobek.some((x) => x.id === s.id), sisaPotongan: D.transactions.some((t) => t.cobekFeeId === s.id) };
    return out;
  });
  console.log(JSON.stringify(r)); console.log('errs', errs.slice(0, 3));
  await H.close();
  const ok = r.preset === '8' && r.kosong === '' && r.jual.kas === 0 && r.jual.piutang === 100000 && r.antre && r.rec.ok && r.cair.kas === 90000 && r.cair.laba === 30000 && r.buka.kas === 0 && r.buka.laba === 32000 && r.rec2 && r.hapus.kas === 0 && !r.hapus.ada && !r.hapus.sisaPotongan && !errs.length;
  console.log(ok ? 'OK' : 'GAGAL'); process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('ERR', e.message); process.exit(2); });
