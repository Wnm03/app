// purchase-reassign-engine.js — S2925: alat ralat "pindah produk pada catatan pembelian".
// Latar: satu produk (mis. "Muntu") dipakai untuk beberapa ukuran, sehingga riwayat harga kulak per supplier
// tercampur dan Pembanding Harga Kulak (S2924) menyesatkan. Alat ini memindahkan baris tx.stockItems dari produk
// sumber ke produk target berdasarkan pemetaan HARGA BELI (generik, bukan hardcode produk apa pun).
//
// Prinsip (kenapa):
//  - TIDAK mengubah stok dan TIDAK menyentuh penjualan/transfer lama. Stok fisik hasil hitung manual sudah benar;
//    memindahkan stok lewat mutateStockDelta justru ditolak precheck (stok akhir < 0) dan membuat ledger palsu.
//  - plan() murni (hanya baca) -> dipakai dry-run dan apply, sehingga yang dilihat pengguna = yang diterapkan.
//  - apply() atomik: snapshot -> ubah lewat gerbang (FinanceTxSOT.patchMetaById, ProductRepository.*) -> verifikasi
//    invarian (stok sama, tidak ada pembelian terpetakan tersisa) -> audit 1 entri -> save(); gagal = rollback penuh.
//  - Idempoten: setelah diterapkan, tidak ada baris sumber yang cocok aturan, jadi panggilan ulang = no-op.
const PurchaseReassignEngine = {
  VERSION: 1,
  AUDIT_ACTION: 'PURCHASE_PRODUCT_REASSIGN',
  _s(v) { return v === undefined || v === null ? '' : String(v); },
  _clone(o) { return JSON.parse(JSON.stringify(o)); },
  _arr(v) { return Array.isArray(v) ? v : []; },
  _nameKey(v) { return String(v || '').trim().normalize('NFKC').toLocaleLowerCase('id').replace(/\s+/g, ' '); },
  // Hash kecil yang stabil (bukan kripto) untuk kunci idempotensi audit.
  _hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0; return h.toString(36); },

  // spec = { sourceProductId, rules:[{hargaBeli, supplierId?, targetProductId | newName}], keepExistingMaster?, cleanSourcePrices? }
  normalizeSpec(spec) {
    if (!spec || typeof spec !== 'object') return { ok: false, reason: 'Pemetaan belum diisi' };
    const sourceProductId = this._s(spec.sourceProductId).trim();
    if (!sourceProductId) return { ok: false, reason: 'Pilih produk sumber (yang salah catat)' };
    const rules = [];
    for (const [i, r] of this._arr(spec.rules).entries()) {
      const price = Number(r && r.hargaBeli);
      // Pemetaan memakai harga TEPAT: perkiraan/rentang akan menebak ukuran barang dan merusak riwayat harga.
      if (!Number.isFinite(price) || price <= 0) return { ok: false, reason: `Aturan ${i + 1}: harga beli harus angka lebih dari 0` };
      const targetProductId = this._s(r.targetProductId).trim(), newName = String(r.newName || '').trim();
      if (!!targetProductId === !!newName) return { ok: false, reason: `Aturan ${i + 1}: isi produk target ATAU nama produk baru (salah satu)` };
      if (targetProductId && targetProductId === sourceProductId) return { ok: false, reason: `Aturan ${i + 1}: produk target sama dengan produk sumber` };
      rules.push({ hargaBeli: price, supplierId: this._s(r.supplierId).trim(), targetProductId, newName });
    }
    if (!rules.length) return { ok: false, reason: 'Tambahkan minimal satu aturan pemetaan harga' };
    const dup = rules.find((a, i) => rules.some((b, j) => j < i && b.hargaBeli === a.hargaBeli && b.supplierId === a.supplierId));
    if (dup) return { ok: false, reason: `Harga ${dup.hargaBeli} muncul dua kali pada aturan yang sama` };
    return { ok: true, spec: { sourceProductId, rules, keepExistingMaster: !!spec.keepExistingMaster, cleanSourcePrices: spec.cleanSourcePrices !== false } };
  },

  // Aturan dengan supplierId spesifik menang atas aturan umum (tanpa supplier) untuk harga yang sama.
  _findRule(rules, item) {
    const price = Number(item.hargaBeli), sup = this._s(item.produsenId);
    return rules.find(r => r.hargaBeli === price && r.supplierId && r.supplierId === sup) || rules.find(r => r.hargaBeli === price && !r.supplierId) || null;
  },

  _lastBySupplier(observations) {
    const m = new Map();
    this._arr(observations).forEach(o => { if (o && o.supplierId) m.set(String(o.supplierId), o); }); // observations sudah urut tanggal
    return m;
  },

  plan(data, specIn) {
    const norm = this.normalizeSpec(specIn); if (!norm.ok) return norm;
    const spec = norm.spec;
    if (typeof PurchaseCompareEngine === 'undefined') return { ok: false, reason: 'PurchaseCompareEngine belum dimuat' };
    const d = data || {};
    const products = this._arr(d.products), txs = this._arr(d.transactions), pos = this._arr(d.purchaseOrders);
    const source = products.find(p => p && String(p.id) === spec.sourceProductId);
    if (!source) return { ok: false, reason: 'Produk sumber tidak ditemukan' };
    const supplierName = id => { const s = this._arr(d.produsen).find(x => x && String(x.id) === String(id)); return s ? s.name : String(id || '(tanpa supplier)'); };

    // Resolusi target: id produk, atau nama baru -> pakai produk yang SUDAH ada bila namanya sama (cegah duplikat & jaga idempoten).
    const targets = new Map(); const blockers = [];
    const resolveTarget = rule => {
      let key, existing = null, name;
      if (rule.targetProductId) {
        existing = products.find(p => p && String(p.id) === rule.targetProductId);
        if (!existing) { blockers.push(`Produk target ${rule.targetProductId} tidak ditemukan`); return null; }
        key = String(existing.id); name = existing.name;
      } else {
        existing = products.find(p => p && String(p.id) !== spec.sourceProductId && this._nameKey(p.name) === this._nameKey(rule.newName)) || null;
        if (existing) { key = String(existing.id); name = existing.name; } else { key = 'new:' + this._nameKey(rule.newName); name = rule.newName; }
      }
      if (!targets.has(key)) targets.set(key, { key, productId: existing ? String(existing.id) : null, name, willCreate: !existing, pcs: 0, purchases: 0 });
      return targets.get(key);
    };
    spec.rules.forEach(r => resolveTarget(r));
    if (blockers.length) return { ok: false, reason: blockers.join('; ') };

    const moves = [], unmapped = [], headerMoves = [];
    txs.forEach(tx => {
      // Tx penerimaan PO (shopPurchaseId) dilewati: harganya milik po.receipts, bukan stockItems (selaras realPurchases).
      if (!tx || tx.type !== 'expense' || tx.shopPurchaseId || !Array.isArray(tx.stockItems)) return;
      const txMoves = [];
      tx.stockItems.forEach((it, idx) => {
        if (!it || this._s(it.productId) !== spec.sourceProductId) return;
        const rule = this._findRule(spec.rules, it);
        const base = { txId: tx.id, date: this._s(tx.date).slice(0, 10), itemIndex: idx, qty: Number(it.qty) || 0, hargaBeli: Number(it.hargaBeli) || 0, supplierId: this._s(it.produsenId) };
        if (!rule) { unmapped.push(base); return; }
        const t = resolveTarget(rule); t.pcs += base.qty; t.purchases += 1;
        const mv = { ...base, targetKey: t.key, targetName: t.name }; moves.push(mv); txMoves.push(mv);
      });
      // Header lama (stockProductId/stockQty) mencerminkan 1 item; bila menunjuk sumber ikut dipindah agar konsisten
      // dengan konsumen yang masih membacanya (audit shop). Pilih item bermutasi dengan qty sama dengan stockQty.
      if (txMoves.length && this._s(tx.stockProductId) === spec.sourceProductId) {
        const hq = Number(tx.stockQty);
        const pick = txMoves.find(m => m.qty === hq) || txMoves[0];
        headerMoves.push({ txId: tx.id, targetKey: pick.targetKey });
      }
    });

    // Simulasi sesudah dipindah: klon transaksi, ganti productId ke targetKey, lalu pakai realPurchases (sumber kebenaran S2924).
    const sim = this._clone(txs);
    moves.forEach(m => { const tx = sim.find(t => t && t.id === m.txId); if (tx) tx.stockItems[m.itemIndex].productId = m.targetKey; });
    const afterObs = id => PurchaseCompareEngine.realPurchases(sim, pos, { id }).observations;

    const targetList = [...targets.values()].filter(t => t.pcs > 0).map(t => {
      const prod = t.productId ? products.find(p => String(p.id) === t.productId) : null;
      const obs = afterObs(t.key), last = this._lastBySupplier(obs);
      const before = prod && prod.hargaByProdusen && typeof prod.hargaByProdusen === 'object' ? { ...prod.hargaByProdusen } : {};
      const after = { ...before }, priceChanges = [];
      last.forEach((o, sid) => {
        const cur = before[sid], hasCur = cur !== undefined && cur !== null && cur !== '' && Number.isFinite(Number(cur));
        // keepExistingMaster: harga master yang sudah diisi manual tidak ditimpa (berguna bila harga master = hasil negosiasi, bukan pembelian terakhir).
        const target = spec.keepExistingMaster && hasCur ? Number(cur) : Number(o.unitCost);
        after[sid] = target;
        if (!hasCur || Number(cur) !== target) priceChanges.push({ supplierId: sid, supplierName: supplierName(sid), from: hasCur ? Number(cur) : null, to: target, lastDate: o.date, lastQty: o.qty });
      });
      const lastOverall = obs.length ? obs[obs.length - 1] : null;
      // Sebelum/sesudah harga terakhir per supplier (dari pembelian nyata) untuk dry-run; produk baru belum punya "sebelum".
      const lastRows = m => [...m.entries()].map(([supId, o]) => ({ supplierId: supId, supplierName: supplierName(supId), date: o.date, unitCost: o.unitCost, qty: o.qty }));
      const beforeLast = prod ? this._lastBySupplier(PurchaseCompareEngine.realPurchases(txs, pos, prod).observations) : new Map();
      return { ...t, lastBySupplierBefore: lastRows(beforeLast), lastBySupplierAfter: lastRows(last), stockNow: prod ? Number(prod.stock) || 0 : 0, stockAfter: prod ? Number(prod.stock) || 0 : 0, masterBefore: before, masterAfter: after, priceChanges, lastPurchase: lastOverall ? { date: lastOverall.date, unitCost: lastOverall.unitCost, supplierId: lastOverall.supplierId, supplierName: supplierName(lastOverall.supplierId) } : null };
    });

    // Produk sumber: bersihkan harga supplier yang dibangun dari pembelian yang dipindah (hanya bila nilainya SAMA dengan salah satu harga yang dipindah dan tak ada pembelian tersisa).
    const sourceObs = afterObs(String(source.id)), sourceLast = this._lastBySupplier(sourceObs);
    const movedPrices = new Set(moves.map(m => m.hargaBeli)), movedSuppliers = new Set(moves.map(m => m.supplierId).filter(Boolean));
    const sourceMasterBefore = source.hargaByProdusen && typeof source.hargaByProdusen === 'object' ? { ...source.hargaByProdusen } : {};
    const sourceRemovals = [];
    if (spec.cleanSourcePrices) movedSuppliers.forEach(sid => {
      const cur = sourceMasterBefore[sid];
      if (cur !== undefined && !sourceLast.has(sid) && movedPrices.has(Number(cur))) sourceRemovals.push({ supplierId: sid, supplierName: supplierName(sid), value: Number(cur) });
    });

    // Referensi lain yang SENGAJA tidak diubah (dilaporkan agar pengguna tahu).
    const sid = spec.sourceProductId;
    const saleLines = this._arr(d.cobek).reduce((a, n) => { const q = this._arr(n && n.items).filter(i => i && this._s(i.productId) === sid).reduce((s, i) => s + (Number(i.qty) || 0), 0); return q ? { notas: a.notas + 1, qty: a.qty + q } : a; }, { notas: 0, qty: 0 });
    const transferQty = this._arr(d.inventoryTransfers).reduce((s, t) => s + this._arr(t && t.items).filter(i => i && this._s(i.productId) === sid).reduce((x, i) => x + (Number(i.qty) || 0), 0), 0);
    const poRefs = pos.filter(p => p && this._s(p.productId) === sid).length;
    const poTxRefs = txs.filter(t => t && t.shopPurchaseId && this._s(t.stockProductId) === sid).length;
    const references = { sales: saleLines, transferQty, purchaseOrders: poRefs, poReceiptTx: poTxRefs, movementOverride: !!(d.productMovementOverride && d.productMovementOverride[sid]) };

    const warnings = [];
    if (unmapped.length) warnings.push(`${unmapped.length} baris pembelian (${unmapped.reduce((s, m) => s + m.qty, 0)} pcs) tidak cocok aturan harga mana pun dan TETAP di produk sumber`);
    if (moves.some(m => !m.supplierId)) warnings.push('Ada pembelian tanpa supplier: ikut dipindah tetapi tidak membentuk harga supplier');
    if (poRefs || poTxRefs) warnings.push(`Produk sumber masih dipakai ${poRefs} PO dan ${poTxRefs} transaksi penerimaan PO; ini TIDAK dipindah (alat hanya memindah catatan pembelian stok manual)`);
    if (saleLines.notas) warnings.push(`${saleLines.qty} pcs pada ${saleLines.notas} nota penjualan masih tercatat pada produk sumber dan tidak diubah (penjualan lama tidak mencatat ukuran)`);
    if (transferQty) warnings.push('Transfer stok antar-lokasi lama tetap menunjuk produk sumber (tidak diubah)');
    const stockLinked = new Set(moves.map(m => m.txId));
    if (stockLinked.size) warnings.push(`${stockLinked.size} transaksi pembelian dipindah: bila nanti diedit/dihapus, pengecekan stok memakai stok produk TUJUAN (bukan produk sumber) sehingga bisa ditolak; lakukan stok opname dulu bila perlu mengubahnya`);

    const fingerprint = 'purchase-reassign:' + sid + ':' + this._hash(JSON.stringify(moves.map(m => [m.txId, m.itemIndex, m.targetKey])));
    return {
      ok: true, noop: moves.length === 0, spec, fingerprint,
      source: { id: String(source.id), name: source.name, stock: Number(source.stock) || 0, masterBefore: sourceMasterBefore,
        lastBySupplierBefore: [...this._lastBySupplier(PurchaseCompareEngine.realPurchases(txs, pos, source).observations).entries()].map(([supId, o]) => ({ supplierId: supId, supplierName: supplierName(supId), date: o.date, unitCost: o.unitCost, qty: o.qty })),
        lastBySupplierAfter: [...sourceLast.entries()].map(([supId, o]) => ({ supplierId: supId, supplierName: supplierName(supId), date: o.date, unitCost: o.unitCost, qty: o.qty })), removals: sourceRemovals, remainingPurchases: unmapped.length, remainingPcs: unmapped.reduce((s, m) => s + m.qty, 0), remainingObservations: sourceObs.length },
      moves, headerMoves, unmapped, targets: targetList,
      totals: { rows: moves.length, pcs: moves.reduce((s, m) => s + m.qty, 0), transactions: stockLinked.size, stockDelta: 0 },
      references, warnings
    };
  },

  // Penerapan atomik. `env` hanya untuk uji (default memakai global D/save/gerbang).
  apply(specIn) {
    if (typeof D === 'undefined' || !D) return { ok: false, reason: 'Data belum siap' };
    const need = [['ProductRepository', typeof ProductRepository !== 'undefined' && ProductRepository, ['createProduct', 'saveProduct', 'mutateSetHargaProdusen', 'mutateDeleteHargaProdusen']], ['ShopCanonicalWriter', typeof ShopCanonicalWriter !== 'undefined' && ShopCanonicalWriter, ['create', 'replaceSnapshot']], ['FinanceTxSOT', typeof FinanceTxSOT !== 'undefined' && FinanceTxSOT, ['patchMetaById']]];
    for (const [name, obj, fns] of need) { if (!obj || fns.some(f => typeof obj[f] !== 'function')) return { ok: false, reason: `Gerbang ${name} belum tersedia; ralat dibatalkan sebelum data berubah` }; }
    const plan = this.plan(D, specIn);
    if (!plan.ok) return plan;
    if (plan.noop) return { ok: true, noop: true, plan, message: 'Tidak ada catatan pembelian yang perlu dipindah (sudah terterapkan atau aturan tidak cocok)' };
    const auditKey = plan.fingerprint;
    if (this._arr(D.shopAuditTrail).some(a => a && a.idempotencyKey === auditKey)) return { ok: true, noop: true, plan, message: 'Ralat ini sudah pernah diterapkan' };

    const hadAudit = Object.prototype.hasOwnProperty.call(D, 'shopAuditTrail');
    const snap = { products: this._clone(D.products || []), transactions: this._clone(D.transactions || []), audit: hadAudit ? this._clone(D.shopAuditTrail) : null };
    const stockBefore = new Map(this._arr(D.products).map(p => [String(p.id), Number(p.stock) || 0]));
    try {
      // 1) Produk baru (tanpa stok awal). Template = produk target pertama yang sudah ada, kalau tidak ada = produk sumber.
      const idByKey = new Map(); plan.targets.filter(t => !t.willCreate).forEach(t => idByKey.set(t.key, t.productId));
      const tmplT = plan.targets.find(t => !t.willCreate);
      const tmpl = D.products.find(p => String(p.id) === (tmplT ? tmplT.productId : plan.source.id));
      for (const t of plan.targets.filter(x => x.willCreate)) {
        const fields = {
          name: t.name, stock: 0, hargaBeli: t.lastPurchase ? t.lastPurchase.unitCost : 0, hargaJual: 0, hargaReseller: null,
          kategoriId: tmpl.kategoriId || '', ownership: tmpl.ownership || 'SELF',
          // Produsen mengikuti pembelian terakhir produk ini (supplier yang benar-benar menjual ukuran itu).
          produsenId: (t.lastPurchase && t.lastPurchase.supplierId) || tmpl.produsenId || '',
          hargaByProdusen: {}, catatan: 'Dibuat oleh ralat pembelian S2925; harga jual belum diisi'
        };
        // Lewat penulis kanonik Shop (createProduct + saveProduct di dalamnya), bukan assignment mentah ke D.products.
        const cr = ShopCanonicalWriter.create(fields); if (!cr.ok) throw new Error('Gagal membuat produk "' + t.name + '": ' + cr.reason);
        idByKey.set(t.key, cr.product.id);
      }
      // 2) Pindah baris pembelian lewat gateway metadata transaksi (tidak menyentuh amount/tanggal/akun/kategori).
      const byTx = new Map(); plan.moves.forEach(m => { if (!byTx.has(m.txId)) byTx.set(m.txId, []); byTx.get(m.txId).push(m); });
      byTx.forEach((list, txId) => {
        const tx = D.transactions.find(t => t && t.id === txId); if (!tx) throw new Error('Transaksi ' + txId + ' hilang saat penerapan');
        const items = this._clone(tx.stockItems);
        list.forEach(m => {
          const it = items[m.itemIndex];
          if (!it || this._s(it.productId) !== plan.source.id) throw new Error('Baris pembelian berubah saat penerapan; muat ulang lalu ulangi');
          it.productId = idByKey.get(m.targetKey);
          const np = D.products.find(p => String(p.id) === String(it.productId)); if (np) it.name = np.name; // nama pada rincian ikut produk baru agar riwayat terbaca benar
        });
        const patch = { stockItems: items };
        const hm = plan.headerMoves.find(h => h.txId === txId);
        if (hm) patch.stockProductId = idByKey.get(hm.targetKey);
        FinanceTxSOT.patchMetaById(txId, patch);
      });
      // 3) Harga master per supplier lewat gerbang harga (bukan assignment mentah).
      for (const t of plan.targets) {
        const prod = D.products.find(p => String(p.id) === String(idByKey.get(t.key)));
        t.priceChanges.forEach(pc => { const r = ProductRepository.mutateSetHargaProdusen(prod, pc.supplierId, pc.to); if (!r.ok) throw new Error('Harga ' + prod.name + ' gagal: ' + r.reason); });
        // Produk baru: master dari pembelian pertama kali terbentuk (priceChanges sudah mencakup semua supplier).
      }
      const srcProd = D.products.find(p => String(p.id) === plan.source.id);
      plan.source.removals.forEach(rm => { const r = ProductRepository.mutateDeleteHargaProdusen(srcProd, rm.supplierId); if (!r.ok) throw new Error('Bersihkan harga sumber gagal: ' + r.reason); });
      // 4) Invarian: stok tidak berubah sama sekali & tidak ada pembelian terpetakan tersisa.
      for (const [id, st] of stockBefore) { const p = D.products.find(x => String(x.id) === id); if (!p || (Number(p.stock) || 0) !== st) throw new Error('Invarian stok dilanggar pada produk ' + id + '; dibatalkan'); }
      const again = this.plan(D, plan.spec);
      if (!again.ok || again.moves.length) throw new Error('Verifikasi pasca-penerapan gagal: masih ada pembelian terpetakan di produk sumber');
      // 5) Satu entri audit bertipe koreksi tanpa delta stok.
      if (!Array.isArray(D.shopAuditTrail)) D.shopAuditTrail = [];
      const summary = p => ({ rows: p.totals.rows, pcs: p.totals.pcs, transactions: p.totals.transactions });
      D.shopAuditTrail.push({
        id: 'audit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8), at: new Date().toISOString(), action: this.AUDIT_ACTION, refType: 'purchase-correction', refId: plan.source.id,
        before: { source: plan.source.name, stock: plan.source.stock, master: plan.source.masterBefore }, after: { ...summary(plan), stockDelta: 0, targets: plan.targets.map(t => ({ productId: idByKey.get(t.key), name: t.name, pcs: t.pcs, created: t.willCreate, master: t.masterAfter })), sourceRemovals: plan.source.removals },
        reason: 'Ralat produk pada catatan pembelian (tanpa perubahan stok/penjualan)', actor: 'local-user', idempotencyKey: auditKey
      });
      const saved = typeof save === 'function' ? save() : undefined;
      if (saved === false) throw new Error('Penyimpanan gagal');
      try { if (typeof renderProductList === 'function') renderProductList(); } catch { /* tampilan best-effort; data sudah tersimpan */ }
      return { ok: true, plan, created: plan.targets.filter(t => t.willCreate).map(t => ({ name: t.name, id: idByKey.get(t.key) })) };
    } catch (err) {
      ShopCanonicalWriter.replaceSnapshot(snap.products);
      D.transactions = snap.transactions; // rollback snapshot: memulihkan array asli persis (bukan penulisan baru)
      if (snap.audit === null) delete D.shopAuditTrail; else D.shopAuditTrail = snap.audit;
      try { if (typeof save === 'function') save(); } catch { /* best-effort persist rollback; snapshot memori sudah dipulihkan */ }
      return { ok: false, reason: (err && err.message ? err.message : 'Ralat gagal') + ' — seluruh perubahan dibatalkan' };
    }
  }
};
if (typeof window !== 'undefined') window.PurchaseReassignEngine = PurchaseReassignEngine;
