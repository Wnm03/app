// S3409 (P1 A+B): pencairan marketplace dan preset tarif per kanal. Aditif, memakai alur Piutang Shop yang sudah ada.
const ShopPreset = {
  KEYS: ['adminPct', 'adminFixed', 'paymentPct', 'shipSubsidy', 'packaging'],
  get(channel) { return (D.profile && D.profile.shopChannelPresets && D.profile.shopChannelPresets[channel]) || null; },
  set(input) {
    const n = ShopChannel.normalize(input);
    if (n.channel === 'offline' || !D.profile) return false;
    const v = {};
    ShopPreset.KEYS.forEach((k) => { if (n.values[k] !== undefined) v[k] = n.values[k]; });
    const all = Object.assign({}, D.profile.shopChannelPresets);
    if (Object.keys(v).length) all[n.channel] = v; else delete all[n.channel];
    D.profile.shopChannelPresets = all;
    return !(typeof save === 'function' && save() === false);
  },
  // Isi kolom tarif saat pengguna mengganti kanal (kanal tanpa preset = dikosongkan).
  applyTo(prefix) {
    const ch = ShopChannel._el(prefix, 'channel');
    if (!ch) return;
    const v = ShopPreset.get(ch.value) || {};
    ShopPreset.KEYS.forEach((k) => { const el = ShopChannel._el(prefix, k); if (el) el.value = v[k] === undefined ? '' : v[k]; });
  },
};

