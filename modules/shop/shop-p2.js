// S3410 (P1 C+D Shop): retur parsial berdana, pelacak omzet UMKM, laporan laba bersih per kanal.
// Aditif: penjualan tanpa retur tidak berubah. Stok kembali lewat ProductRepository; catatan di D.shopReturns (dibaca alur batal transaksi).
const ShopReturn = {
  _num(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; },
  _sale(id) { return (D.cobek || []).find((s) => s && s.id === id) || null; },
  _posted(sale) { return (D.shopReturns || []).filter((r) => r && r.saleId === sale.id && r.status === 'POSTED'); },
  // Sisa qty per produk yang masih bisa diretur (dijual dikurangi retur POSTED).
  remaining(sale) {
    const sold = {}, name = {};
    ((sale && sale.items) || []).forEach((it) => {
      const k = String(it.productId);
      sold[k] = (sold[k] || 0) + Math.max(0, ShopReturn._num(it.qty));
      name[k] = it.name;
    });
    ShopReturn._posted(sale).forEach((r) => (r.items || []).forEach((it) => {
      const k = String(it.productId);
      if (sold[k] !== undefined) sold[k] = Math.max(0, sold[k] - ShopReturn._num(it.qty));
    }));
    return Object.keys(sold).filter((k) => sold[k] > 0).map((k) => ({ productId: k, name: name[k], qty: sold[k] }));
  },
  _openPiutang(sale) {
    const p = sale && sale.piutangLinkId ? (D.piutang || []).find((x) => x && x.id === sale.piutangLinkId) : null;
    return !!p && !p.lunas;
  },
  // Alasan retur ditolak, atau null bila boleh.
  blocked(sale) {
    if (!sale || !Array.isArray(sale.items) || !sale.items.length) return 'Transaksi lama tanpa rincian barang tidak bisa diretur sebagian';
    if (ShopReturn._openPiutang(sale)) return 'Transaksi masih punya piutang belum lunas. Catat pelunasan/pencairan dulu, atau batalkan transaksi';
    if (!ShopReturn.remaining(sale).length) return 'Semua barang sudah diretur';
    return null;
  },
  hasReturns(sale) { return !!sale && ShopReturn._posted(sale).length > 0; },
  // Nilai barang yang dikembalikan: harga x qty dikurangi bagian diskon yang sebanding. Ongkir tidak ikut.
  value(sale, qtyByProduct) {
    const sub = Math.max(0, ShopReturn._num(sale.subtotal));
    const disc = sub > 0 ? Math.min(Math.max(0, ShopReturn._num(sale.diskon)), sub) : 0;
    let gross = 0, cogs = 0;
    ((sale.items) || []).forEach((it) => {
      const q = ShopReturn._num(qtyByProduct[String(it.productId)]);
      if (!(q > 0)) return;
      const soldQ = Math.max(1, ShopReturn._num(it.qty));
      const share = Math.min(q, soldQ) / soldQ;
      gross += ShopReturn._num(it.harga) * ShopReturn._num(it.qty) * share;
      const c = Number(it.cogs), u = Number(it.unitCost);
      cogs += Number.isFinite(c) ? c * share : (Number.isFinite(u) ? u * Math.min(q, soldQ) : 0);
    });
    const net = sub > 0 ? gross - disc * (gross / sub) : gross;
    return { refund: Math.round(net), cogs: Math.round(cogs) };
  },
  // Efek ke laba: omzet hilang, modal kembali hanya bila barang masuk stok lagi, dikurangi biaya retur.
  profitDelta(refund, cogs, restock, fee) {
    return -Math.max(0, ShopReturn._num(refund)) + (restock ? Math.max(0, ShopReturn._num(cogs)) : 0) - Math.max(0, ShopReturn._num(fee));
  },
  _account(sale) {
    const tx = sale.txLinkId ? (D.transactions || []).find((t) => t && t.id === sale.txLinkId) : null;
    return (tx && tx.accountId) || sale.accountId || (D.accounts && D.accounts[0] && D.accounts[0].id) || '';
  },
  // opts: { qtyByProduct, refund, fee, restock, reason }
  post(saleId, opts) {
    const sale = ShopReturn._sale(saleId), o = opts || {};
    const why = ShopReturn.blocked(sale);
    if (why) return { ok: false, message: why };
    const qty = {};
    const rem = {}; ShopReturn.remaining(sale).forEach((r) => { rem[r.productId] = r.qty; });
    for (const k of Object.keys(o.qtyByProduct || {})) {
      const q = ShopReturn._num(o.qtyByProduct[k]);
      if (q <= 0) continue;
      if (!(rem[k] >= q)) return { ok: false, message: 'Qty retur melebihi sisa yang bisa diretur' };
      qty[k] = q;
    }
    if (!Object.keys(qty).length) return { ok: false, message: 'Isi jumlah barang yang diretur' };
    const val = ShopReturn.value(sale, qty);
    const maxRefund = Math.max(0, Math.round(ShopReturn._num(sale.subtotal) - Math.min(ShopReturn._num(sale.diskon), ShopReturn._num(sale.subtotal)) - ShopReturn._num(sale.returnRefund)));
    const refund = o.refund === undefined || o.refund === '' || o.refund === null ? val.refund : Math.round(ShopReturn._num(o.refund));
    const fee = Math.max(0, Math.round(ShopReturn._num(o.fee)));
    if (refund < 0 || refund > maxRefund) return { ok: false, message: 'Dana kembali harus 0 sampai ' + maxRefund };
    const restock = o.restock !== false;
    const account = ShopReturn._account(sale);
    if ((refund > 0 || fee > 0) && !account) return { ok: false, message: 'Akun kas untuk pengembalian dana tidak ditemukan' };
    if (typeof captureShopSaleSnapshot !== 'function' || typeof restoreShopSaleSnapshot !== 'function') return { ok: false, message: 'Mesin retur belum siap' };
    const snap = captureShopSaleSnapshot();
    try {
      // Catatan retur memakai bentuk D.shopReturns yang dibaca shopSaleItemsRemaining() saat transaksi dibatalkan.
      if (!Array.isArray(D.shopReturns)) D.shopReturns = [];
      const recId = 'ret_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const items = [];
      let cogsBack = 0;
      Object.keys(qty).forEach((k) => {
        const line = (sale.items || []).find((it) => String(it.productId) === k);
        const unit = line && Number.isFinite(Number(line.unitCost)) ? Number(line.unitCost) : (line && Number(line.qty) > 0 && Number.isFinite(Number(line.cogs)) ? Number(line.cogs) / Number(line.qty) : 0);
        const p = (D.products || []).find((x) => x && String(x.id) === k);
        if (restock) {
          if (!p) throw new Error('Produk retur tidak ditemukan');
          // Hanya SKU utama yang kembali; komponen bundel dipulihkan penuh oleh alur batal transaksi.
          if (typeof ProductRepository !== 'undefined' && ProductRepository.mutateStockDelta) {
            const m = ProductRepository.mutateStockDelta(p, qty[k], { source: 'sale-return', reason: o.reason || 'Retur pembeli', refType: 'shopReturn', refId: saleId, idempotencyKey: 'ret:' + recId + ':' + k });
            if (!m || !m.ok) throw new Error((m && m.reason) || 'Mutasi stok retur gagal');
          } else { p.stock = Math.max(0, ShopReturn._num(p.stock)) + qty[k]; }
          cogsBack += unit * qty[k];
        }
        items.push({ productId: line ? line.productId : k, qty: qty[k], unitCost: unit, cogsReversal: restock ? unit * qty[k] : 0 });
      });
      let txId = null;
      const cash = refund + fee;
      if (cash > 0) {
        txId = uid();
        FinanceTxSOT.create({ id: txId, type: 'expense', amount: cash, category: 'Bisnis', subcategory: 'Cobek', accountId: account, payMethod: 'tunai', note: 'Retur ' + ((sale.customer && sale.customer.name) || 'pembeli') + (fee > 0 ? ' (dana ' + refund + ' + biaya ' + fee + ')' : ''), date: todayStr(), cobekReturnId: recId });
      }
      const delta = ShopReturn.profitDelta(refund, restock ? cogsBack : 0, restock, fee);
      const rec = { id: recId, saleId, status: 'POSTED', date: new Date().toISOString(), items, totalCogsReversal: restock ? cogsBack : 0, reason: o.reason || 'Retur pembeli', refund, fee, restock, profitDelta: delta, refundTxId: txId, value: val.refund };
      D.shopReturns.push(rec);
      sale.returnStatus = 'PARTIAL_OR_FULL';
      sale.returnCompletionStatus = ShopReturn.remaining(sale).length ? 'PARTIAL' : 'FULL';
      sale.returnCogsReversed = ShopReturn._num(sale.returnCogsReversed) + rec.totalCogsReversal;
      sale.returnRefund = ShopReturn._num(sale.returnRefund) + refund;
      sale.returnFee = ShopReturn._num(sale.returnFee) + fee;
      sale.returnProfitDelta = ShopReturn._num(sale.returnProfitDelta) + delta;
      sale.profit = ShopReturn._num(sale.profit) + delta;
      if (typeof save === 'function' && save() === false) throw new Error('Gagal menyimpan');
      return { ok: true, refund, fee, delta, restock, return: rec };
    } catch (e) {
      restoreShopSaleSnapshot(snap);
      if (typeof save === 'function') save();
      return { ok: false, message: (e && e.message) || 'Retur gagal' };
    }
  },
  // Dipanggil saat transaksi dibatalkan: pengeluaran retur ikut dihapus agar saldo akun kembali tepat.
  onSaleDeleted(sale) {
    if (!sale) return;
    ShopReturn._posted(sale).forEach((r) => { if (r.refundTxId && typeof FinanceTxSOT !== 'undefined') FinanceTxSOT.removeById(r.refundTxId); });
  },
  badge(sale) {
    if (!sale || !ShopReturn.hasReturns(sale)) return '';
    const full = sale.returnCompletionStatus === 'FULL';
    return ' <span class="acc-chip u-cacc4" style="background:var(--accent4-soft)">' + (full ? 'Diretur penuh' : 'Retur sebagian') + '</span>';
  },
  // S3411: syarat dipisah supaya menu "⋯" riwayat memakai aturan yang sama dengan btn().
  canReturn(sale) { return !!(sale && Array.isArray(sale.items) && sale.items.length); },
  btn(sale) {
    if (!ShopReturn.canReturn(sale)) return '';
    return '<button class="tx-del" data-stop="1" data-action="ShopReturn.open" data-args="' + escapeHtml(JSON.stringify([sale.id])) + '" aria-label="Retur sebagian" title="Retur sebagian">📦</button>';
  },
  _cur: null,
  open(id) {
    const sale = ShopReturn._sale(id);
    const why = ShopReturn.blocked(sale);
    if (why) { toast('⚠️ ' + why); return; }
    ShopReturn._cur = id;
    const body = document.getElementById('shopReturnBody');
    if (!body) return;
    const rows = ShopReturn.remaining(sale).map((r) => '<div class="fg"><label class="fl" for="shopRet_' + escapeHtml(r.productId) + '">' + escapeHtml(r.name) + ' (maks ' + r.qty + ')</label><input type="number" min="0" max="' + r.qty + '" step="any" inputmode="decimal" class="fi" data-ret-pid="' + escapeHtml(r.productId) + '" id="shopRet_' + escapeHtml(r.productId) + '" placeholder="0"></div>').join('');
    body.innerHTML = '<div class="u-fs12 u-t2 u-mb8">' + escapeHtml((sale.customer && sale.customer.name) || 'Transaksi') + ' · ' + escapeHtml(sale.date || '') + '</div>' + rows
      + '<div class="fg"><label class="fl" for="shopRetRefund">Dana dikembalikan ke pembeli (Rp)</label><input type="number" min="0" inputmode="numeric" class="fi" id="shopRetRefund" placeholder="otomatis dari barang"></div>'
      + '<div class="fg"><label class="fl" for="shopRetFee">Biaya retur (Rp, ongkir balik dll)</label><input type="number" min="0" inputmode="numeric" class="fi" id="shopRetFee" placeholder="0"></div>'
      + '<label class="u-flex u-gap8 u-mb8"><input type="checkbox" id="shopRetRestock" checked><span class="u-fs12">Barang masih layak jual, masuk stok lagi</span></label>'
      + '<div class="fg"><label class="fl" for="shopRetReason">Alasan (opsional)</label><input type="text" class="fi" id="shopRetReason" maxlength="120"></div>'
      + '<div class="u-fs12 u-t2 u-mb8" id="shopRetPreview"></div>'
      + '<button type="button" class="btn btn-primary" data-action="ShopReturn.submit">Catat retur</button>';
    body.oninput = () => ShopReturn.preview();
    body.onchange = () => ShopReturn.preview();
    ShopReturn.preview();
    if (typeof openModal === 'function') openModal('shopReturnModal');
  },
  _read() {
    const qty = {};
    document.querySelectorAll('#shopReturnBody [data-ret-pid]').forEach((el) => { const q = ShopReturn._num(el.value); if (q > 0) qty[el.getAttribute('data-ret-pid')] = q; });
    const g = (i) => { const el = document.getElementById(i); return el ? el.value : ''; };
    const rc = document.getElementById('shopRetRestock');
    return { qtyByProduct: qty, refund: g('shopRetRefund'), fee: g('shopRetFee'), restock: rc ? rc.checked : true, reason: g('shopRetReason').trim() };
  },
  preview() {
    const sale = ShopReturn._sale(ShopReturn._cur), el = document.getElementById('shopRetPreview');
    if (!sale || !el) return;
    const o = ShopReturn._read();
    if (!Object.keys(o.qtyByProduct).length) { el.textContent = 'Isi jumlah barang yang diretur.'; return; }
    const v = ShopReturn.value(sale, o.qtyByProduct);
    const refund = o.refund === '' ? v.refund : Math.round(ShopReturn._num(o.refund));
    const d = ShopReturn.profitDelta(refund, v.cogs, o.restock, o.fee);
    el.textContent = 'Dana kembali ' + fmtFull(refund) + (ShopReturn._num(o.fee) > 0 ? ' + biaya ' + fmtFull(ShopReturn._num(o.fee)) : '') + '. Laba transaksi berubah ' + fmtFullSigned(d) + (o.restock ? '' : ' (barang rusak: modal tidak kembali)') + '.';
  },
  async submit() {
    const id = ShopReturn._cur, o = ShopReturn._read();
    if (!Object.keys(o.qtyByProduct).length) { toast('⚠️ Isi jumlah barang yang diretur'); return; }
    const sale = ShopReturn._sale(id);
    if (!sale) return;
    const v = ShopReturn.value(sale, o.qtyByProduct);
    const refund = o.refund === '' ? v.refund : Math.round(ShopReturn._num(o.refund));
    if (!(await askConfirm('Catat retur? Dana ' + fmtFull(refund + Math.max(0, Math.round(ShopReturn._num(o.fee)))) + ' keluar dari akun kas dan stok ' + (o.restock ? 'bertambah' : 'tidak bertambah (rusak)') + '.'))) return;
    const r = ShopReturn.post(id, o);
    toast(r.ok ? '✅ Retur tercatat' : '⚠️ ' + r.message);
    if (!r.ok) return;
    if (typeof closeModal === 'function') closeModal('shopReturnModal');
    if (typeof refreshAfterMutation === 'function') refreshAfterMutation({ dashboard: true, finance: true });
    try { if (typeof Laporan !== 'undefined') Laporan.render(); if (typeof renderShopRecent === 'function') renderShopRecent(); if (typeof renderProductList === 'function') renderProductList(); } catch (e) { void e; }
  },
};

