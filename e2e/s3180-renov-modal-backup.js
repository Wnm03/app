// E2E opt-in (backup asli) S3180: modal proyek Renovasi (porsi MODAL) — atur target/komitmen, bayar tagihan sebagai investasi SELF,
// agregator pengeluaran pribadi, saldo fisik, hapus atomik, guard editor, backup/restore, layar 390px.
//   BACKUP=/path/backup.json node e2e/s3180-renov-modal-backup.js      (E2E_SHOTS=/dir untuk tangkapan layar)
// Exit: 0 lulus | 1 gagal | 2 error harness | 3 dilewati.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const BACKUP = process.env.BACKUP || process.env.E2E_BACKUP;
if (!BACKUP || !fs.existsSync(BACKUP)) { console.log('SKIP — set BACKUP=/path/backup.json'); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
let harness; try { harness = require('./dana-proyek-browser/harness'); } catch (e) { console.log('SKIP — Playwright: ' + e.message); process.exit(process.env.E2E_SKIP_OK === '1' ? 0 : 3); }
const BK = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
const SHOTS = process.env.E2E_SHOTS || '';
const res = []; const ck = (n, ok, d) => { res.push(!!ok); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); };
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true); const { p, errs } = H; const ev = (f, a) => p.evaluate(f, a); const sleep = (ms) => p.waitForTimeout(ms);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3180-' + n + '.png') }); };
  try {
    const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
    for (let i = 0; i < 3 && !(await loaded()); i++) {
      await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
      await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    }
    ck('Backup asli termuat', await loaded());
    await ev(() => { window.askConfirm = async () => true; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o.apply(this, arguments); }; });

    const payBill = async (id) => { await ev((x) => { window._payDone = false; markBillPaid(x).then(() => { window._payDone = true; }).catch((e) => { window._payDone = 'ERR ' + e.message; }); }, id); for (let i = 0; i < 8; i++) { await sleep(450); const st = await ev(() => { const ok = document.getElementById('promptModalOkBtn'); if (ok && ok.offsetParent !== null) { ok.click(); return 'clicked'; } return window._payDone; }); if (st === true || (typeof st === 'string' && st.startsWith('ERR'))) return st; } return await ev(() => window._payDone); };
    const fx = await ev(() => {
      const pr = D.renovProjects.find((x) => x && x.dana !== 'klien' && (x.items || []).length);
      const klien = D.renovProjects.find((x) => x && x.dana === 'klien');
      const owners = RenovModalFlow.ownerChoices();
      const other = owners.find((o) => o.ownerId !== 'SELF');
      const cash = D.accounts.find((a) => a.id === 'acc_cash') || D.accounts.find((a) => RenovModalFlow && !(renovAccountOwners(a.id) || []).some((o) => String(o.ownerId).toUpperCase() !== 'SELF'));
      return { pid: pr && String(pr.id), klienId: klien && String(klien.id), other, cashId: cash && cash.id, owners: owners.length, hasModal: !!(pr && pr.modal) };
    });
    ck('Fixture: proyek non-klien, pemilik non-SELF, akun SELF murni', !!fx.pid && !!fx.other && !!fx.cashId && !fx.hasModal, fx);
    const PID = fx.pid, OTHER = fx.other.ownerId;
    const snap = () => ev(({ pid, cash }) => {
      const mon = new Date().toISOString().slice(0, 7); let pribadi = 0, fisik = 0;
      D.transactions.filter((t) => t.type === 'expense' && String(t.date).startsWith(mon)).forEach((t) => { fisik += t.amount; if (!isAliranKlienSafe(t)) pribadi += t.amount; });
      const pr = D.renovProjects.find((x) => String(x.id) === String(pid));
      return { cash: recalcAccBalance(cash), pribadi, fisik, tx: D.transactions.length, pays: (pr.items || []).reduce((s, it) => s + (it.payments || []).length, 0), kontrib: pr.modal ? pr.modal.kontribusi.length : null, piutang: (D.piutang || []).length, saldoPribadi: typeof saldoPribadi === 'function' ? saldoPribadi() : null };
    }, { pid: PID, cash: fx.cashId });
    const s0 = await snap();

    // 1) UI: kartu "Atur Modal" tampil di detail proyek 390px
    await ev((id) => { showPage('home'); try { showPage('renovasi'); } catch (e) { void e; } Renov.openDetail(isNaN(id) ? id : Number(id)); }, PID); await sleep(900);
    const card0 = await ev(() => { const c = document.getElementById('renovModalCard'); return c ? { text: c.innerText.slice(0, 120), btn: !!c.querySelector('[data-action="RenovModalUI.openPlan"]'), overflow: document.documentElement.scrollWidth > window.innerWidth } : null; });
    ck('1: kartu Modal tampil dengan tombol Atur Modal, tanpa overflow horizontal', card0 && card0.btn && !card0.overflow, card0);
    await shot('1-kartu-kosong');

    // 2) UI: modal atur target & komitmen (validasi total != target ditolak, lalu simpan)
    await ev(() => document.querySelector('#renovModalCard [data-action="RenovModalUI.openPlan"]').click()); await sleep(400);
    await p.fill('#renovModalTarget', '10000000');
    await p.selectOption('[data-rm-owner="0"]', OTHER); await p.fill('[data-rm-amt="0"]', '9000000'); await sleep(150);
    const tot1 = await ev(() => document.getElementById('renovModalTotals').textContent);
    await ev(() => document.getElementById('renovModalSave').click()); await sleep(300);
    const rej = await ev(() => ({ t: window._t.slice(-1)[0], hasPlan: !!D.renovProjects.find((x) => x.modal) }));
    ck('2a: total komitmen ≠ target ditolak dengan pesan, tidak tersimpan', /selisih/.test(tot1) && /Total komitmen harus sama/.test(rej.t || '') && !rej.hasPlan, { tot1, rej });
    await p.fill('[data-rm-amt="0"]', '10000000'); await sleep(150);
    const box = await ev(() => { const m = document.querySelector('#renovModalPlanModal .modal').getBoundingClientRect(); return { l: Math.round(m.left), r: Math.round(m.right), vw: window.innerWidth }; });
    await shot('2-modal-atur');
    await ev(() => document.getElementById('renovModalSave').click()); await sleep(500);
    const pl = await ev((pid) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); return { m: pr.modal && { t: pr.modal.target, k: pr.modal.komitmen.map((c) => c.ownerId + ':' + c.amount) }, card: document.getElementById('renovModalCard').innerText.replace(/\s+/g, ' ').slice(0, 200) }; }, PID);
    ck('2b: modal 390px muat layar; target & komitmen tersimpan; kartu menampilkan porsi', box.l >= 0 && box.r <= box.vw && pl.m && pl.m.t === 10000000 && pl.m.k.length === 1 && /100%/.test(pl.card), { box, pl });
    await shot('3-kartu-terisi');

    // 3) Tagihan: form menawarkan pilihan investasi; simpan bill; bayar sebagai investasi
    const CLOSET = 1500000;
    const billId = await ev(({ pid, cash }) => { const id = uid(); D.bills.push({ id, name: 'Beli closet', amount: 1500000, kind: 'tagihan', nextDue: todayStr(), accountId: cash, note: '', category: '', renovProjectLinkId: String(pid) }); save(); return id; }, { pid: PID, cash: fx.cashId });
    const form = await ev(async ({ id, other }) => {
      openBillModal(id); await new Promise((r) => setTimeout(r, 400));
      const w = document.getElementById('billRenovModalWrap'); const vis = !!w && !w.classList.contains('u-dnone');
      const mode = document.getElementById('billRenovModalMode'); mode.value = 'invest'; mode.dispatchEvent(new Event('change', { bubbles: true }));
      const off = document.getElementById('billRenovModalOff'); off.value = other;
      saveBill(); await new Promise((r) => setTimeout(r, 400));
      const b = D.bills.find((x) => String(x.id) === String(id));
      return { vis, offOpts: [...off.options].map((o) => o.value), inv: b && b.renovModalInvest, offOwner: b && b.renovModalOffsetOwnerId };
    }, { id: billId, other: OTHER });
    ck('3a: form tagihan menampilkan pilihan investasi & tersimpan di bill', form.vis && form.inv === true && form.offOwner === OTHER, form);
    await ev(() => { try { closeModal('billModal'); } catch (e) { void e; } });

    const before = await snap();
    const payRes = await payBill(billId); await sleep(500);
    const after = await snap();
    const meta = await ev(({ pid }) => { const t = D.transactions.filter((x) => x.renovModalContribution === true); const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const c = pr.modal.kontribusi[0]; const it = pr.items.find((x) => String(x.id) === String(c && c.itemId)); return { nTx: t.length, tx: t[0] && { amt: t[0].amount, acc: t[0].accountId, cid: t[0].renovModalContributionId, ded: t[0].deductionOwnerId || null, tal: !!t[0].titipanTalangan }, c: c && { id: c.id, amt: c.amount, off: c.offsetOwnerId, own: c.ownerId, tx: c.txId }, payLinked: !!(it && (it.payments || []).some((x) => String(x.id) === String(c.paymentId))), res: RenovModalFlow.calc(pr) }; }, { pid: PID });
    ck('3b: kontribusi tercatat 1,5 jt, tertaut tx+payment, tanpa talangan/deduction owner', meta.nTx === 1 && meta.c.amt === CLOSET && meta.c.own === 'SELF' && meta.c.off === OTHER && meta.payLinked && meta.tx.cid === meta.c.id && !meta.tx.tal && !meta.tx.ded && payRes === true, { meta, payRes });
    const rS = meta.res.owners.find((o) => o.ownerId === 'SELF'), rO = meta.res.owners.find((o) => o.ownerId === OTHER);
    ck('3c: porsi modal SELF 15% (1,5 jt) dan pemilik lain 85% (8,5 jt)', rS && rS.capital === CLOSET && Math.round(rS.share * 100) / 100 === 15 && rO.capital === 8500000 && Math.round(rO.share * 100) / 100 === 85, { rS: rS && [rS.capital, rS.share], rO: rO && [rO.capital, rO.share] });
    ck('3d: saldo fisik akun turun 1,5 jt; pengeluaran FISIK +1,5 jt; pengeluaran PRIBADI & saldo pribadi tidak ikut berubah', after.cash === before.cash - CLOSET && after.fisik === before.fisik + CLOSET && after.pribadi === before.pribadi, { before, after });
    ck('3e: tidak ada piutang talangan baru', after.piutang === before.piutang, { b: before.piutang, a: after.piutang });
    await ev((id) => { Renov.openDetail(isNaN(id) ? id : Number(id)); }, PID); await sleep(700);
    const card1 = await ev(() => ({ text: document.getElementById('renovModalCard').innerText.replace(/\s+/g, ' '), ov: document.documentElement.scrollWidth > window.innerWidth }));
    ck('3f: kartu menampilkan 15%/85% dan daftar kontribusi, tanpa overflow', /15%/.test(card1.text) && /85%/.test(card1.text) && /Kontribusi/.test(card1.text) && !card1.ov, card1.text.slice(0, 260));
    await shot('4-kartu-kontribusi');

    // 3g/3h (S3183) — porsi laba disamakan dengan porsi modal: hanya mengisi DRAFT; tersimpan hanya lewat Simpan Bagi Hasil.
    await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); if (!(Number(pr.rab) > 0)) pr.rab = 20000000; Renov.openDetail(isNaN(pid) ? pid : Number(pid)); }, { pid: PID }); await sleep(700);
    const bhBefore = await ev(({ pid }) => JSON.stringify(D.renovProjects.find((x) => String(x.id) === String(pid)).bagiHasil || null), { pid: PID });
    const snapBh0 = await snap();
    const hasBtn = await ev(() => !!document.querySelector('#renovModalCard [data-action="Renov.bhFromModal"]'));
    await ev(() => document.querySelector('#renovModalCard [data-action="Renov.bhFromModal"]').click()); await sleep(600);
    const dr = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); return { draft: (Renov._bh && Renov._bh.owners || []).map((o) => [o.ownerId, o.ownerName, o.porsi, !!o.isSelf]), saved: JSON.stringify(pr.bagiHasil || null), ov: document.documentElement.scrollWidth > window.innerWidth, total: document.getElementById('renovBhTotal') && document.getElementById('renovBhTotal').innerText }; }, { pid: PID });
    const dS = dr.draft.find((o) => o[0] === 'SELF'), dO = dr.draft.find((o) => o[0] === OTHER);
    ck('3g: tombol mengisi DRAFT porsi laba 15% / 85% (total 100%), data tersimpan belum berubah, tanpa overflow', hasBtn && dS && dS[2] === 15 && dS[3] === true && dO && dO[2] === 85 && dr.saved === bhBefore && !dr.ov && /100/.test(dr.total || ''), { hasBtn, draft: dr.draft, same: dr.saved === bhBefore, ov: dr.ov, total: dr.total });
    await shot('4b-porsi-laba-draft');
    await ev(() => Renov.bhSave()); await sleep(500);
    const sv = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const o = (pr.bagiHasil && pr.bagiHasil.owners) || []; return { o: o.map((x) => [x.ownerId, x.porsi, !!x.isSelf]), tot: o.reduce((a, x) => a + x.porsi, 0) }; }, { pid: PID });
    const snapBh1 = await snap();
    ck('3h: setelah Simpan, porsi laba 15/85 tersimpan; tanpa transaksi/piutang baru (proyek non-klien)', sv.o.some((x) => x[0] === 'SELF' && x[1] === 15 && x[2]) && sv.o.some((x) => x[0] === OTHER && x[1] === 85) && Math.abs(sv.tot - 100) < 0.01 && snapBh1.tx === snapBh0.tx && snapBh1.piutang === snapBh0.piutang && snapBh1.pays === snapBh0.pays, { sv, tx: [snapBh0.tx, snapBh1.tx], piutang: [snapBh0.piutang, snapBh1.piutang] });

    // 4) Tolak: melebihi sisa komitmen, akun non-SELF, proyek klien
    const rej2 = await ev(({ pid, cash, other }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const r1 = RenovModalFlow.precheckPayment({ renovModalOffsetOwnerId: other }, pr, 9000000, cash); const tit = D.accounts.find((a) => (renovAccountOwners(a.id) || []).some((o) => String(o.ownerId).toUpperCase() !== 'SELF')); const r2 = tit ? RenovModalFlow.precheckPayment({ renovModalOffsetOwnerId: other }, pr, 1000, tit.id) : { code: 'NO_TITIPAN_ACC' }; const kl = D.renovProjects.find((x) => x.dana === 'klien'); const r3 = RenovModalFlow.setPlan(kl.id, { target: 1000, komitmen: [{ ownerId: 'SELF', amount: 1000 }] }); return { r1: r1.code, r2: r2.code, r3: r3.code }; }, { pid: PID, cash: fx.cashId, other: OTHER });
    ck('4: ditolak: melebihi sisa komitmen, akun memuat porsi pemilik lain, proyek klien', rej2.r1 === 'OVER_COMMITMENT_OFFSET' && (rej2.r2 === 'ACCOUNT_NOT_SELF' || rej2.r2 === 'NO_TITIPAN_ACC') && rej2.r3 === 'NOT_ELIGIBLE', rej2);

    // 5) Guard editor transaksi + edit kontribusi atomik
    const ed = await ev(async () => { const t = D.transactions.find((x) => x.renovModalContribution === true); window._t = []; editTx(t.id); await new Promise((r) => setTimeout(r, 400)); const el = document.getElementById('txAmt'); if (el) el.value = '2000000'; await saveTx(); await new Promise((r) => setTimeout(r, 300)); const t2 = D.transactions.find((x) => x.id === t.id); return { amt: t2.amount, toast: window._t.slice(-1)[0] || '' }; });
    await ev(() => { try { closeModal('txModal'); } catch (e) { void e; } });
    ck('5a: ubah nominal kontribusi lewat editor transaksi ditolak, nominal tetap', ed.amt === CLOSET && /kontribusi modal/i.test(ed.toast), ed);
    const ec = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const c = pr.modal.kontribusi[0]; const a = JSON.stringify(pr.modal); const bad = RenovModalFlow.editContribution(pid, c.id, { offsetOwnerId: 'TIDAK_ADA' }); const same = JSON.stringify(pr.modal) === a; const ok = RenovModalFlow.editContribution(pid, c.id, { note: 'closet duduk', offsetOwnerId: c.offsetOwnerId }); return { bad: bad.code, same, ok: ok.ok, note: pr.modal.kontribusi[0].note }; }, { pid: PID });
    ck('5b: edit kontribusi tidak valid ditolak tanpa mengubah data; edit valid tersimpan', ec.bad && ec.same && ec.ok && ec.note === 'closet duduk', ec);
    // atomik: gagal simpan -> semua kembali
    const atom = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const a = JSON.stringify(pr.modal); const orig = window.save; window.save = () => false; let r; try { r = RenovModalFlow.editContribution(pid, pr.modal.kontribusi[0].id, { note: 'GAGAL' }); } finally { window.save = orig; } const pr2 = D.renovProjects.find((x) => String(x.id) === String(pid)); return { code: r.code, restored: JSON.stringify(pr2.modal) === a }; }, { pid: PID });
    ck('5c: save() gagal → rollback penuh (atomik)', atom.code === 'SAVE_FAILED' && atom.restored, atom);

    // 6) Backup → restore → reload
    const bk = await ev(async ({ pid }) => { const payload = JSON.parse(JSON.stringify(await buildBackupPayload())); const pr = (payload.renovProjects || []).find((x) => String(x.id) === String(pid)); const t = (payload.transactions || []).filter((x) => x.renovModalContribution === true); return { hasModal: !!(pr && pr.modal), n: pr && pr.modal && pr.modal.kontribusi.length, tx: t.length, cid: t[0] && t[0].renovModalContributionId === (pr.modal.kontribusi[0] || {}).id }; }, { pid: PID });
    ck('6a: payload backup memuat p.modal + transaksi kontribusi tertaut', bk.hasModal && bk.n === 1 && bk.tx === 1 && bk.cid, bk);
    await ev(async () => { const payload = JSON.parse(JSON.stringify(await buildBackupPayload())); window.askConfirm = async () => true; try { await applyRestoredData(payload); } catch (e) { window._restoreErr = String(e); } }); await sleep(1500);
    const rs = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); const a = RenovModalFlow.audit(pr); return { m: !!pr.modal, n: pr.modal && pr.modal.kontribusi.length, orphans: a.orphanContributions.length + a.orphanTx.length, err: window._restoreErr || null, calcOk: RenovModalFlow.calc(pr).ok }; }, { pid: PID });
    ck('6b: setelah restore, modal & kontribusi utuh, audit sinkron', rs.m && rs.n === 1 && rs.orphans === 0 && rs.calcOk && !rs.err, rs);
    await ev(async () => { await saveFlush(); }); await sleep(1500); await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    await ev(() => { window.askConfirm = async () => true; window._t = []; const o = window.toast; window.toast = function (m) { window._t.push(String(m)); return o.apply(this, arguments); }; });
    const per = await ev(({ pid }) => { const pr = D.renovProjects.find((x) => String(x.id) === String(pid)); return { n: pr.modal && pr.modal.kontribusi.length, flag: D.transactions.filter((t) => t.renovModalContribution === true).length }; }, { pid: PID });
    ck('6c: persisten setelah saveFlush + reload', per.n === 1 && per.flag === 1, per);

    // 7) Hapus atomik lewat kartu (jalur delTx): saldo, bill, payment, kontribusi kembali
    await ev((id) => { showPage('home'); try { showPage('renovasi'); } catch (e) { void e; } Renov.openDetail(isNaN(id) ? id : Number(id)); }, PID); await sleep(900);
    await ev(() => document.querySelector('#renovModalCard [data-action="RenovModalUI.removeContribution"]').click()); await sleep(1200);
    const del = await snap();
    const billBack = await ev((id) => { const b = D.bills.find((x) => String(x.id) === String(id)); return { exists: !!b, nextDue: b && b.nextDue }; }, billId);
    ck('7: hapus kontribusi → saldo, tx, payment, kontribusi, piutang kembali ke awal; tagihan aktif lagi', del.cash === before.cash && del.tx === before.tx && del.pays === before.pays && del.kontrib === 0 && del.piutang === before.piutang && billBack.exists, { before, del, billBack });

    // 8) Pembanding: bayar BIASA (bukan investasi) tetap pengeluaran pribadi
    const norm = await ev(async ({ pid, cash }) => { const id = uid(); D.bills.push({ id, name: 'Keran biasa', amount: 100000, kind: 'tagihan', nextDue: todayStr(), accountId: cash, note: '', category: '', renovProjectLinkId: String(pid) }); save(); return id; }, { pid: PID, cash: fx.cashId });
    const monPri = () => ev(() => { const mon = new Date().toISOString().slice(0, 7); return D.transactions.filter((t) => t.type === 'expense' && String(t.date).startsWith(mon) && !isAliranKlienSafe(t)).reduce((s, t) => s + t.amount, 0); });
    const pa = await monPri(); await payBill(norm); const pb = await monPri(); const flagged = await ev(() => D.transactions.filter((t) => t.renovModalContribution === true).length);
    ck('8: pembayaran proyek biasa tetap masuk pengeluaran pribadi (tidak ditandai modal)', pb - pa === 100000 && flagged === 0, { delta: pb - pa, flagged });

    const pe = errs.filter((e) => !/TitipanReconcile|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/i.test(String(e)));
    ck('Tanpa pageerror baru', pe.length === 0, pe.slice(0, 3));
  } catch (e) { console.error('ERR', e && e.stack || e); await H.close(); process.exit(2); }
  await H.close();
  const okAll = res.every(Boolean); console.log(okAll ? '✅ semua ' + res.length + ' pemeriksaan lulus' : '❌ ada pemeriksaan gagal'); process.exit(okAll ? 0 : 1);
})();