const ShopPayout = {
  // Penjualan non-offline tanpa DP diisi = belum ada uang masuk (semua jadi Piutang).
  dpRaw(prefix, raw) {
    const input = typeof ShopChannel !== 'undefined' ? ShopChannel.read(prefix) : null;
    return (raw === '' && input && ShopChannel.normalize(input).channel !== 'offline') ? '0' : raw;
  },
  _piutang(sale) { return sale && sale.piutangLinkId ? (D.piutang || []).find((p) => p && p.id === sale.piutangLinkId) || null : null; },
  _tx(id) { return id ? (D.transactions || []).find((t) => t && t.id === id) || null : null; },
  pending() {
    return (D.cobek || []).filter((s) => {
      if (!s || !s.channel || s.channel === 'offline' || (s.settlement && s.settlement.paidAt)) return false;
      const p = ShopPayout._piutang(s);
      return !!p && (!p.lunas || !!ShopPayout._tx(p.linkedPayoffTxId));
    });
  },
  // Laba sesudah pencairan memakai potongan NYATA; ongkir dari pembeli dianggap ditahan marketplace untuk kurir.
  applyActual(sale) {
    const s = sale && sale.settlement;
    if (!s || !s.paidAt) return;
    const sub = Number(sale.subtotal) || 0;
    const gross = sub - Math.min(Math.max(0, Number(sale.diskon) || 0), sub);
    sale.grossProfit = gross - (Number(sale.totalCogs) || 0);
    sale.profit = sale.grossProfit - s.actualCut - (Number(sale.fees && sale.fees.packaging) || 0) - (Number(sale.tax && sale.tax.expense) || 0);
  },
  record(saleId, amount) {
    const sale = (D.cobek || []).find((s) => s && s.id === saleId);
    const p = ShopPayout._piutang(sale);
    if (!sale || !p || (sale.settlement && sale.settlement.paidAt)) return { ok: false, message: 'Penjualan tidak menunggu pencairan' };
    const due = Math.round(Number(p.nilai) || 0);
    const cair = Math.round(Number(amount));
    if (!(cair > 0) || cair > due) return { ok: false, message: 'Dana cair harus 1 sampai ' + due };
    const snap = typeof captureShopSaleSnapshot === 'function' ? captureShopSaleSnapshot() : null;
    if (!snap) return { ok: false, message: 'Snapshot tidak tersedia' };
    try {
      if (!p.lunas) { const r = markShopReceivablePaid(p); if (!r.ok) return { ok: false, message: r.message || r.reason }; }
      const income = ShopPayout._tx(p.linkedPayoffTxId);
      if (!income) throw new Error('Pemasukan pelunasan tidak ditemukan');
      let feeTxId = null;
      if (due > cair) {
        feeTxId = uid();
        FinanceTxSOT.create({ id: feeTxId, type: 'expense', amount: due - cair, category: 'Bisnis', subcategory: 'Cobek', accountId: income.accountId, payMethod: 'tunai', note: 'Potongan ' + (ShopChannel.CHANNELS[sale.channel] || 'marketplace'), date: income.date, cobekFeeId: sale.id });
      }
      const before = sale.profit;
      sale.settlement = Object.assign({}, sale.settlement, { amount: cair, paidAt: income.date, feeTxId, actualCut: due - (Number(sale.ongkir) || 0) - cair, profitBefore: before });
      ShopPayout.applyActual(sale);
      if (typeof save === 'function' && save() === false) throw new Error('Gagal menyimpan');
      return { ok: true, fee: due - cair };
    } catch (e) {
      restoreShopSaleSnapshot(snap);
      if (typeof save === 'function') save();
      return { ok: false, message: (e && e.message) || 'Gagal' };
    }
  },
  // Pelunasan dibatalkan -> potongan ikut dibatalkan dan laba kembali ke perkiraan.
  undo(sale) {
    const s = sale && sale.settlement;
    if (!s || !s.paidAt) return false;
    if (s.feeTxId && ShopPayout._tx(s.feeTxId)) FinanceTxSOT.removeById(s.feeTxId);
    sale.profit = s.profitBefore + (Number(sale.returnProfitDelta) || 0);
    sale.settlement = { amount: null, estimate: s.estimate };
    return true;
  },
  // Jaring pengaman bila pemasukan pelunasan dihapus lewat jalur lain (mis. dari daftar transaksi).
  reconcile() {
    let n = 0;
    (D.cobek || []).forEach((sale) => {
      if (!sale || !sale.settlement || !sale.settlement.paidAt) return;
      const p = ShopPayout._piutang(sale);
      if (p && p.lunas && ShopPayout._tx(p.linkedPayoffTxId)) return;
      if (ShopPayout.undo(sale)) n++;
    });
    if (n && typeof save === 'function') save();
    return n;
  },
  mount() {
    try {
      const anchor = document.getElementById('kasirDailyRecapCard');
      if (!anchor || !anchor.after) return;
      ShopPayout.reconcile();
      let card = document.getElementById('shopPayoutCard');
      const rows = ShopPayout.pending();
      if (!rows.length) { if (card) card.remove(); return; }
      if (!card) { card = document.createElement('div'); card.id = 'shopPayoutCard'; card.className = 'card u-mt12'; anchor.after(card); }
      const sig = JSON.stringify(rows.map((s) => [s.id, s.total]));
      if (card.dataset.sig === sig) return; // jangan hapus angka yang sedang diketik
      card.dataset.sig = sig;
      card.innerHTML = '<div class="card-title">Menunggu pencairan (' + rows.length + ')</div>';
      rows.forEach((s) => {
        const due = Math.round(Number(ShopPayout._piutang(s).nilai) || 0);
        const row = document.createElement('div');
        row.className = 'fg';
        row.innerHTML = '<div class="u-fs12 u-mb8">' + escapeHtml((ShopChannel.CHANNELS[s.channel] || s.channel) + ' · ' + s.date + ' · ' + (s.items || []).map((i) => i.name + ' x' + i.qty).join(', ') + ' · tagihan ' + fmtFull(due)) + '</div>'
          + '<div class="u-flex u-gap8"><input type="number" min="0" inputmode="numeric" class="fi u-flex1" placeholder="Dana cair (Rp)" aria-label="Dana cair"><button type="button" class="btn btn-primary btn-sm">Catat pencairan</button></div>';
        const input = row.querySelector('input');
        if (s.settlement && s.settlement.amount) input.value = s.settlement.amount;
        row.querySelector('button').addEventListener('click', async () => {
          const cair = Math.round(Number(input.value));
          if (!(cair > 0) || cair > due) { toast('⚠️ Dana cair harus 1 sampai ' + due); return; }
          if (!(await askConfirm('Catat dana cair ' + fmtFull(cair) + '? Potongan ' + fmtFull(due - cair) + ' dibukukan sebagai pengeluaran.'))) return;
          const r = ShopPayout.record(s.id, cair);
          toast(r.ok ? '✅ Pencairan tercatat' : '⚠️ ' + r.message);
          if (r.ok) { if (typeof refreshAfterMutation === 'function') refreshAfterMutation({ dashboard: true, finance: true }); ShopPayout.mount(); }
        });
        card.appendChild(row);
      });
    } catch (e) { console.error('[ShopPayout]', e); }
  },
};
if (typeof window !== 'undefined') { window.ShopPreset = ShopPreset; window.ShopPayout = ShopPayout; }
