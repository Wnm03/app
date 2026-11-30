// E2E permanen (opt-in) — S2930: audit UI + fungsi memakai BACKUP ASLI, semua pemeriksaan INVARIAN (tanpa angka tetap).
// Cakupan: A halaman (render, NaN/undefined, overflow), B klik semua tombol aman, C Pembanding Kulak (quote/compare/PO tidak ubah stok/kas),
//          D simpan pemasukan/pengeluaran/BBM (saldo berubah tepat), E hapus transaksi (saldo kembali tepat), F restore backup (jumlah data sama).
// Data pribadi TIDAK ikut repo: backup dibaca dari env dan hanya dimuat ke browser (salinan di memori), tidak ditulis ke mana pun.
//
//   BACKUP=/path/backup-keluarga-W.json node e2e/s2930-audit-ui-fungsi.js     (npm run test:e2e:audit bila skrip didaftarkan)
//   E2E_SKIP_OK=1  -> exit 0 bila BACKUP/browser tidak ada     E2E_SHOTS=/dir -> simpan tangkapan layar
// Exit: 0 lulus | 1 ada pemeriksaan gagal | 2 error harness | 3 dilewati
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const skip = (m) => { console.log('E2E-AUDIT SKIP — ' + m); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); };
const BACKUP = process.env.BACKUP || process.env.E2E_BACKUP;
if (!BACKUP || !fs.existsSync(BACKUP)) skip('set BACKUP=/path/backup.json (file backup asli tidak ikut repo)');
process.env.ROOT = path.resolve(process.env.ROOT || process.env.E2E_ROOT || path.join(__dirname, '..'));
let harness; try { harness = require('./dana-proyek-browser/harness'); } catch (e) { skip('Playwright tidak tersedia: ' + e.message); }
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push(!!ok); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 260) : '')); };
// hanya tombol yang benar-benar merusak/keluar sesi; tombol hapus data diuji terpisah (E)
const DANGER = /(^|\.)(reset|wipe|factory|logout|restore|import|pulihkan|kosongkan|clearAll|deleteAll|hapusSemua|lock|setPin|gantiPin)|^(del|hapus|delete|remove)/i;
const PAGES = ['dashboard-hub', 'keuangan', 'shop', 'carnotes', 'pajak', 'aset', 'ai', 'settings'];
const NOISE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource|Gagal memuat https?:\/\/(cdn|fonts|unpkg)/; // jaringan luar tidak tersedia di sandbox

