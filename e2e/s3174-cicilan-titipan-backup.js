// E2E opt-in (backup asli): cicilan pinjaman Dana Titipan = transfer balik ke rekening titipan asal (s3175), pada backup yang kategori 'Utang'-nya tanpa subkategori.
//   BACKUP=/path/backup.json node e2e/s3174-cicilan-titipan-backup.js      (E2E_SHOTS=/dir untuk tangkapan layar)
// Exit: 0 lulus | 1 gagal | 2 error harness | 3 dilewati. Backup dibaca dari path env, tidak ditulis ke repo.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const BACKUP = process.env.BACKUP || process.env.E2E_BACKUP;
if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP — set BACKUP=/path/backup.json'); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
let harness; try { harness = require('./dana-proyek-browser/harness'); } catch (e) { console.log('SKIP — Playwright: ' + e.message); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const SHOTS = process.env.E2E_SHOTS || '';
const res = []; const ck = (n, ok, d) => { res.push(!!ok); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 260) : '')); };
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true); const { p } = H; const ev = (f, a) => p.evaluate(f, a); const sleep = (ms) => p.waitForTimeout(ms);
  try {
    const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
    for (let i = 0; i < 3 && !(await loaded()); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    ck('Backup asli termuat', await loaded());
    await ev(() => { window.askConfirm = async () => true; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o.apply(this, arguments); }; });
    const pre = await ev(() => { const c = (D.categories.expense || []).find((x) => x.name === 'Utang'); return { hasUtang: !!c, subs: c ? (c.subs || []).map((s) => s.name) : null, tx: D.transactions.length }; });
    ck("Prasyarat: expense 'Utang' ada TANPA subkategori 'Cicilan Dana Titipan'", pre.hasUtang && !pre.subs.includes('Cicilan Dana Titipan'), pre);

    // Pinjaman SELF dari rekening khusus pemilik (jalur API kanonis seperti UI BORROW)
    const setup = await ev(() => {
      const API = DanaTitipanOwnerMovementAPI; const accs = D.accounts;
      const selfAccs = accs.filter((a) => API._selfAccount(a)).map((a) => ({ id: a.id, name: a.name, bal: recalcAccBalance(a.id) }));
      const owners = DanaTitipanPortfolioAPI.listExistingOwners();
      let pick = null;
      for (const o of owners) { if (String(o.ownerId).toLowerCase() === 'self') continue; const src = accs.find((a) => API._exclusiveTitipanAccount(a, o.ownerId) && recalcAccBalance(a.id) >= 500000); if (src) { pick = { owner: o.ownerId, src: src.id }; break; } }
      return { selfAccs, pick };
    });
    ck('Ada rekening SELF dan rekening khusus pemilik bersaldo >= 500.000', setup.selfAccs.length > 0 && !!setup.pick, setup);
    const rich = [...setup.selfAccs].sort((a, b) => b.bal - a.bal)[0];
    const b = await ev((s) => { const r = DanaTitipanOwnerMovementAPI.recordBorrowingTransfer({ ownerId: s.pick.owner, sourceAccountId: s.pick.src, destAccountId: s.dest, amount: 500000, date: todayStr(), note: 'uji s3174' }); return { ok: r.ok, code: r.code, id: r.record && r.record.id, debt: r.debt && r.debt.id }; }, { pick: setup.pick, dest: rich.id });
    ck('BORROW 500.000 berhasil', b.ok === true, b);

    // Buka modal UI, mode REPAY: default rekening = saldo terbesar
    const ui = await ev(() => {
      DanaTitipanOwnerMovementUI.open();
      const el = document.getElementById('titipanOwnerMovementModal'); el.querySelector('#titipanOwnerMovementMode').value = 'REPAY'; DanaTitipanOwnerMovementUI._syncMode();
      const pay = el.querySelector('#titipanOwnerMovementPayAcc'); const bal = [...pay.options].map((o) => ({ id: o.value, bal: recalcAccBalance(o.value) }));
      return { selected: pay.value, max: [...bal].sort((a, c) => c.bal - a.bal)[0].id, n: bal.length };
    });
    ck('B: default rekening cicilan = saldo terbesar', ui.selected === ui.max, ui);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3174-modal-repay.png') });

    // C: pesan galat berbahasa Indonesia (nominal melebihi sisa utang)
    const errT = await ev(() => { const el = document.getElementById('titipanOwnerMovementModal'); el.querySelector('#titipanOwnerMovementAmount').value = '99999999'; window._t = []; DanaTitipanOwnerMovementUI.save(); return window._t.slice(); });
    ck('C: toast galat berupa kalimat Indonesia (bukan kode mentah)', errT.length && !/[A-Z]{3,}_[A-Z_]+/.test(errT.join(' ')), errT);

    // A (transfer balik): cicilan 200.000 lewat UI -> transfer berpasangan ke rekening titipan ASAL
    const st0 = await ev((a) => { const f = (src, self) => ({ tx: D.transactions.length, exp: D.transactions.filter((t) => t.type === 'expense').length, src: recalcAccBalance(src), self: recalcAccBalance(self), total: D.accounts.reduce((n, x) => n + recalcAccBalance(x.id), 0) }); return f(a.src, a.self); }, { src: setup.pick.src, self: ui.selected });
    const stFn = `(a) => ({ tx: D.transactions.length, exp: D.transactions.filter((t) => t.type === 'expense').length, src: recalcAccBalance(a.src), self: recalcAccBalance(a.self), total: D.accounts.reduce((n, x) => n + recalcAccBalance(x.id), 0) })`;
    const rep = await ev(() => { const el = document.getElementById('titipanOwnerMovementModal'); el.querySelector('#titipanOwnerMovementAmount').value = '200000'; window._t = []; const r = DanaTitipanOwnerMovementUI.save(); return { r, t: window._t.slice() }; });
    await sleep(300);
    const st1 = await ev(eval(stFn), { src: setup.pick.src, self: ui.selected });
    const after = await ev((a) => { const rec = D.titipanBorrowings.find((x) => x.id === a.id); const d = D.debts.find((x) => x.id === rec.debtId); const r = rec.repayments[rec.repayments.length - 1]; const rows = D.transactions.filter((x) => x.titipanBorrowingRepaymentId === r.id).map((x) => ({ type: x.type, acc: x.accountId, amt: x.amount, cat: x.category, pair: x.transferPairId })); return { debt: d.nilai, reps: rec.repayments.length, rows, dest: r.destAccountId, utangSubs: D.categories.expense.find((c) => c.name === 'Utang').subs.map((s) => s.name) }; }, { id: b.id });
    ck('A: cicilan 200.000 via UI berhasil, utang 500.000 → 300.000', rep.r !== false && after.debt === 300000 && after.reps === 1, { rep, after });
    ck('A: 2 transaksi transfer berpasangan, SELF → rekening titipan ASAL (by ID)', after.rows.length === 2 && after.rows.some((r) => r.type === 'transfer_out' && r.acc === ui.selected) && after.rows.some((r) => r.type === 'transfer_in' && r.acc === setup.pick.src) && after.rows[0].pair === after.rows[1].pair && after.rows.every((r) => r.cat === 'Transfer' && r.amt === 200000), after.rows);
    ck('A: tidak ada pengeluaran semu; saldo SELF −200.000, rekening asal +200.000, total kas tetap', st1.tx === st0.tx + 2 && st1.exp === st0.exp && st1.self === st0.self - 200000 && st1.src === st0.src + 200000 && st1.total === st0.total, { st0, st1 });
    ck("A: kategori 'Utang' tidak diberi subkategori baru (taksonomi tak disentuh)", !after.utangSubs.includes('Cicilan Dana Titipan'), after.utangSubs);

    // B: transaksi cicilan tidak bisa diedit (kedua sisi) -> utang tidak menyimpang
    const ed = await ev((id) => { const rec = D.titipanBorrowings.find((x) => x.id === id); const r = rec.repayments[0]; window._t = []; let modalOpen = false; r.txIds.forEach((tid) => { editTx(tid); modalOpen = modalOpen || getComputedStyle(document.getElementById('txModal')).display !== 'none' && document.getElementById('txModal').classList.contains('open'); }); return { toasts: window._t.slice(), debt: D.debts.find((d) => d.id === rec.debtId).nilai, modalOpen }; }, b.id);
    ck('B: edit transaksi cicilan (2 sisi) ditolak dengan pesan, utang tetap 300.000', ed.toasts.length === 2 && ed.debt === 300000 && !ed.modalOpen, ed);

    // D: backup -> restore (JSON round trip lewat jalur app)
    const bk = await ev(async (id) => { const payload = JSON.parse(JSON.stringify(await buildBackupPayload())); const rec = (payload.titipanBorrowings || []).find((x) => x.id === id); return { has: !!rec, reps: rec && rec.repayments.length, dest: rec && rec.repayments[0] && rec.repayments[0].destAccountId, tx: (payload.transactions || []).filter((t) => t.titipanBorrowingRepaymentId).length, utang: !!(payload.categories && payload.categories.expense.find((c) => c.name === 'Utang')) }; }, b.id);
    ck('D: payload backup memuat titipanBorrowings + cicilan transfer (2 baris) + kategori', bk.has && bk.reps === 1 && bk.dest === setup.pick.src && bk.tx === 2 && bk.utang, bk);
    await ev(async () => { const payload = JSON.parse(JSON.stringify(await buildBackupPayload())); window.askConfirm = async () => true; try { await applyRestoredData(payload); } catch (e) { window._restoreErr = String(e); } });
    await sleep(1200);
    const rs = await ev((id) => { const rec = (D.titipanBorrowings || []).find((x) => x.id === id); const d = rec && D.debts.find((x) => x.id === rec.debtId); return { debt: d && d.nilai, reps: rec && rec.repayments.length, tx: D.transactions.filter((t) => t.titipanBorrowingRepaymentId).length, err: window._restoreErr || null }; }, b.id);
    ck('D: setelah restore, pinjaman, utang, cicilan, dan 2 baris transfer utuh', rs.debt === 300000 && rs.reps === 1 && rs.tx === 2 && !rs.err, rs);

    // Persistensi
    await ev(async () => { await saveFlush(); }); await sleep(1500); await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1000);
    await ev(() => { window.askConfirm = async () => true; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o.apply(this, arguments); }; });
    const per = await ev((id) => { const rec = D.titipanBorrowings.find((x) => x.id === id); const d = rec && D.debts.find((x) => x.id === rec.debtId); return { debt: d && d.nilai, reps: rec && rec.repayments.length, tx: D.transactions.filter((t) => t.titipanBorrowingRepaymentId).length }; }, b.id);
    ck('Persistensi setelah saveFlush + reload', per.debt === 300000 && per.reps === 1 && per.tx === 2, per);

    // C: pelunasan penuh lewat UI (300.000) -> utang 0, seluruh pokok kembali ke rekening asal
    const full = await ev((a) => { DanaTitipanOwnerMovementUI.open(); const el = document.getElementById('titipanOwnerMovementModal'); el.querySelector('#titipanOwnerMovementMode').value = 'REPAY'; DanaTitipanOwnerMovementUI._syncMode(); el.querySelector('#titipanOwnerMovementBorrow').value = a.id; el.querySelector('#titipanOwnerMovementPayAcc').value = a.self; el.querySelector('#titipanOwnerMovementAmount').value = '300000'; window._t = []; const r = DanaTitipanOwnerMovementUI.save(); const rec = D.titipanBorrowings.find((x) => x.id === a.id); const d = D.debts.find((x) => x.id === rec.debtId); return { r, debt: d.nilai, lunas: d.lunas, reps: rec.repayments.length, back: D.transactions.filter((t) => t.titipanBorrowingId === a.id && t.type === 'transfer_in' && t.accountId === a.src && t.titipanBorrowingRepaymentId).reduce((n, t) => n + t.amount, 0), t: window._t.slice(), listed: [...document.querySelectorAll('#titipanOwnerMovementBorrow option')].some((o) => o.value === a.id) }; }, { id: b.id, self: ui.selected, src: setup.pick.src });
    await sleep(300);
    const st2 = await ev(eval(stFn), { src: setup.pick.src, self: ui.selected });
    ck('C: pelunasan penuh via UI: utang 0 & lunas, 500.000 kembali ke rekening asal', full.r !== false && full.debt === 0 && full.lunas === true && full.reps === 2 && full.back === 500000, full);
    ck('C: saldo rekening asal = awal +500.000, SELF = awal −500.000, total kas tetap, tanpa pengeluaran', st2.src === st0.src + 500000 && st2.self === st0.self - 500000 && st2.total === st0.total && st2.exp === st0.exp, { st0, st2 });

    // Hapus transaksi cicilan (sisi mana pun) membatalkan cicilan kedua sisi: utang kembali 300.000
    const del = await ev(async (id) => { const rec = D.titipanBorrowings.find((x) => x.id === id); const r = rec.repayments[rec.repayments.length - 1]; await delTx(r.txIds[1]); const d = D.debts.find((x) => x.id === rec.debtId); return { debt: d.nilai, lunas: d.lunas, reps: rec.repayments.length, left: D.transactions.filter((t) => t.titipanBorrowingRepaymentId === r.id).length }; }, b.id);
    ck('Hapus cicilan terakhir: kedua sisi hilang, utang kembali 300.000', del.debt === 300000 && del.lunas === false && del.reps === 1 && del.left === 0, del);
    const stDel = await ev(eval(stFn), { src: setup.pick.src, self: ui.selected });
    ck('Hapus cicilan: saldo kembali (SELF −200.000, asal +200.000 dari cicilan pertama)', stDel.src === st0.src + 200000 && stDel.self === st0.self - 200000 && stDel.total === st0.total, { st0, stDel });

    // Rekening asal tidak tersedia: ditolak, tidak dialihkan
    const miss = await ev((a) => { const accs = D.accounts; const idx = accs.findIndex((x) => String(x.id) === String(a.src)); const removed = accs.splice(idx, 1)[0]; DanaTitipanOwnerMovementUI.open(); const el = document.getElementById('titipanOwnerMovementModal'); el.querySelector('#titipanOwnerMovementMode').value = 'REPAY'; DanaTitipanOwnerMovementUI._syncMode(); el.querySelector('#titipanOwnerMovementBorrow').value = a.id; el.querySelector('#titipanOwnerMovementPayAcc').value = a.self; el.querySelector('#titipanOwnerMovementAmount').value = '1000'; const label = el.querySelector('#titipanOwnerMovementBorrow').selectedOptions[0].textContent; const before = D.transactions.length; window._t = []; const r = DanaTitipanOwnerMovementUI.save(); const out = { r, label, toast: window._t.slice(), delta: D.transactions.length - before }; accs.splice(idx, 0, removed); closeModal('titipanOwnerMovementModal'); return out; }, { id: b.id, self: ui.selected, src: setup.pick.src });
    ck('Rekening asal hilang: label ⚠, toast jelas, tidak ada transaksi, uang tidak dialihkan', miss.r === false && /⚠/.test(miss.label) && miss.toast.some((t) => /tidak tersedia/.test(t)) && miss.delta === 0, miss);

    // D: pencarian transaksi sumber realokasi
    const d = await ev(() => {
      DanaTitipanOwnerMovementUI.open();
      const el = document.getElementById('titipanOwnerMovementModal'); const sel = el.querySelector('#titipanOwnerMovementSourceTx'); const q = el.querySelector('#titipanOwnerMovementSourceTxSearch');
      const total = DanaTitipanOwnerMovementUI._eligibleExpenses.length; const n0 = sel.options.length;
      const dates = DanaTitipanOwnerMovementUI._eligibleExpenses.slice(0, 50).map((t) => t.date); const sorted = dates.every((x, i) => i === 0 || dates[i - 1] >= x);
      const target = DanaTitipanOwnerMovementUI._eligibleExpenses[Math.floor(total / 2)]; const key = String(target.note || target.category || target.date).slice(0, 6);
      q.value = key; q.dispatchEvent(new Event('input')); const n1 = sel.options.length;
      q.value = 'zzzz-tidak-ada-zzzz'; q.dispatchEvent(new Event('input')); const n2 = sel.options.length; const disabled = sel.options[0].disabled;
      closeModal('titipanOwnerMovementModal'); return { total, n0, n1, n2, disabled, sorted };
    });
    ck('D: daftar sumber dibatasi <=201 opsi, urut terbaru, pencarian menyaring, kosong = pesan', d.n0 <= 201 && d.sorted && d.n1 >= 1 && d.n1 <= d.n0 && d.n2 === 1 && d.disabled, d);
    const errs = H.errs.filter((e) => !/TitipanReconcile|smoke-test|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(e));
    ck('Tanpa pageerror/console.error baru (selain smoke TitipanReconcile yang sudah diketahui)', errs.length === 0, errs);
  } catch (e) { console.log('ERROR harness: ' + (e && e.stack || e)); await H.close(); process.exit(2); }
  await H.close(); const f = res.filter((x) => !x).length; console.log(f ? `✗ ${f} gagal` : `✓ semua ${res.length} pemeriksaan lulus`); process.exit(f ? 1 : 0);
})();
