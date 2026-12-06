// DanaTitipanOwnerMovementAPI — append-only perpindahan beban/porsi pokok
// antar pemilik Dana Titipan. Tidak mengubah transaksi kas atau akun.
// Dipakai khusus koreksi atribusi (mis. renovasi dibayar SELF tetapi beban
// seharusnya dialihkan dari owner renovasi ke SELF): kas sudah tercatat
// sekali, sehingga operasi ini TIDAK membuat expense, utang, atau kas kedua.
const DanaTitipanOwnerMovementAPI = {
  getEntries() {
    return (typeof D !== 'undefined' && Array.isArray(D.titipanOwnerMovements))
      ? D.titipanOwnerMovements : [];
  },
  _knownOwner(ownerId) {
    if (String(ownerId) === 'SELF') return { ownerId: 'SELF', ownerName: 'SELF', name: 'SELF' };
    if (!ownerId || typeof DanaTitipanPortfolioAPI === 'undefined'
      || typeof DanaTitipanPortfolioAPI.listExistingOwners !== 'function') return null;
    return (DanaTitipanPortfolioAPI.listExistingOwners() || [])
      .find((o) => o && String(o.ownerId) === String(ownerId)) || null;
  },
  _basePrincipal(ownerId) {
    const rows = typeof DanaTitipanPortfolioAPI !== 'undefined'
      && typeof DanaTitipanPortfolioAPI.getCommitments === 'function'
      ? DanaTitipanPortfolioAPI.getCommitments() : ((typeof D !== 'undefined' && D.titipanCommitments) || []);
    const row = rows.find((x) => x && String(x.ownerId) === String(ownerId));
    return Math.max(0, Math.round(Number(row && row.principalAmount) || 0));
  },
  getOwnerBalances() {
    const owners = typeof DanaTitipanPortfolioAPI !== 'undefined'
      && typeof DanaTitipanPortfolioAPI.listExistingOwners === 'function'
      ? DanaTitipanPortfolioAPI.listExistingOwners() : [];
    const balances = {};
    owners.forEach((o) => { balances[String(o.ownerId)] = this._basePrincipal(o.ownerId); });
    this.getEntries().forEach((e) => {
      if (!e || (e.kind !== 'REALLOCATION' && e.kind !== 'REALLOCATION_REVERSAL')) return;
      const amount = Math.round(Number(e.amount) || 0);
      const fromId = e.kind === 'REALLOCATION_REVERSAL' ? e.toOwnerId : e.fromOwnerId;
      const toId = e.kind === 'REALLOCATION_REVERSAL' ? e.fromOwnerId : e.toOwnerId;
      balances[String(fromId)] = (balances[String(fromId)] || 0) - amount;
      balances[String(toId)] = (balances[String(toId)] || 0) + amount;
    });
    return balances;
  },

  _persistSnapshot(keys) {
    const snap = {};
    keys.forEach((key) => { snap[key] = Array.isArray(D[key]) ? JSON.parse(JSON.stringify(D[key])) : D[key]; });
    return snap;
  },
  _restoreSnapshot(snap) {
    Object.keys(snap).forEach((key) => { D[key] = snap[key]; });
    if (typeof invalidateAccBalCache === 'function') invalidateAccBalCache();
  },
  _validDate(date) {
    const value = String(date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
    return !(typeof isTxDateImplausible === 'function' && isTxDateImplausible(value));
  },
  _amount(value) {
    const amount = Number(value);
    return Number.isSafeInteger(Math.round(amount)) && amount > 0 && amount <= 999000000000
      ? Math.round(amount) : null;
  },
  _exclusiveTitipanAccount(account, ownerId) {
    if (!account || !Array.isArray(account.owners)) return false;
    return account.owners.some((owner) => owner && owner.isSelf !== true
      && String(owner.ownerId) === String(ownerId) && Number(owner.porsi) > 0);
  },
  _selfAccount(account) {
    if (!account) return false;
    if (typeof isAccOwnershipSelf === 'function') return isAccOwnershipSelf(account) === true;
    return Array.isArray(account.owners) && account.owners.length > 0
      && account.owners.every((owner) => owner && owner.isSelf === true);
  },
  // Scenario B: uang benar-benar dipindahkan dari rekening titipan khusus
  // milik owner ke rekening SELF. Dua transaksi transfer berpasangan dan
  // satu kewajiban SELF dibuat dalam satu boundary persistensi.
  recordBorrowingTransfer(input) {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState())
      return { ok: false, code: 'STALE_CROSS_TAB' };
    const p = input || {};
    const owner = this._knownOwner(p.ownerId);
    const amount = this._amount(p.amount);
    if (!owner) return { ok: false, code: 'UNKNOWN_OWNER' };
    if (!amount) return { ok: false, code: 'INVALID_AMOUNT' };
    if (!this._validDate(p.date)) return { ok: false, code: 'INVALID_DATE' };
    const source = (D.accounts || []).find((a) => a && String(a.id) === String(p.sourceAccountId));
    const dest = (D.accounts || []).find((a) => a && String(a.id) === String(p.destAccountId));
    if (!source || !dest || String(source.id) === String(dest.id)) return { ok: false, code: 'INVALID_ACCOUNTS' };
    if (!this._exclusiveTitipanAccount(source, owner.ownerId)) return { ok: false, code: 'SOURCE_NOT_EXCLUSIVE_OWNER_ACCOUNT' };
    if (!this._selfAccount(dest)) return { ok: false, code: 'DESTINATION_NOT_SELF_ACCOUNT' };
    if (typeof recalcAccBalance !== 'function') return { ok: false, code: 'BALANCE_CHECK_UNAVAILABLE' };
    {
      const balance = Number(recalcAccBalance(source.id));
      const sourceShare = source.owners.find((o) => o && o.isSelf !== true && String(o.ownerId) === String(owner.ownerId));
      const ownerCash = Number.isFinite(balance) && sourceShare ? balance * Math.max(0, Number(sourceShare.porsi) || 0) / 100 : NaN;
      if (!Number.isFinite(ownerCash) || ownerCash + 0.5 < amount) return { ok: false, code: 'INSUFFICIENT_SOURCE_CASH' };
    }
    if (typeof FinanceTxSOT === 'undefined' || !FinanceTxSOT || typeof FinanceTxSOT.createMany !== 'function')
      return { ok: false, code: 'FINANCE_TX_SOT_REQUIRED' };
    const keys = ['transactions', 'debts', 'titipanBorrowings'];
    const snap = this._persistSnapshot(keys);
    const borrowingId = typeof uid === 'function' ? uid() : `tb-${Date.now()}`;
    const pairId = typeof uid === 'function' ? uid() : `tbp-${Date.now()}`;
    const outId = typeof uid === 'function' ? uid() : `${borrowingId}-out`;
    const inId = typeof uid === 'function' ? uid() : `${borrowingId}-in`;
    const debtId = typeof uid === 'function' ? uid() : `${borrowingId}-debt`;
    const note = (String(p.note || '').trim() || `Pinjaman Dana Titipan ${owner.ownerName || owner.name || ''}`.trim()).slice(0, 240);
    try {
      if (typeof createFinanceTransferPair !== 'function') throw new Error('CANONICAL_TRANSFER_ENGINE_REQUIRED');
      createFinanceTransferPair({ fromAccountId: source.id, toAccountId: dest.id, amount, date: p.date, note, transferPairId: pairId, outId, inId, metadata: { titipanBorrowingId: borrowingId, titipanBorrowingOwnerId: owner.ownerId } });
      if (typeof BillDebtPiutangCanonicalWriter === 'undefined') throw new Error('BILL_DEBT_CANONICAL_WRITER_REQUIRED');
      BillDebtPiutangCanonicalWriter.ensure();
      if (!Array.isArray(D.titipanBorrowings)) D.titipanBorrowings = [];
      const debt = { id: debtId, name: `Utang Dana Titipan: ${owner.ownerName || owner.name || 'Pemilik'}`, jenis: 'pribadi', nilai: amount, bunga: 0, cicilanBulanan: 0, tanggal: String(p.date).slice(0, 10), jatuhTempo: '', catatan: note, lunas: false, autoTitipanBorrowingId: borrowingId, autoTitipanOwnerId: owner.ownerId, autoTransferPairId: pairId, sourceAccountId: source.id, destAccountId: dest.id };
      BillDebtPiutangCanonicalWriter.add('debts', debt);
      const record = { id: borrowingId, ownerId: owner.ownerId, ownerName: owner.ownerName || owner.name || '', amount, date: String(p.date).slice(0, 10), note, sourceAccountId: source.id, destAccountId: dest.id, transferPairId: pairId, txIds: [outId, inId], debtId, repayments: [], createdAt: Date.now() };
      D.titipanBorrowings.push(record);
      if (typeof invalidateAccBalCache === 'function') invalidateAccBalCache();
      if (typeof save === 'function' && save() === false) { this._restoreSnapshot(snap); return { ok: false, code: 'PERSISTENCE_FAILED' }; }
      if (typeof AIBus !== 'undefined' && typeof FinanceEventOutbox !== 'undefined') { try { FinanceEventOutbox.emitOrEnqueue('titipan.updated', { kind: 'borrowing-transfer', action: 'create', borrowingId, ownerId: owner.ownerId, amount }); } catch (_eventError) { void _eventError; } }
      return { ok: true, record, debt };
    } catch (error) {
      this._restoreSnapshot(snap);
      return { ok: false, code: 'ATOMIC_MUTATION_FAILED', error: error && error.message };
    }
  },
  // Rekening titipan asal pinjaman (ID tercatat di pinjaman, tidak dicari berdasarkan nama).
  // Mengembalikan akun bila masih ada dan masih rekening khusus pemilik; selain itu null (kondisi perlu diselesaikan).
  getBorrowingSourceAccount(record) {
    if (!record || record.sourceAccountId == null) return null;
    const account = (D.accounts || []).find((a) => a && String(a.id) === String(record.sourceAccountId));
    return account && this._exclusiveTitipanAccount(account, record.ownerId) ? account : null;
  },
  // Cicilan pinjaman Dana Titipan = pengembalian pokok: transfer berpasangan (engine kanonis) dari rekening SELF
  // ke rekening titipan asal. Utang turun, kas titipan pulih, TIDAK ada pengeluaran. Cicilan lama (pengeluaran
  // kategori Utang, s3173) tidak diubah; rollback/hapus tetap lewat titipanBorrowingRepaymentId.
  recordBorrowingRepayment(input) {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState())
      return { ok: false, code: 'STALE_CROSS_TAB' };
    const p = input || {};
    const record = (D.titipanBorrowings || []).find((x) => x && String(x.id) === String(p.borrowingId));
    const debt = record && (D.debts || []).find((x) => x && String(x.id) === String(record.debtId));
    const amount = this._amount(p.amount);
    if (!record || !debt || debt.lunas || String(debt.autoTitipanBorrowingId) !== String(record.id) || String(debt.autoTitipanOwnerId) !== String(record.ownerId)) return { ok: false, code: 'BORROWING_NOT_ACTIVE' };
    if (!amount || amount > Math.round(Number(debt.nilai) || 0)) return { ok: false, code: 'INVALID_AMOUNT' };
    if (!this._validDate(p.date)) return { ok: false, code: 'INVALID_DATE' };
    const account = (D.accounts || []).find((a) => a && String(a.id) === String(p.accountId));
    if (!this._selfAccount(account)) return { ok: false, code: 'REPAYMENT_ACCOUNT_NOT_SELF' };
    const target = this.getBorrowingSourceAccount(record);
    if (!target) return { ok: false, code: 'BORROWING_SOURCE_ACCOUNT_UNAVAILABLE' };
    if (String(target.id) === String(account.id)) return { ok: false, code: 'REPAYMENT_ACCOUNT_SAME_AS_SOURCE' };
    if (typeof createFinanceTransferPair !== 'function') return { ok: false, code: 'CANONICAL_TRANSFER_ENGINE_REQUIRED' };
    if (typeof recalcAccBalance !== 'function') return { ok: false, code: 'BALANCE_CHECK_UNAVAILABLE' };
    {
      const balance = Number(recalcAccBalance(account.id));
      if (!Number.isFinite(balance) || balance < amount) return { ok: false, code: 'INSUFFICIENT_SELF_CASH' };
    }
    const snap = this._persistSnapshot(['transactions', 'debts', 'titipanBorrowings']);
    const repaymentId = typeof uid === 'function' ? uid() : `tbr-${Date.now()}`;
    const pairId = typeof uid === 'function' ? uid() : `tbrp-${Date.now()}`;
    const outId = typeof uid === 'function' ? uid() : `${repaymentId}-out`;
    const inId = typeof uid === 'function' ? uid() : `${repaymentId}-in`;
    const date = String(p.date).slice(0, 10);
    const note = (String(p.note || '').trim() || `Cicilan pinjaman Dana Titipan ${record.ownerName || ''}`.trim()).slice(0, 240);
    try {
      createFinanceTransferPair({ fromAccountId: account.id, toAccountId: target.id, amount, date, note, transferPairId: pairId, outId, inId, metadata: { titipanBorrowingId: record.id, titipanBorrowingOwnerId: record.ownerId, titipanBorrowingRepaymentId: repaymentId } });
      const remaining = Math.max(0, Math.round(Number(debt.nilai) || 0) - amount);
      debt.nilai = remaining;
      debt.lunas = remaining === 0;
      const repayment = { id: repaymentId, amount, date, accountId: account.id, destAccountId: target.id, transferPairId: pairId, txId: outId, txIds: [outId, inId], createdAt: Date.now() };
      record.repayments = Array.isArray(record.repayments) ? record.repayments : [];
      record.repayments.push(repayment);
      if (typeof invalidateAccBalCache === 'function') invalidateAccBalCache();
      if (typeof save === 'function' && save() === false) { this._restoreSnapshot(snap); return { ok: false, code: 'PERSISTENCE_FAILED' }; }
      if (typeof AIBus !== 'undefined' && typeof FinanceEventOutbox !== 'undefined') { try { FinanceEventOutbox.emitOrEnqueue('titipan.updated', { kind: 'borrowing-repayment', action: 'create', borrowingId: record.id, amount, remaining }); } catch (_eventError) { void _eventError; } }
      return { ok: true, record, debt, repayment };
    } catch (error) {
      this._restoreSnapshot(snap);
      return { ok: false, code: 'ATOMIC_MUTATION_FAILED', error: error && error.message };
    }
  },
  onTransactionDeleting(tx) {
    if (!tx) return { ok: true, changed: false };
    let changed = false;
    const related = this.getActiveReallocations().filter((entry) => String(entry.sourceTxId) === String(tx.id));
    related.forEach((entry) => {
      D.titipanOwnerMovements = Array.isArray(D.titipanOwnerMovements) ? D.titipanOwnerMovements : [];
      D.titipanOwnerMovements.push({ id: typeof uid === 'function' ? uid() : `tom-del-${Date.now()}`, kind: 'REALLOCATION_REVERSAL', reversalOfId: entry.id, fromOwnerId: entry.fromOwnerId, fromOwnerName: entry.fromOwnerName, toOwnerId: entry.toOwnerId, toOwnerName: entry.toOwnerName, amount: entry.amount, date: (tx.date || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10))), note: 'Pembatalan otomatis karena transaksi sumber dihapus', sourceTxId: tx.id, createdAt: Date.now() });
    });
    changed = related.length > 0;
    if (!tx.titipanBorrowingId) return { ok: true, changed };
    const record = (D.titipanBorrowings || []).find((x) => x && String(x.id) === String(tx.titipanBorrowingId));
    if (!record) return changed ? { ok: true, changed: true, kind: 'reallocation-rollback' } : { ok: false, code: 'BORROWING_RECORD_MISSING' };
    if (tx.titipanBorrowingRepaymentId) {
      const debt = (D.debts || []).find((x) => x && String(x.id) === String(record.debtId));
      const repaymentIndex = (record.repayments || []).findIndex((x) => x && String(x.id) === String(tx.titipanBorrowingRepaymentId));
      if (!debt || repaymentIndex < 0) return { ok: false, code: 'REPAYMENT_LINK_MISSING' };
      const [repayment] = record.repayments.splice(repaymentIndex, 1);
      debt.nilai = Math.round(Number(debt.nilai) || 0) + Math.round(Number(repayment.amount) || 0);
      debt.lunas = false;
      return { ok: true, changed: true, kind: 'repayment-rollback' };
    }
    if (String(tx.titipanBorrowingId) && (record.repayments || []).length) return { ok: false, code: 'BORROWING_HAS_REPAYMENTS' };
    if (typeof BillDebtPiutangCanonicalWriter === 'undefined') return { ok: false, code: 'BILL_DEBT_CANONICAL_WRITER_REQUIRED' };
    BillDebtPiutangCanonicalWriter.removeByPredicate('debts', (x) => !x || String(x.id) === String(record.debtId));
    D.titipanBorrowings = (D.titipanBorrowings || []).filter((x) => !x || String(x.id) !== String(record.id));
    return { ok: true, changed: true, kind: 'borrowing-rollback' };
  },
  getActiveReallocations() {
    const reversed = new Set(this.getEntries().filter((entry) => entry && entry.kind === 'REALLOCATION_REVERSAL' && entry.reversalOfId != null).map((entry) => String(entry.reversalOfId)));
    return this.getEntries().filter((entry) => entry && entry.kind === 'REALLOCATION' && !reversed.has(String(entry.id)));
  },
  reverseReallocation(input) {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState()) return { ok: false, code: 'STALE_CROSS_TAB' };
    const p = input || {};
    const original = this.getActiveReallocations().find((entry) => String(entry.id) === String(p.movementId));
    if (!original) return { ok: false, code: 'REALLOCATION_NOT_ACTIVE' };
    const date = p.date || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10));
    if (!this._validDate(date)) return { ok: false, code: 'INVALID_DATE' };
    const before = this.getEntries().slice();
    if (!Array.isArray(D.titipanOwnerMovements)) D.titipanOwnerMovements = [];
    const reversal = { id: typeof uid === 'function' ? uid() : `tom-rev-${Date.now()}`, kind: 'REALLOCATION_REVERSAL', reversalOfId: original.id, fromOwnerId: original.fromOwnerId, fromOwnerName: original.fromOwnerName, toOwnerId: original.toOwnerId, toOwnerName: original.toOwnerName, amount: original.amount, date: String(date).slice(0, 10), note: String(p.note || 'Pembatalan realokasi'), sourceTxId: original.sourceTxId, createdAt: Date.now() };
    D.titipanOwnerMovements.push(reversal);
    try {
      if (typeof save === 'function' && save() === false) { D.titipanOwnerMovements = before; return { ok: false, code: 'PERSISTENCE_FAILED' }; }
      if (typeof AIBus !== 'undefined' && typeof FinanceEventOutbox !== 'undefined') { try { FinanceEventOutbox.emitOrEnqueue('titipan.updated', { kind: 'owner-reallocation', action: 'reverse', movementId: original.id, reversalId: reversal.id, amount: reversal.amount }); } catch (_eventError) { void _eventError; } }
      return { ok: true, record: reversal, balances: this.getOwnerBalances() };
    } catch (error) { D.titipanOwnerMovements = before; throw error; }
  },
  // Status tombol "Pindah porsi" untuk satu pengeluaran yang sudah dibayar SELF (talangan di muka).
  // state: 'eligible' (boleh dipindah), 'moved' (sudah ada realokasi aktif), 'none' (tidak berlaku; lihat code).
  getExpensePortionState(txId) {
    const tx = (D.transactions || []).find((t) => t && String(t.id) === String(txId));
    if (!tx || tx.type !== 'expense') return { state: 'none', code: 'SOURCE_EXPENSE_REQUIRED' };
    const active = this.getActiveReallocations().find((e) => String(e.sourceTxId) === String(tx.id));
    if (active) return { state: 'moved', code: null, amount: Math.round(Number(active.amount) || 0), movementId: active.id, ownerName: active.fromOwnerName || '', tx };
    if (tx.renovModalContribution === true || (tx.titipanTalangan === true && tx.titipanLinkId != null && tx.titipanLinkId !== ''))
      return { state: 'none', code: 'SOURCE_EXPENSE_ALREADY_TRACKED' };
    const account = (D.accounts || []).find((a) => a && String(a.id) === String(tx.accountId));
    if (!this._selfAccount(account)) return { state: 'none', code: 'SOURCE_EXPENSE_NOT_SELF_PAID' };
    const amount = Math.round(Number(tx.amount) || 0);
    if (!(amount > 0)) return { state: 'none', code: 'INVALID_AMOUNT' };
    return { state: 'eligible', code: null, amount, tx };
  },
  recordReallocation(input) {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState())
      return { ok: false, code: 'STALE_CROSS_TAB' };
    const p = input || {};
    const from = this._knownOwner(p.fromOwnerId);
    const to = this._knownOwner(p.toOwnerId);
    const amount = Math.round(Number(p.amount));
    if (!from || !to) return { ok: false, code: 'UNKNOWN_OWNER' };
    if (String(from.ownerId) === String(to.ownerId)) return { ok: false, code: 'SAME_OWNER' };
    if (!Number.isFinite(amount) || amount <= 0 || amount > 999000000000)
      return { ok: false, code: 'INVALID_AMOUNT' };
    if (!p.date) return { ok: false, code: 'DATE_REQUIRED' };
    if (!this._validDate(p.date)) return { ok: false, code: 'INVALID_DATE' };
    const balances = this.getOwnerBalances();
    if ((balances[String(from.ownerId)] || 0) < amount)
      return { ok: false, code: 'INSUFFICIENT_OWNER_ALLOCATION' };
    // Realokasi mengoreksi atribusi beban atas transaksi yang sudah terjadi.
    // Batasnya adalah sisa alokasi pemilik dan nilai transaksi sumber, BUKAN
    // estimatedUnallocated (yang mengecualikan pokok yang sudah terpakai).
    const sourceTx = (D.transactions || []).find((tx) => tx && String(tx.id) === String(p.sourceTxId));
    if (!sourceTx || sourceTx.type !== 'expense' || Math.round(Number(sourceTx.amount) || 0) < amount)
      return { ok: false, code: 'SOURCE_EXPENSE_REQUIRED' };
    if (this.getActiveReallocations().some((entry) => String(entry.sourceTxId) === String(sourceTx.id)))
      return { ok: false, code: 'SOURCE_EXPENSE_ALREADY_REALLOCATED' };
    // Pengeluaran yang sudah tercatat sebagai piutang talangan / kontribusi modal proyek tidak boleh dipindah lagi (hitungan ganda).
    if (sourceTx.renovModalContribution === true || (sourceTx.titipanTalangan === true && sourceTx.titipanLinkId != null && sourceTx.titipanLinkId !== ''))
      return { ok: false, code: 'SOURCE_EXPENSE_ALREADY_TRACKED' };
    const sourceAccount = (D.accounts || []).find((account) => account && String(account.id) === String(sourceTx.accountId));
    if (!this._selfAccount(sourceAccount)) return { ok: false, code: 'SOURCE_EXPENSE_NOT_SELF_PAID' };
    const before = this.getEntries().slice();
    if (!Array.isArray(D.titipanOwnerMovements)) D.titipanOwnerMovements = [];
    const record = {
      id: typeof uid === 'function' ? uid() : `tom-${Date.now()}-${D.titipanOwnerMovements.length}`,
      kind: 'REALLOCATION', fromOwnerId: from.ownerId, fromOwnerName: from.ownerName || from.name || '',
      toOwnerId: to.ownerId, toOwnerName: to.ownerName || to.name || '', amount,
      date: String(p.date).slice(0, 10), note: String(p.note || ''),
      sourceType: 'OWNER_ALLOCATION_CORRECTION', sourceTxId: sourceTx.id, createdAt: Date.now()
    };
    D.titipanOwnerMovements.push(record);
    try {
      if (typeof save === 'function' && save() === false) {
        D.titipanOwnerMovements = before;
        return { ok: false, code: 'PERSISTENCE_FAILED' };
      }
    } catch (error) {
      D.titipanOwnerMovements = before;
      throw error;
    }
    if (typeof AIBus !== 'undefined' && typeof FinanceEventOutbox !== 'undefined')
      FinanceEventOutbox.emitOrEnqueue('titipan.updated', { kind: 'owner-reallocation', action: 'create', movementId: record.id, amount });
    return { ok: true, record, balances: this.getOwnerBalances() };
  }
};
if (typeof module !== 'undefined' && module.exports) module.exports = DanaTitipanOwnerMovementAPI;
if (typeof window !== 'undefined') window.DanaTitipanOwnerMovementAPI = DanaTitipanOwnerMovementAPI;