// Batas peredaran bruto UMKM (perkiraan; bukan nasihat pajak).
const ShopTaxTrack = {
  FREE: 500000000, FINAL: 4800000000, RATE: 0.005,
  _sales(year) {
    return (D.cobek || []).filter((t) => t && Array.isArray(t.items) && String(t.date || '').slice(0, 4) === String(year) && (typeof isCobekOwnershipSelf !== 'function' || isCobekOwnershipSelf(t)));
  },
  // Omzet barang tanpa ongkir, sesudah diskon dan retur.
  omzet(t) {
    const sub = Math.max(0, Number(t.subtotal) || 0);
    return Math.max(0, sub - Math.min(Math.max(0, Number(t.diskon) || 0), sub) - (Number(t.returnRefund) || 0));
  },
  summary(now) {
    const d = now instanceof Date ? now : new Date();
    const year = d.getFullYear();
    const omzet = ShopTaxTrack._sales(year).reduce((s, t) => s + ShopTaxTrack.omzet(t), 0);
    const start = new Date(year, 0, 1), day = Math.max(1, Math.floor((d - start) / 86400000) + 1);
    const days = ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 366 : 365;
    const projection = Math.round(omzet / day * days);
    let status = 'AMAN';
    if (omzet >= ShopTaxTrack.FINAL) status = 'LEWAT_UMKM';
    else if (omzet >= ShopTaxTrack.FREE) status = 'LEWAT_BEBAS';
    else if (omzet >= ShopTaxTrack.FREE * 0.7 || projection >= ShopTaxTrack.FREE) status = 'MENDEKATI';
    return { year, omzet, projection, status, freePct: Math.min(100, Math.round(omzet / ShopTaxTrack.FREE * 100)), finalPct: Math.min(100, Math.round(omzet / ShopTaxTrack.FINAL * 100)), taxDue: Math.round(Math.max(0, omzet - ShopTaxTrack.FREE) * ShopTaxTrack.RATE), sisaBebas: Math.max(0, ShopTaxTrack.FREE - omzet) };
  },
  text(s) {
    return { AMAN: 'Masih di bawah batas bebas pajak Rp500 juta.', MENDEKATI: 'Mendekati batas Rp500 juta (atau proyeksi setahun melewatinya). Siapkan pencatatan pajak.', LEWAT_BEBAS: 'Sudah melewati Rp500 juta: omzet di atas batas itu kena PPh final 0,5%.', LEWAT_UMKM: 'Sudah melewati Rp4,8 miliar: tidak lagi memenuhi batas PPh final UMKM. Konsultasikan ke konsultan pajak.' }[s.status];
  },
};

