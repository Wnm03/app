// DebtCashSync — S3280. Utang WAJIB & piutang TAGIHAN manual masuk ke akun default Cash dengan catatan:
// (1) akun default (acc_cash, cadangan akun milik sendiri pertama), (2) catatan transaksi berisi nama + catatan + tanggal,
// (3) pelunasan manual -> tanya sekali "catat ke Cash?", dibuka kembali -> transaksi dibatalkan,
// (4) "Catat susulan" per baris utk data lama (konfirmasi dulu + peringatan transaksi mirip, TIDAK pernah otomatis),
// (5) "Bayar/Terima sebagian" (nilai berkurang, tercatat ke Cash, riwayat BAYAR), (6) hapus catatan -> pilih batalkan/biarkan transaksi kas.
// Tidak menyentuh titipan, bagi hasil, talangan Dana Titipan, piutang Shop, "Pinjam Dana Titipan".
const DebtCashSync = (function () {
  'use strict';
  function _esc(s) { return typeof escapeHtml === 'function' ? escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); }
  function _fmt(n) { return typeof fmtFull === 'function' ? fmtFull(n) : 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); }
  function _today() {
    if (typeof todayStr === 'function') return todayStr();
    const n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }
  function _accounts() { return (typeof D !== 'undefined' && D && Array.isArray(D.accounts)) ? D.accounts : []; }
  function _selfOk(a) {
    if (!a || a.includeInBalance === false) return false;
    return typeof isAccOwnershipSelf !== 'function' || isAccOwnershipSelf(a);
  }
  function defaultAccountId() {
    const accs = _accounts();
    // S3290 (T2-04): semua kandidat harus lolos _selfOk (milik sendiri & dihitung di saldo); tanpa kandidat -> '' (tidak ada penawaran kas).
    const cash = accs.find((a) => a && String(a.id) === 'acc_cash' && _selfOk(a));
    if (cash) return cash.id;
    const byName = accs.find((a) => _selfOk(a) && /^(cash|tunai|kas)\b/i.test(String(a.name || '').trim()));
    if (byName) return byName.id;
    const first = accs.find(_selfOk);
    return first ? first.id : '';
  }
  function accountLabel(id) {
    const a = _accounts().find((x) => x && String(x.id) === String(id));
    return a ? ((a.emoji || '') + ' ' + (a.name || '')).trim() : '';
  }
  // Urutkan daftar akun: default Cash paling atas (dipakai dialog pilih akun pelunasan piutang tagihan bersama).
  function cashFirst(accs) {
    const id = defaultAccountId();
    const list = Array.isArray(accs) ? accs : [];
    return list.filter((a) => a && String(a.id) === String(id)).concat(list.filter((a) => !(a && String(a.id) === String(id))));
  }
  // Catatan transaksi: "<prefix><nama> — <catatan> (dd-mm-yyyy)". Maks ~180 karakter.
  function note(prefix, name, catatan, tgl, susulan) {
    let s = String(prefix || '') + String(name || '(tanpa nama)').trim();
    const c = String(catatan || '').replace(/\s+/g, ' ').trim();
    if (c) s += ' — ' + (c.length > 110 ? c.slice(0, 107) + '...' : c);
    if (tgl) s += ' (' + tgl + ')';
    if (susulan) s += ' [dicatat susulan ' + _today() + ']';
    return s;
  }
  function _isShop(kind, r) {
    return kind === 'piutang' && typeof _shopReceivableOwner === 'function' && !!_shopReceivableOwner(r);
  }
  // Dasar: bukan titipan / bagi hasil / talangan / pinjam dana titipan / shop.
  function _baseOk(kind, r) {
    if (!r || r.cashSkip) return false;
    if (r.autoTitipanOwnerId != null && r.autoTitipanOwnerId !== '') return false;
    if (r.autoTitipanBorrowingId != null || r.renovBagiProjectId != null) return false;
    if (r.linkedAssetId || r.linkedInvestmentId || r.linkedAccountId) return false;
    if (_isShop(kind, r)) return false;
    if (kind === 'debt' && r.autoTxId != null) return false;
    return true;
  }
  // Transaksi tertaut yang sudah dihapus manual dari Transaksi dianggap TIDAK ADA (tombol susulan muncul lagi).
  function _txAlive(id) {
    if (id == null || id === '') return false;
    if (typeof D === 'undefined' || !D || !Array.isArray(D.transactions)) return true;
    return D.transactions.some((t) => t && String(t.id) === String(id));
  }
  function _hasLinked(r) { return r.linkedTxId != null && _txAlive(r.linkedTxId); }
  function _hasPayoff(r) { return r.linkedPayoffTxId != null && _txAlive(r.linkedPayoffTxId); }
  // Manual murni: tidak punya transaksi sumber / tagihan sumber.
  function _manual(kind, r) { return _baseOk(kind, r) && r.autoTxId == null && r.autoBillId == null && !_hasLinked(r); }
  function lunasFlowEligible(kind, r) { return _manual(kind, r) && !_hasPayoff(r) && !!defaultAccountId(); }
  function originEligible(kind, r) { return _manual(kind, r) && !!defaultAccountId(); }
  function payoffEligible(kind, r) {
    if (!r || !r.lunas || _hasPayoff(r) || !_baseOk(kind, r) || !defaultAccountId()) return false;
    return r.linkedTxId != null || r.autoBillId != null || _manual(kind, r);
  }
  function partialEligible(kind, r) { return !!r && !r.lunas && _manual(kind, r) && (Number(r.nilai) || 0) > 0 && !!defaultAccountId(); }
  function needsBackfill(kind, r) { return originEligible(kind, r) || payoffEligible(kind, r); }
  // Transaksi kas buatan modul ini yang masih ada (pelunasan otomatis + pembayaran sebagian).
  function kasTxAlive(r) {
    if (!r) return [];
    const ids = (r.payoffAuto && r.linkedPayoffTxId != null ? [r.linkedPayoffTxId] : []).concat(Array.isArray(r.kasTx) ? r.kasTx : []);
    const seen = {};
    return ids.filter((id) => { const k = String(id); if (seen[k] || !_txAlive(id)) return false; seen[k] = 1; return true; });
  }
  function _txAmount(id) {
    const t = (typeof D !== 'undefined' && D && Array.isArray(D.transactions)) ? D.transactions.find((x) => x && String(x.id) === String(id)) : null;
    return t ? Number(t.amount) || 0 : 0;
  }
  // Transaksi yang tampak sudah mencatat hal yang sama (nominal sama, tipe sama, tanggal berdekatan) dan belum dipakai baris lain.
  function similar(kind, phase, r) {
    if (typeof D === 'undefined' || !D || !Array.isArray(D.transactions) || !r) return [];
    const type = ((kind !== 'piutang') === (phase === 'origin')) ? 'income' : 'expense';
    const amt = Math.round(Number(r.nilai) || 0);
    const used = {};
    ['debts', 'piutang'].forEach((k) => (D[k] || []).forEach((x) => { if (!x) return; [x.autoTxId, x.linkedTxId, x.linkedPayoffTxId].concat(x.kasTx || []).forEach((i) => { if (i != null) used[String(i)] = 1; }); }));
    const day = (v) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : NaN; };
    const base = day(r.tanggal || _today()), todayN = day(_today());
    return D.transactions.filter((t) => {
      if (!t || t.type !== type || Math.round(Number(t.amount) || 0) !== amt || used[String(t.id)]) return false;
      const d = day(t.date);
      if (isNaN(d) || isNaN(base)) return false;
      return phase === 'origin' ? Math.abs(d - base) <= 5 : (d >= base - 7 && d <= todayN);
    }).slice(0, 3);
  }
  function _simText(list) {
    if (!list.length) return '';
    return '\n\n⚠️ Transaksi mirip yang mungkin sudah mencatatnya (cek dulu, bisa dobel):\n' + list.map((t) => '• ' + t.date + ' · ' + (t.type === 'income' ? 'Pemasukan ' : 'Pengeluaran ') + _fmt(t.amount) + ' · ' + (t.category || '-') + ' · ' + (accountLabel(t.accountId) || t.accountId || '-')).join('\n');
  }
  // Tanggal kejadian (pelunasan/pembayaran): default hari ini, tidak boleh masa depan / sebelum tanggal catatan. Batal = hari ini.
  const _pendingDate = {};
  const _DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  async function _askDate(r, what) {
    if (typeof showPromptModal !== 'function') return _today();
    const min = String((r && r.tanggal) || '').slice(0, 10);
    const v = await showPromptModal({
      title: 'Tanggal ' + what, icon: '📅', inputType: 'date', defaultValue: _today(), okText: 'Pakai tanggal ini',
      message: 'Kapan ' + what + ' ini terjadi? (Batal = hari ini)',
      validate: (x) => {
        if (!_DATE_RE.test(String(x || ''))) return 'Pilih tanggal';
        if (x > _today()) return 'Tidak boleh di masa depan';
        if (_DATE_RE.test(min) && x < min) return 'Tidak boleh sebelum tanggal catatan (' + min + ')';
        return '';
      }
    });
    return (typeof v === 'string' && _DATE_RE.test(v)) ? v : _today();
  }
  function _create(type, amount, accId, kind, text, date) {
    if (typeof createPiutangUtangAutoTx !== 'function' || !accId) return null;
    const cat = kind === 'piutang' ? 'Piutang' : 'Utang';
    return createPiutangUtangAutoTx(type, Math.round(Number(amount) || 0), accId, cat, text, date || _today()) || null;
  }
  // Pelunasan -> debt: pengeluaran, piutang: pemasukan. Akun = akun transaksi awal bila ada, selain itu Cash.
  function createPayoff(kind, r, amount, susulan) {
    if (!r) return null;
    let accId = defaultAccountId();
    if (r.linkedTxId != null && typeof D !== 'undefined' && Array.isArray(D.transactions)) {
      const o = D.transactions.find((t) => t && String(t.id) === String(r.linkedTxId));
      if (o && o.accountId) accId = o.accountId;
    }
    const lab = kind === 'piutang' ? 'Piutang lunas: ' : 'Utang lunas: ';
    const pk = kind + ':' + r.id;
    const dt = _pendingDate[pk] || _today();
    delete _pendingDate[pk];
    return _create(kind === 'piutang' ? 'income' : 'expense', amount != null ? amount : r.nilai, accId, kind, note(lab, r.name, r.catatan, dt, susulan), dt);
  }
  function createOrigin(kind, r) {
    const lab = kind === 'piutang' ? 'Piutang: ' : 'Utang: ';
    return _create(kind === 'piutang' ? 'expense' : 'income', r.nilai, defaultAccountId(), kind, note(lab, r.name, r.catatan, r.tanggal || '', true), r.tanggal || _today());
  }
  function reversePayoff(txId) {
    if (txId == null || typeof FinanceTxSOT === 'undefined') return false;
    try { if (FinanceTxSOT.findById(txId)) { FinanceTxSOT.removeById(txId); return true; } } catch (e) { void e; }
    return false;
  }
  // Dipanggil saat tombol "Lunas" ditekan (modal edit). 'cash' | 'skip' | null (tidak relevan).
  async function askPayoff(kind, r) {
    if (!lunasFlowEligible(kind, r) || typeof showChoiceModal !== 'function') return null;
    const lab = accountLabel(defaultAccountId());
    const isD = kind !== 'piutang';
    const ch = await showChoiceModal({
      title: (isD ? 'Utang' : 'Piutang') + ' lunas',
      message: (isD ? 'Pembayaran ' : 'Penerimaan ') + _fmt(r.nilai) + ' dicatat sebagai ' + (isD ? 'pengeluaran' : 'pemasukan') + ' di ' + lab + '? Catatan transaksi otomatis berisi nama & catatan.',
      choices: [{ label: 'Catat ke ' + lab }, { label: 'Hanya tandai lunas (sudah tercatat / tanpa kas)' }]
    });
    if (ch !== 0) return 'skip';
    _pendingDate[kind + ':' + r.id] = await _askDate(r, 'pelunasan');
    return 'cash';
  }
  function _btn(action, kind, r, label) {
    return '<button type="button" class="u-pointer" style="border:1px solid var(--border);background:var(--bg3);color:var(--text);border-radius:14px;padding:4px 10px;font-size:12px;margin-right:6px" data-stop="1" data-action="' + action + '" data-args="' + _esc(JSON.stringify([kind, r.id])) + '">' + label + '</button>';
  }
  function chip(kind, r) {
    const a = needsBackfill(kind, r) ? _btn('DebtCashSync.backfill', kind, r, '💵 Catat susulan ke Cash') : '';
    const b = partialEligible(kind, r) ? _btn('DebtCashSync.partial', kind, r, kind === 'piutang' ? '💵 Terima sebagian' : '💵 Bayar sebagian') : '';
    return (a || b) ? '<div class="u-fs12" style="margin:-4px 0 8px 10px">' + a + b + '</div>' : '';
  }
  function _refresh(kind) {
    try {
      if (kind === 'piutang') { if (typeof Piutang !== 'undefined') Piutang.renderList(); } else if (typeof Debt !== 'undefined') Debt.renderList();
      if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    } catch (e) { void e; }
  }
  // Catat susulan: SELALU lewat konfirmasi dengan pratinjau; tidak ada penulisan otomatis.
  async function backfill(kind, id) {
    const key = kind === 'piutang' ? 'piutang' : 'debts';
    const r = (D[key] || []).find((x) => x && String(x.id) === String(id));
    if (!r || typeof showChoiceModal !== 'function') return false;
    const isD = kind !== 'piutang';
    const acc = accountLabel(defaultAccountId());
    const opts = [];
    const simO = originEligible(kind, r) ? similar(kind, 'origin', r) : [];
    const simP = payoffEligible(kind, r) ? similar(kind, 'payoff', r) : [];
    if (originEligible(kind, r)) opts.push({ k: 'origin', label: (isD ? 'Catat uang pinjaman MASUK ' : 'Catat uang DIPINJAMKAN keluar ') + _fmt(r.nilai) + ' · ' + (r.tanggal || _today()) });
    if (payoffEligible(kind, r)) opts.push({ k: 'payoff', label: 'Catat pelunasan ' + _fmt(r.nilai) + ' (' + (isD ? 'pengeluaran' : 'pemasukan') + ', tanggal dipilih berikutnya)' });
    if (!opts.length) return false;
    opts.push({ k: 'skip', label: 'Sudah tercatat / tidak perlu (sembunyikan tombol ini)' });
    const ch = await showChoiceModal({
      title: 'Catat susulan ke ' + acc,
      message: r.name + ' — pilih yang belum tercatat di arus kas. Transaksi dibuat di ' + acc + ' dengan catatan otomatis; bisa diedit/hapus di Transaksi. Jangan dipilih bila sudah dicatat manual (akan dobel).' + _simText(simO.concat(simP)),
      choices: opts.map((o) => ({ label: o.label }))
    });
    if (ch === null || ch === undefined || !opts[ch]) return false;
    const act = opts[ch].k;
    const W = typeof BillDebtPiutangCanonicalWriter !== 'undefined' ? BillDebtPiutangCanonicalWriter : null;
    if (!W) return false;
    if (act === 'skip') { W.updateById(key, r.id, (x) => { x.cashSkip = true; }); } else if (act === 'origin') {
      const tx = createOrigin(kind, r);
      if (!tx) { if (typeof toast === 'function') toast('⚠️ Transaksi susulan tidak dapat dibuat'); return false; }
      W.updateById(key, r.id, (x) => { x.linkedTxId = tx; });
    } else {
      _pendingDate[kind + ':' + r.id] = await _askDate(r, 'pelunasan');
      const tx = createPayoff(kind, r, r.nilai, true);
      if (!tx) { if (typeof toast === 'function') toast('⚠️ Transaksi susulan tidak dapat dibuat'); return false; }
      W.updateById(key, r.id, (x) => { x.linkedPayoffTxId = tx; x.payoffAuto = true; });
    }
    if (typeof save === 'function') save();
    _refresh(kind);
    if (typeof toast === 'function') toast(act === 'skip' ? '✅ Tombol disembunyikan' : '✅ Dicatat ke ' + acc);
    return true;
  }
  function _num(v) { return Math.round(Number(String(v == null ? '' : v).replace(/[^\d.]/g, '')) || 0); }
  // Bayar/Terima sebagian: nilai berkurang, tercatat ke Cash dgn catatan; sama dgn nilai penuh = pelunasan (nilai tidak dinolkan).
  async function partial(kind, id) {
    const key = kind === 'piutang' ? 'piutang' : 'debts';
    const r = (D[key] || []).find((x) => x && String(x.id) === String(id));
    if (!r || !partialEligible(kind, r) || typeof showPromptModal !== 'function') return false;
    const isD = kind !== 'piutang';
    const max = Math.round(Number(r.nilai) || 0);
    const acc = accountLabel(defaultAccountId());
    const val = await showPromptModal({
      title: isD ? 'Bayar sebagian' : 'Terima sebagian', icon: '💵', inputType: 'number', placeholder: 'Nominal', okText: 'Catat',
      message: r.name + ' — sisa ' + _fmt(max) + '. Dicatat sebagai ' + (isD ? 'pengeluaran' : 'pemasukan') + ' di ' + acc + '. Isi sama dengan sisa = lunas.',
      validate: (v) => { const n = _num(v); return n <= 0 ? 'Isi nominal lebih dari 0' : (n > max ? 'Maksimal ' + _fmt(max) : ''); }
    });
    if (val === null || val === undefined || val === '') return false;
    const amt = _num(val);
    if (amt <= 0 || amt > max) return false;
    const sisa = max - amt;
    const lab = isD ? 'Bayar sebagian utang: ' : 'Terima sebagian piutang: ';
    const dt = await _askDate(r, isD ? 'pembayaran' : 'penerimaan');
    const W = typeof BillDebtPiutangCanonicalWriter !== 'undefined' ? BillDebtPiutangCanonicalWriter : null;
    if (!W) return false; // S3290 (T2-05): cek writer SEBELUM transaksi dibuat, supaya tidak ada transaksi yatim
    const tx = _create(isD ? 'expense' : 'income', amt, defaultAccountId(), kind, note(lab, r.name, r.catatan, dt) + ' · sisa ' + _fmt(sisa), dt);
    if (!tx) { if (typeof toast === 'function') toast('⚠️ Pembayaran sebagian tidak dapat dicatat'); return false; }
    W.updateById(key, r.id, (x) => {
      const mut = () => {
        x.kasTx = (Array.isArray(x.kasTx) ? x.kasTx : []).concat([tx]);
        if (sisa === 0) { x.lunas = true; x.linkedPayoffTxId = tx; x.payoffAuto = true; } else x.nilai = sisa;
      };
      const ev = { k: 'BAYAR', arah: isD ? 'bayar' : 'terima', jml: amt, sisa, tx, lunas: sisa === 0 };
      if (typeof DebtLedger !== 'undefined' && DebtLedger && typeof DebtLedger.record === 'function') DebtLedger.record(x, ev, mut); else mut();
    });
    if (typeof save === 'function') save();
    _refresh(kind);
    if (typeof toast === 'function') toast(sisa === 0 ? '✅ Lunas — dicatat ke ' + acc : '✅ Dicatat ke ' + acc + ' · sisa ' + _fmt(sisa));
    return true;
  }
  // Hapus catatan yang punya transaksi kas buatan modul ini: pilih batalkan transaksi atau biarkan. null = batal.
  async function askDelete(kind, r) {
    const ids = kasTxAlive(r);
    if (!ids.length || typeof showChoiceModal !== 'function') return 'keep';
    const total = ids.reduce((s, i) => s + _txAmount(i), 0);
    const ch = await showChoiceModal({
      title: 'Hapus catatan ' + (kind === 'piutang' ? 'piutang' : 'utang'),
      message: 'Catatan ini punya ' + ids.length + ' transaksi di Cash (total ' + _fmt(total) + '). Transaksi dibatalkan juga, atau dibiarkan?',
      choices: [{ label: 'Hapus catatan & batalkan transaksi kas' }, { label: 'Hapus catatan saja (transaksi kas tetap)' }]
    });
    return ch === 0 ? 'cancel' : (ch === 1 ? 'keep' : null);
  }
  // S3290 (T2-03): transaksi kas "Bayar/Terima sebagian" (kasTx[]) yang dihapus dari Transaksi -> sisa catatan dikembalikan.
  // S3332 (T2-09): transaksi pelunasan penuh biasa (linkedPayoffTxId) juga dikenali; titipan & piutang Shop punya penanganan hapus sendiri -> dikecualikan.
  function _isGenericPayoff(r, txId) {
    if (!r || !r.lunas || r.linkedPayoffTxId == null || String(r.linkedPayoffTxId) !== String(txId) || r.autoTitipanOwnerId) return false;
    try { if (typeof _shopReceivableOwner === 'function' && _shopReceivableOwner(r)) return false; } catch (e) { void e; }
    return true;
  }
  function partialRefsForTx(txId) {
    const out = [];
    if (txId == null || typeof D === 'undefined' || !D) return out;
    [['debt', 'debts'], ['piutang', 'piutang']].forEach((p) => (D[p[1]] || []).forEach((r) => {
      if (!r) return;
      const inKas = Array.isArray(r.kasTx) && r.kasTx.some((i) => String(i) === String(txId));
      if (inKas || _isGenericPayoff(r, txId)) out.push({ kind: p[0], key: p[1], rec: r, inKas });
    }));
    return out;
  }
  // S3292: transaksi pelunasan penuh otomatis (linkedPayoffTxId + payoffAuto) juga tidak boleh diedit: nominal berubah sementara catatan tetap "lunas".
  function payoffRefsForTx(txId) {
    const out = [];
    if (txId == null || typeof D === 'undefined' || !D) return out;
    [['debt', 'debts'], ['piutang', 'piutang']].forEach((p) => (D[p[1]] || []).forEach((r) => {
      if (r && r.payoffAuto && r.linkedPayoffTxId != null && String(r.linkedPayoffTxId) === String(txId)) out.push({ kind: p[0], key: p[1], rec: r });
    }));
    return out;
  }
  // S3291 (T2-06) + S3292: transaksi kas "Bayar/Terima sebagian" dan pelunasan penuh otomatis tidak boleh diedit dari layar Transaksi (nominal/akun/jenis mengubah arti pembayaran tanpa menyesuaikan catatan). '' = boleh.
  function editBlockMessage(txId) {
    const partialRefs = partialRefsForTx(txId).filter((x) => x.inKas);
    const seen = {};
    const refs = partialRefs.concat(payoffRefsForTx(txId)).filter((x) => { const k = x.key + ':' + x.rec.id; if (seen[k]) return false; seen[k] = 1; return true; });
    if (!refs.length) return '';
    const names = refs.map((x) => x.rec.name || '(tanpa nama)').join(', ');
    if (!partialRefs.length) {
      return '⚠️ Transaksi ini adalah pelunasan ' + names + ' dan tidak dapat diedit langsung. Hapus transaksi ini (catatan dibuka kembali) lalu catat ulang dengan nominal yang benar.';
    }
    return '⚠️ Transaksi ini adalah bagian dari pembayaran sebagian ' + names
      + ' dan tidak dapat diedit langsung. Hapus transaksi ini (sisa utang/piutang dikembalikan otomatis) lalu catat ulang dengan nominal yang benar.';
  }
  function _closesRecord(ref, txId) { return !!(ref.rec.lunas && ref.rec.linkedPayoffTxId != null && String(ref.rec.linkedPayoffTxId) === String(txId)); }
  function deleteWarning(tx, refs) {
    const amt = Math.round(Number(tx && tx.amount) || 0);
    const _po = refs.length > 0 && refs.every((x) => !x.inKas);
    return '⚠️ Transaksi ini adalah ' + (_po ? (tx && tx.type === 'income' ? 'pelunasan piutang' : 'pelunasan utang') : (tx && tx.type === 'income' ? 'penerimaan sebagian piutang' : 'pembayaran sebagian utang')) + ' ' + _fmt(amt) + ' untuk: '
      + refs.map((x) => x.rec.name || '(tanpa nama)').join(', ') + '. Jika dihapus, ' + refs.map((x) => (_closesRecord(x, tx.id)
        ? 'catatan ' + (x.rec.name || '') + ' dibuka kembali (belum lunas)'
        : (x.rec.lunas ? 'catatan ' + (x.rec.name || '') + ' tetap lunas' : 'sisa ' + (x.rec.name || '') + ' bertambah ' + _fmt(amt)))).join('; ') + '. Tetap hapus?';
  }
  // Dipanggil di dalam boundary atomic delTx(), sebelum transaksi dibuang dari D.transactions. Return {restored}.
  function restoreForDeletedTx(tx) {
    const out = { restored: 0 };
    if (!tx || tx.id == null) return out;
    const W = typeof BillDebtPiutangCanonicalWriter !== 'undefined' ? BillDebtPiutangCanonicalWriter : null;
    if (!W) return out;
    const amt = Math.round(Number(tx.amount) || 0);
    partialRefsForTx(tx.id).forEach((ref) => {
      const closes = _closesRecord(ref, tx.id), wasLunas = !!ref.rec.lunas;
      W.updateById(ref.key, ref.rec.id, (x) => {
        x.kasTx = (Array.isArray(x.kasTx) ? x.kasTx : []).filter((i) => String(i) !== String(tx.id));
        if (closes) { x.lunas = false; x.linkedPayoffTxId = null; x.payoffAuto = false; } else if (!wasLunas && ref.inKas) x.nilai = Math.round(Number(x.nilai) || 0) + amt;
      });
      out.restored++;
    });
    return out;
  }
  function cancelKasTx(r) { return kasTxAlive(r).filter((id) => reversePayoff(id)).length; }
  return { partial, partialRefsForTx, payoffRefsForTx, editBlockMessage, deleteWarning, restoreForDeletedTx, partialEligible, askDelete, cancelKasTx, kasTxAlive, similar, defaultAccountId, accountLabel, cashFirst, note, lunasFlowEligible, originEligible, payoffEligible, needsBackfill, createPayoff, createOrigin, reversePayoff, askPayoff, chip, backfill };
})();
if (typeof window !== 'undefined') window.DebtCashSync = DebtCashSync;
if (typeof module !== 'undefined' && module.exports) module.exports = DebtCashSync;