(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  const E = (from) => [...new Set(errs.slice(from || 0).filter((x) => !NOISE.test(x)))];
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's2930-' + n + '.png') }); };
  const boot = async () => {
    for (let i = 0; i < 3 && !(await ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100)); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    await ev(() => { window.askConfirm = async () => true; window.confirm = () => true; window.alert = () => {}; window.open = () => null; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o && o.apply(this, arguments); }; });
  };
  const set = (id, v) => ev(([i, x]) => { const e = document.getElementById(i); if (!e) return false; e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [id, v]);
  const bal = (id) => ev((a) => recalcAccBalance(a), id);
  try {
    await boot();
    ck('F0 Backup asli termuat (akun + >100 transaksi)', await ev(() => D.accounts.length > 0 && D.transactions.length > 100));

    // === A. halaman
    for (const pg of PAGES) {
      const e0 = errs.length; await ev((n) => showPage(n), pg); await sleep(800);
      const i = await ev((n) => { const el = document.getElementById('page-' + n); const t = el ? el.innerText : ''; const m = t.match(/.{0,25}(undefined|NaN|\[object Object\]|Infinity).{0,25}/);
        return { vis: !!el && getComputedStyle(el).display !== 'none', len: t.length, bad: m ? m[0] : '', ov: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2 }; }, pg);
      ck('A ' + pg + ': tampil, terisi, tanpa NaN/undefined, tanpa overflow, tanpa error JS', i.vis && i.len > 100 && !i.bad && !i.ov && E(e0).length === 0, { ...i, err: E(e0) });
      await shot('page-' + pg);
    }

    // === B. klik tombol aman
    let clicked = 0; const bad = [];
    for (const pg of PAGES) {
      await ev((n) => showPage(n), pg); await sleep(600);
      const n = await ev((nm) => [...document.getElementById('page-' + nm).querySelectorAll('[data-action]')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0).length, pg);
      for (let i = 0; i < n; i++) {
        const h = await p.evaluateHandle(([nm, k]) => [...document.getElementById('page-' + nm).querySelectorAll('[data-action]')].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0)[k], [pg, i]);
        const el = h.asElement(); if (!el) continue;
        const act = await el.getAttribute('data-action'); if (DANGER.test(act || '')) continue;
        const e0 = errs.length;
        try { await el.scrollIntoViewIfNeeded({ timeout: 1000 }).catch(() => {}); await el.click({ timeout: 1500, force: true }); clicked++; await sleep(200); } catch (e) { void e; continue; }
        const er = E(e0); if (er.length) bad.push({ pg, act, err: er[0] });
        await ev(() => { document.querySelectorAll('.modal.show,.modal.open').forEach((m) => { m.classList.remove('show', 'open'); m.style.display = 'none'; }); });
        if (!(await ev((nm) => { const e = document.getElementById('page-' + nm); return e && getComputedStyle(e).display !== 'none'; }, pg))) { await ev((nm) => showPage(nm), pg); await sleep(250); }
      }
    }
    ck('B Klik ' + clicked + ' tombol aman: 0 error JS', clicked > 50 && bad.length === 0, bad.slice(0, 5));
    await boot();

    // === C. Pembanding Kulak
    if (await ev(() => typeof ShopPurchaseCompare !== 'undefined' && (D.products || []).length > 0)) {
      const e0 = errs.length;
      await ev(() => { showPage('shop'); setShopTab('kulak'); }); await sleep(900);
      const r = await ev(async () => {
        const pr = D.products.find((x) => (x.ownership || 'SELF') === 'SELF') || D.products[0]; if (!pr.satuan) pr.satuan = 'pcs';
        let su = (D.produsen || [])[0]; if (!su) { D.produsen = D.produsen || []; su = { id: 's_audit', name: 'Supplier Audit' }; D.produsen.push(su); }
        ShopPurchaseCompare.render();
        const s = (k, v) => { const e = document.getElementById(k); if (e) e.value = v; };
        [['pcProduct', pr.id], ['pcSupplier', su.id], ['pcBaseUnit', pr.satuan], ['pcPurchaseUnit', 'dus'], ['pcFactor', '10'], ['pcUnitPrice', '100000'], ['pcShipping', '5000'], ['pcFeeType', 'PER_ORDER'], ['pcFeeAmount', '0'], ['pcFeePercent', '0'], ['pcDiscount', '0'], ['pcMoq', '1'], ['pcMultiple', '1'], ['pcCompareProduct', pr.id], ['pcNeedQty', '20'], ['pcCompareBaseUnit', pr.satuan]].forEach(([k, v]) => s(k, v));
        const snap = () => JSON.stringify([pr.hargaBeli, pr.stock, D.transactions.length, D.accounts.map((a) => recalcAccBalance(a.id))]);
        const b = snap(); const sv = ShopPurchaseCompare.saveQuote(); ShopPurchaseCompare.compare();
        const q = D.purchaseQuotes[D.purchaseQuotes.length - 1]; const po0 = (D.purchaseOrders || []).length;
        const po = ShopPurchaseCompare.createPOFromQuote(q && q.id);
        return { sv: sv && sv.ok, same: b === snap(), cmp: (document.getElementById('pcCompareResult') || {}).innerText || '', po: po && po.ok, poN: (D.purchaseOrders || []).length - po0 };
      });
      ck('C1 Quote tersimpan; compare menampilkan pemenang', r.sv === true && /Pemenang/.test(r.cmp), { sv: r.sv });
      ck('C2 Quote + PO tidak mengubah harga beli, stok, transaksi, saldo', r.same);
      ck('C3 PO dibuat dari quote (1 PO baru)', r.po === true && r.poN === 1, { po: r.po, n: r.poN });
      ck('C4 Tanpa error JS', E(e0).length === 0, E(e0)); await shot('kulak');
      // C5 penerimaan PO: sebagian, tolak berlebih, penuh, idempoten (invarian dihitung dari total quote)
      const g = await ev(async () => {
        const po = D.purchaseOrders.slice(-1)[0]; const pr = D.products.find((x) => x.id === po.productId); const acc = BusinessFlowPresenter.eligiblePurchaseAccounts()[0];
        const total = po.orderedTotalCost, qty = po.qty, st0 = pr.stock, b0 = recalcAccBalance(acc.id);
        const r1 = BusinessFlowPresenter.receivePurchaseOrder(po.id, 5, acc.id); const part = { ok: r1.ok, status: po.status, dStok: pr.stock - st0, dSaldo: recalcAccBalance(acc.id) - b0 };
        const over = BusinessFlowPresenter.receivePurchaseOrder(po.id, qty * 50, acc.id);
        const r3 = BusinessFlowPresenter.receivePurchaseOrder(po.id, undefined, acc.id); const full = { ok: r3.ok, status: po.status, dStok: pr.stock - st0, dSaldo: recalcAccBalance(acc.id) - b0, hb: pr.hargaBeli };
        const snap = () => JSON.stringify([pr.stock, D.transactions.length, recalcAccBalance(acc.id)]); const s0 = snap(); const r4 = BusinessFlowPresenter.receivePurchaseOrder(po.id, undefined, acc.id);
        return { total, qty, part, over: over.ok, full, again: r4.alreadyReceived === true && s0 === snap() };
      });
      ck('C5a Terima sebagian: PARTIAL, stok +5, saldo turun proporsional', g.part.ok && g.part.status === 'PARTIAL' && g.part.dStok === 5 && g.part.dSaldo === -Math.round(g.total * 5 / g.qty), g.part);
      ck('C5b Terima melebihi sisa ditolak', g.over === false);
      ck('C5c Terima penuh: RECEIVED, stok +qty, saldo turun tepat total quote, harga beli = total/qty', g.full.ok && g.full.status === 'RECEIVED' && g.full.dStok === g.qty && g.full.dSaldo === -g.total && Math.abs(g.full.hb - g.total / g.qty) < 1, g.full);
      ck('C5d Terima ulang PO selesai tidak mengubah stok/transaksi/saldo (idempoten)', g.again === true);
      ck('C5e Tanpa error JS pada penerimaan', E(e0).length === 0, E(e0));
      await boot();
    } else console.log('· C dilewati: tanpa fitur Pembanding Kulak atau tanpa produk');

    // === D. simpan transaksi
    const catOf = (t) => ev((tt) => { const a = D.categories[tt] || []; return a[0] && (a[0].name || a[0]); }, t);
    for (const [type, sign] of [['income', 1], ['expense', -1]]) {
      const cat = await catOf(type); const e0 = errs.length; const b = await bal('acc_cash'); const n0 = await ev(() => D.transactions.length);
      await ev((t) => { window._t = []; openTxModal(t); }, type); await sleep(500);
      await set('txAmt', '25000'); await set('txCat', cat); await set('txAcc', 'acc_cash'); await set('txNote', 'audit e2e');
      await ev(() => { const bt = [...document.querySelectorAll('button[data-action=saveTx]')].filter((x) => x.offsetParent).pop(); if (bt) bt.click(); }); await sleep(900);
      ck('D ' + type + ': tersimpan, +1 transaksi, saldo Kas berubah tepat 25.000', (await ev(() => D.transactions.length)) === n0 + 1 && (await bal('acc_cash')) - b === sign * 25000 && E(e0).length === 0, { d: (await bal('acc_cash')) - b });
      await ev(() => { try { closeModal(); } catch (e) { void e; } });
    }
    ck('D3 Validasi: nominal kosong ditolak (tidak menambah transaksi)', await (async () => { const n0 = await ev(() => D.transactions.length); await ev(() => openTxModal('expense')); await sleep(400); await ev(() => { const b = document.querySelector('button[data-action=saveTx]'); if (b) b.click(); }); await sleep(500); const ok = (await ev(() => D.transactions.length)) === n0; await ev(() => { try { closeModal(); } catch (e) { void e; } }); return ok; })());
    { const e0 = errs.length; const n0 = await ev(() => D.transactions.length); await ev(() => { window._t = []; openBbmModal(); }); await sleep(600);
      await set('bbmLiter', '3'); await set('bbmHarga', '10000'); await set('bbmSpbu', 'SPBU Audit');
      await ev(() => document.querySelector('button[data-action=saveBbm]').click()); await sleep(900);
      ck('D4 BBM 3 L x 10.000: tersimpan, biaya 30.000, masuk Keuangan', (await ev(() => D.transactions.length)) === n0 + 1 && (await ev(() => document.getElementById('bbmCost') && document.getElementById('bbmCost').value)) == 30000 && E(e0).length === 0); }
    await boot();

    // === E. hapus transaksi
    { const e0 = errs.length; const t = await ev(() => { const x = D.transactions.find((y) => y.type === 'expense' && y.accountId === 'acc_cash' && !y.renovProjectLinkId && !y.shop); return x ? { id: x.id, amt: x.amount } : null; });
      if (t && (await ev(() => typeof delTx === 'function'))) { const b = await bal('acc_cash'); const n0 = await ev(() => D.transactions.length);
        await ev(async (id) => { await delTx(id); }, t.id); await sleep(800);
        ck('E Hapus transaksi: -1 transaksi, saldo Kas naik tepat sebesar nominal, tanpa akun yatim', (await ev(() => D.transactions.length)) === n0 - 1 && (await bal('acc_cash')) - b === t.amt && (await ev(() => { const s = new Set(D.accounts.map((a) => a.id)); return D.transactions.filter((x) => x.accountId && !s.has(x.accountId)).length; })) === 0 && E(e0).length === 0, { d: (await bal('acc_cash')) - b, amt: t.amt });
      } else console.log('· E dilewati: tidak ada transaksi pengeluaran Kas yang bisa dihapus'); }

    // === F. restore lewat input file asli
    { const e0 = errs.length; await ev(async () => { D.transactions = []; const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }); await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(800);
      await ev(() => { window.askConfirm = async () => true; window.confirm = () => true; });
      await p.setInputFiles('#restoreFileInput', BACKUP); try { await p.waitForFunction((n) => D.transactions.length === n, BK.transactions.length, { timeout: 12000 }); } catch (e) { void e; } await sleep(800);
      const a = await ev(() => ({ acc: D.accounts.length, tx: D.transactions.length, prod: (D.products || []).length, debts: (D.debts || []).length, veh: (D.vehicles || []).length }));
      const x = { acc: BK.accounts.length, tx: BK.transactions.length, prod: (BK.products || []).length, debts: (BK.debts || []).length, veh: (BK.vehicles || []).length };
      ck('F Restore lewat UI: jumlah akun/transaksi/produk/utang/kendaraan sama dengan backup, tanpa error', JSON.stringify(a) === JSON.stringify(x) && E(e0).length === 0, { a, x }); await shot('restore'); }
  } catch (e) { console.error('E2E-AUDIT HARNESS ERROR', e); await H.close(); process.exit(2); }
  await H.close();
  const fail = res.filter((x) => !x).length;
  console.log(fail ? `\nE2E-AUDIT GAGAL — ${fail} dari ${res.length} pemeriksaan` : `\nE2E-AUDIT OK — ${res.length} pemeriksaan lulus`);
  process.exit(fail ? 1 : 0);
})();