const ShopChannelReport = {
  // Per kanal pada daftar penjualan: omzet barang, modal, potongan, pajak beban, biaya retur, laba tersimpan.
  aggregate(sales) {
    const out = {};
    (sales || []).forEach((t) => {
      if (!t || !Array.isArray(t.items)) return;
      const ch = t.channel || 'offline';
      const a = out[ch] || (out[ch] = { channel: ch, count: 0, omzet: 0, cogs: 0, fee: 0, tax: 0, returnFee: 0, profit: 0, estimated: 0 });
      const paid = t.settlement && t.settlement.paidAt;
      a.count++;
      a.omzet += ShopTaxTrack.omzet(t);
      a.cogs += (Number(t.totalCogs) || 0) - (Number(t.returnCogsReversed) || 0);
      a.fee += paid ? (Number(t.settlement.actualCut) || 0) + (Number(t.fees && t.fees.packaging) || 0) : (Number(t.fees && t.fees.total) || 0);
      a.tax += Number(t.tax && t.tax.expense) || 0;
      a.returnFee += Number(t.returnFee) || 0;
      a.profit += Number(t.profit) || 0;
      if (t.channel && t.channel !== 'offline' && !paid) a.estimated++;
    });
    return Object.keys(out).map((k) => { const a = out[k]; a.margin = a.omzet > 0 ? Math.round(a.profit / a.omzet * 100) : 0; return a; }).sort((x, y) => y.profit - x.profit);
  },
};

const ShopP2 = {
  _card(id, before) {
    let card = document.getElementById(id);
    if (!card) { card = document.createElement('div'); card.id = id; card.className = 'card u-mt12'; before.parentNode.insertBefore(card, before); }
    return card;
  },
  mountLaporan() {
    try {
      const anchor = document.getElementById('lapTopProduk');
      const host = anchor && anchor.closest && anchor.closest('.card');
      if (!host || !host.parentNode) return;
      const s = ShopTaxTrack.summary();
      const tone = { AMAN: 'green', MENDEKATI: 'u-cacc4', LEWAT_BEBAS: 'red', LEWAT_UMKM: 'red' }[s.status];
      ShopP2._card('shopTaxTrackCard', host).innerHTML = '<div class="card-title">Omzet UMKM ' + s.year + '</div>'
        + '<div class="u-flex u-jcb u-fs13"><span>Omzet tahun ini</span><span class="u-fw700">' + fmtFull(s.omzet) + '</span></div>'
        + '<div style="background:var(--surface3);border-radius:6px;height:6px;margin:6px 0;overflow:hidden"><div style="background:var(--accent4);height:100%;width:' + s.freePct + '%"></div></div>'
        + '<div class="u-fs12 u-t2">' + s.freePct + '% dari batas bebas pajak Rp500 juta · sisa ' + fmtFull(s.sisaBebas) + ' · proyeksi setahun ' + fmtFull(s.projection) + '</div>'
        + '<div class="u-fs12 u-mt8 ' + tone + '">' + escapeHtml(ShopTaxTrack.text(s)) + '</div>'
        + (s.taxDue > 0 ? '<div class="u-fs12 u-mt2">Perkiraan PPh final 0,5% atas omzet di atas Rp500 juta: ' + fmtFull(s.taxDue) + '</div>' : '')
        + '<div class="u-fs11 u-t2 u-mt8">Hitungan perkiraan dari penjualan Shop (tanpa ongkir, sesudah diskon dan retur). Batas Rp4,8 miliar: ' + s.finalPct + '%. Pastikan ke konsultan pajak.</div>';
      const range = typeof Laporan !== 'undefined' ? Laporan.getRange() : { from: new Date(0), to: new Date() };
      const rows = ShopChannelReport.aggregate((D.cobek || []).filter((t) => { const d = new Date(t.date); return d >= range.from && d <= range.to && (typeof isCobekOwnershipSelf !== 'function' || isCobekOwnershipSelf(t)); }));
      const card = ShopP2._card('shopChannelReportCard', host);
      if (!rows.length) { card.innerHTML = '<div class="card-title">Laba per kanal</div><div class="u-fs12 u-t2">Belum ada penjualan di periode ini.</div>'; return; }
      card.innerHTML = '<div class="card-title">Laba per kanal</div>' + rows.map((a) => '<div class="u-mb8"><div class="u-flex u-jcb u-fs13"><span>' + escapeHtml((typeof ShopChannel !== 'undefined' && ShopChannel.CHANNELS[a.channel]) || a.channel) + ' (' + a.count + 'x)</span><span class="u-fw700">' + fmtFull(a.profit) + ' · ' + a.margin + '%</span></div>'
        + '<div class="u-fs12 u-t2">Omzet ' + fmtFull(a.omzet) + ' · modal ' + fmtFull(a.cogs) + ' · potongan ' + fmtFull(a.fee) + (a.tax ? ' · pajak ' + fmtFull(a.tax) : '') + (a.returnFee ? ' · biaya retur ' + fmtFull(a.returnFee) : '') + (a.estimated ? ' · ' + a.estimated + ' belum cair (perkiraan)' : '') + '</div></div>').join('');
    } catch (e) { console.error('[ShopP2]', e); }
  },
};
if (typeof window !== 'undefined') { window.ShopReturn = ShopReturn; window.ShopTaxTrack = ShopTaxTrack; window.ShopChannelReport = ShopChannelReport; window.ShopP2 = ShopP2; }
