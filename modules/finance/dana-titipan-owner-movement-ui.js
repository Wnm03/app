// UI transaksi lintas pemilik Dana Titipan. Semua mutasi tetap melalui API SSOT.
const DanaTitipanOwnerMovementUI = {
  _modalId: 'titipanOwnerMovementModal',
  _ensureModal() {
    if (document.getElementById(this._modalId)) return document.getElementById(this._modalId);
    const el = document.createElement('div');
    el.id = this._modalId;
    el.className = 'overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="modal"><div class="modal-handle"></div><div class="modal-title"><span>⇄ Perpindahan Dana Titipan</span><button type="button" class="modal-close" id="titipanOwnerMovementClose" aria-label="Tutup">✕</button></div>
      <div class="u-hint10">Pilih sesuai kejadian sebenarnya. Jika Dana Titipan langsung membayar barang/jasa, gunakan menu “Catat Pengeluaran Dana Titipan” dan arah “Utang” yang sudah ada. Menu ini hanya untuk (1) koreksi beban dari transaksi SELF yang sudah tercatat, atau (2) transfer kas nyata dari rekening pemilik ke rekening SELF. Jangan catat kejadian yang sama di kedua menu.</div>
      <div class="fg"><label class="fl" for="titipanOwnerMovementMode">Jenis tindakan</label><select class="fs" id="titipanOwnerMovementMode"><option value="REALLOCATION">Koreksi alokasi beban SELF → pemilik (tanpa kas)</option><option value="BORROW">Transfer nyata rekening pemilik → SELF (buat utang)</option><option value="REPAY">Bayar cicilan pinjaman (pokok kembali ke rekening titipan asal)</option><option value="REVERSE">Batalkan realokasi</option></select></div>
      <div class="fg" id="titipanOwnerMovementSourceTxWrap"><label class="fl" for="titipanOwnerMovementSourceTxSearch">Transaksi pengeluaran yang sudah dibayar dari rekening SELF</label><input class="fi" type="search" id="titipanOwnerMovementSourceTxSearch" placeholder="Cari catatan, tanggal, nominal" autocomplete="off"><select class="fs" id="titipanOwnerMovementSourceTx" aria-label="Pilih transaksi sumber"></select></div>
      <div class="fg" id="titipanOwnerMovementOwnerWrap"><label class="fl" for="titipanOwnerMovementOwner">Pemilik Dana Titipan</label><select class="fs" id="titipanOwnerMovementOwner"></select></div>
      <div class="fg" id="titipanOwnerMovementSourceWrap"><label class="fl" for="titipanOwnerMovementSource">Rekening sumber Dana Titipan</label><select class="fs" id="titipanOwnerMovementSource"></select></div>
      <div class="fg" id="titipanOwnerMovementDestWrap"><label class="fl" for="titipanOwnerMovementDest">Rekening tujuan SELF</label><select class="fs" id="titipanOwnerMovementDest"></select></div>
      <div class="fg" id="titipanOwnerMovementReversalWrap" style="display:none"><label class="fl" for="titipanOwnerMovementReversal">Realokasi aktif</label><select class="fs" id="titipanOwnerMovementReversal"></select></div>
      <div class="fg" id="titipanOwnerMovementBorrowWrap" style="display:none"><label class="fl" for="titipanOwnerMovementBorrow">Utang aktif</label><select class="fs" id="titipanOwnerMovementBorrow"></select></div>
      <div class="fg" id="titipanOwnerMovementPayAccWrap" style="display:none"><label class="fl" for="titipanOwnerMovementPayAcc">Rekening SELF untuk cicilan</label><select class="fs" id="titipanOwnerMovementPayAcc"></select></div>
      <div class="fg"><label class="fl" for="titipanOwnerMovementAmount">Nominal (Rp)</label><input class="fi" id="titipanOwnerMovementAmount" type="number" min="1" step="1" inputmode="numeric"></div>
      <div class="fg"><label class="fl" for="titipanOwnerMovementDate">Tanggal</label><input class="fi" id="titipanOwnerMovementDate" type="date"></div>
      <div class="fg"><label class="fl" for="titipanOwnerMovementNote">Catatan</label><input class="fi" id="titipanOwnerMovementNote" type="text" maxlength="240" placeholder="Keterangan / referensi"></div>
      <button type="button" class="btn btn-primary btn-full" id="titipanOwnerMovementSave">Simpan</button></div>`;
    document.body.appendChild(el);
    el.querySelector('#titipanOwnerMovementClose').addEventListener('click', () => closeModal(this._modalId));
    el.querySelector('#titipanOwnerMovementMode').addEventListener('change', () => this._syncMode());
    el.querySelector('#titipanOwnerMovementSave').addEventListener('click', () => this.save());
    return el;
  },
  _options(rows, valueFn, labelFn) {
    return (rows || []).map((row) => `<option value="${escapeHtml(String(valueFn(row)))}">${escapeHtml(String(labelFn(row)))}</option>`).join('');
  },
  open() {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState()) return false;
    this._afterSave = null;
    const el = this._ensureModal();
    const owners = DanaTitipanPortfolioAPI.listExistingOwners().filter((o) => o && String(o.ownerId) !== 'SELF');
    const accounts = D.accounts || [];
    const ownerSelect = el.querySelector('#titipanOwnerMovementOwner');
    ownerSelect.innerHTML = this._options(owners, (o) => o.ownerId, (o) => o.ownerName || o.name || o.ownerId);
    const ownerId = ownerSelect.value || (owners[0] && owners[0].ownerId);
    this._populateAccounts(ownerId);
    const linked = new Set(DanaTitipanOwnerMovementAPI.getActiveReallocations().map((m) => String(m.sourceTxId)));
    const eligibleExpenses = (D.transactions || []).filter((tx) => tx && tx.type === 'expense' && !linked.has(String(tx.id)) && DanaTitipanOwnerMovementAPI._selfAccount(accounts.find((a) => a && String(a.id) === String(tx.accountId))));
    this._eligibleExpenses = eligibleExpenses.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const search = el.querySelector('#titipanOwnerMovementSourceTxSearch');
    search.value = '';
    search.oninput = () => this._renderSourceTx();
    this._renderSourceTx();
    const active = (D.titipanBorrowings || []).filter((b) => b && (D.debts || []).some((d) => d && String(d.id) === String(b.debtId) && !d.lunas && Number(d.nilai) > 0));
    el.querySelector('#titipanOwnerMovementReversal').innerHTML = this._options(DanaTitipanOwnerMovementAPI.getActiveReallocations(), (m) => m.id, (m) => `${m.fromOwnerName} → ${m.toOwnerName} — ${typeof fmtFull === 'function' ? fmtFull(m.amount) : m.amount} — ${m.date}`);
    el.querySelector('#titipanOwnerMovementBorrow').innerHTML = this._options(active, (b) => b.id, (b) => `${b.ownerName} — sisa ${typeof fmtFull === 'function' ? fmtFull((D.debts || []).find(d => String(d.id) === String(b.debtId)).nilai) : b.amount}${DanaTitipanOwnerMovementAPI.getBorrowingSourceAccount(b) ? '' : ' — ⚠ rekening asal tidak tersedia'}`);
    const selfAccounts = accounts.filter((a) => DanaTitipanOwnerMovementAPI._selfAccount(a));
    const pay = el.querySelector('#titipanOwnerMovementPayAcc');
    pay.innerHTML = this._options(selfAccounts, (a) => a.id, (a) => a.name || a.id);
    // Default cicilan = rekening SELF dengan saldo terbesar (bukan sekadar yang pertama, yang bisa bersaldo negatif).
    if (typeof recalcAccBalance === 'function' && selfAccounts.length > 1) {
      let best = null; let bestBal = -Infinity;
      selfAccounts.forEach((a) => { const b = Number(recalcAccBalance(a.id)); if (Number.isFinite(b) && b > bestBal) { best = a; bestBal = b; } });
      if (best) pay.value = String(best.id);
    }
    el.querySelector('#titipanOwnerMovementDate').value = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
    el.querySelector('#titipanOwnerMovementAmount').value = '';
    el.querySelector('#titipanOwnerMovementNote').value = '';
    ownerSelect.onchange = () => this._populateAccounts(ownerSelect.value);
    this._syncMode();
    openModal(this._modalId);
    return true;
  },
  // Daftar transaksi sumber bisa ribuan baris: urut terbaru, dapat dicari, dan dibatasi 200 baris per tampilan.
  _renderSourceTx() {
    const el = document.getElementById(this._modalId);
    if (!el) return;
    const q = String(el.querySelector('#titipanOwnerMovementSourceTxSearch').value || '').trim().toLocaleLowerCase('id');
    const fmt = (n) => (typeof fmtFull === 'function' ? fmtFull(n) : n);
    const all = this._eligibleExpenses || [];
    const hit = q ? all.filter((tx) => `${tx.date || ''} ${tx.note || ''} ${tx.category || ''} ${tx.subcategory || ''} ${tx.amount} ${fmt(tx.amount)}`.toLocaleLowerCase('id').includes(q)) : all;
    const shown = hit.slice(0, 200);
    const sel = el.querySelector('#titipanOwnerMovementSourceTx');
    sel.innerHTML = shown.length
      ? this._options(shown, (tx) => tx.id, (tx) => `${tx.date || ''} — ${tx.note || tx.category || 'Pengeluaran'} — ${fmt(tx.amount)}`) + (hit.length > shown.length ? `<option value="" disabled>… ${hit.length - shown.length} lainnya, persempit pencarian</option>` : '')
      : '<option value="" disabled selected>Tidak ada transaksi yang cocok</option>';
  },
  _populateAccounts(ownerId) {
    const el = document.getElementById(this._modalId);
    if (!el) return;
    const accounts = D.accounts || [];
    const sources = accounts.filter((a) => DanaTitipanOwnerMovementAPI._exclusiveTitipanAccount(a, ownerId));
    const dests = accounts.filter((a) => DanaTitipanOwnerMovementAPI._selfAccount(a));
    el.querySelector('#titipanOwnerMovementSource').innerHTML = this._options(sources, (a) => a.id, (a) => a.name || a.id);
    el.querySelector('#titipanOwnerMovementDest').innerHTML = this._options(dests, (a) => a.id, (a) => a.name || a.id);
  },
  _syncMode() {
    const el = document.getElementById(this._modalId);
    if (!el) return;
    const mode = el.querySelector('#titipanOwnerMovementMode').value;
    const show = (id, yes) => { el.querySelector(id).style.display = yes ? '' : 'none'; };
    show('#titipanOwnerMovementSourceTxWrap', mode === 'REALLOCATION');
    show('#titipanOwnerMovementOwnerWrap', mode === 'REALLOCATION' || mode === 'BORROW');
    show('#titipanOwnerMovementSourceWrap', mode === 'BORROW');
    show('#titipanOwnerMovementDestWrap', mode === 'BORROW');
    show('#titipanOwnerMovementBorrowWrap', mode === 'REPAY');
    show('#titipanOwnerMovementReversalWrap', mode === 'REVERSE');
    show('#titipanOwnerMovementPayAccWrap', mode === 'REPAY');
  },
  // ---- Tombol "Pindah porsi" per pengeluaran (mis. pembayaran renovasi yang ditalangi dulu) ----
  _rp(n) { return typeof fmtFull === 'function' ? fmtFull(n) : 'Rp ' + n; },
  portionButtonHtml(txId, context) {
    if (typeof DanaTitipanOwnerMovementAPI === 'undefined' || txId == null || txId === '') return '';
    let st;
    try { st = DanaTitipanOwnerMovementAPI.getExpensePortionState(txId); } catch (_e) { void _e; return ''; }
    const args = escapeHtml(JSON.stringify([String(txId)]));
    if (st.state === 'eligible') {
      return `<div class="u-mt6"><button type="button" class="btn btn-ghost" style="width:100%;min-height:44px" data-action="DanaTitipanOwnerMovementUI.${context === 'tx' ? 'openForExpenseFromTx' : 'openForExpense'}" data-args="${args}">⇄ Pindah porsi dana investasi senilai ${escapeHtml(this._rp(st.amount))}</button><div class="u-fs11 u-t2 u-mt4">Pengeluaran ini sudah Anda bayar dulu. Tombol ini memindahkan porsi pemilik dana ke Anda sebesar nominal pengeluaran. Tidak membuat pengeluaran atau utang baru.</div></div>`;
    }
    if (st.state === 'moved') {
      return `<div class="u-mt6"><div class="u-fs12">✅ Porsi ${escapeHtml(this._rp(st.amount))} sudah dipindah${st.ownerName ? ' dari ' + escapeHtml(st.ownerName) : ''}.</div><button type="button" class="btn btn-ghost u-mt4" style="width:100%;min-height:44px" data-action="DanaTitipanOwnerMovementUI.reverseForExpense" data-args="${args}">↩ Batalkan pemindahan porsi</button></div>`;
    }
    return '';
  },
  _portionModalId: 'titipanPortionMoveModal',
  _portionEnsure() {
    let el = document.getElementById(this._portionModalId);
    if (el) return el;
    el = document.createElement('div');
    el.id = this._portionModalId;
    el.className = 'overlay';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="modal" style="max-height:90vh;overflow:auto"><div class="modal-handle"></div><div class="modal-title"><span>⇄ Pindah Porsi</span><button type="button" class="modal-close" id="titipanPortionClose" aria-label="Tutup">✕</button></div>
      <div id="titipanPortionInfo" class="u-fs12 u-t2 u-mb8"></div>
      <div class="fg"><label class="fl" for="titipanPortionOwner">Dari Dana Titipan milik</label><select class="fi" id="titipanPortionOwner" style="min-height:44px;font-size:16px"></select><div id="titipanPortionOwnerHint" class="u-fs11 u-t2 u-mt4"></div></div>
      <div class="fg"><label class="fl" for="titipanPortionAmount">Nominal dipindah (Rp)</label><input class="fi" id="titipanPortionAmount" type="number" min="1" step="1" inputmode="numeric" style="min-height:44px;font-size:16px"><div class="u-fs11 u-t2 u-mt4">Terisi sebesar pengeluaran. Kecilkan bila hanya sebagian.</div></div>
      <div class="fg"><label class="fl" for="titipanPortionDate">Tanggal</label><input class="fi" id="titipanPortionDate" type="date" style="min-height:44px;font-size:16px"></div>
      <div id="titipanPortionError" class="u-fs12 u-mb8" style="color:var(--danger);display:none"></div>
      <button type="button" class="btn btn-primary btn-full" id="titipanPortionSave" style="min-height:44px">Pindahkan porsi ke saya</button>
      <div class="u-fs11 u-t2 u-mt8">Hanya memindahkan porsi pemilik. Tidak membuat pengeluaran, utang, atau mengubah saldo akun. Bisa dibatalkan.</div></div>`;
    document.body.appendChild(el);
    el.querySelector('#titipanPortionClose').addEventListener('click', () => closeModal(this._portionModalId));
    el.querySelector('#titipanPortionOwner').addEventListener('change', () => this._portionHint());
    el.querySelector('#titipanPortionAmount').addEventListener('input', () => this._portionHint());
    el.querySelector('#titipanPortionSave').addEventListener('click', () => this._portionSave());
    return el;
  },
  _portionOwners() {
    const balances = DanaTitipanOwnerMovementAPI.getOwnerBalances();
    return DanaTitipanPortfolioAPI.listExistingOwners()
      .filter((o) => o && String(o.ownerId) !== 'SELF')
      .map((o) => ({ ownerId: String(o.ownerId), name: o.ownerName || o.name || String(o.ownerId), balance: Math.max(0, Math.round(Number(balances[String(o.ownerId)]) || 0)) }));
  },
  _portionHint() {
    const el = document.getElementById(this._portionModalId);
    if (!el) return;
    const sel = el.querySelector('#titipanPortionOwner');
    const hint = el.querySelector('#titipanPortionOwnerHint');
    const err = el.querySelector('#titipanPortionError');
    const owner = (this._portionState && this._portionState.owners || []).find((o) => o.ownerId === sel.value);
    const amount = Math.round(Number(el.querySelector('#titipanPortionAmount').value) || 0);
    err.style.display = 'none';
    if (!owner) { hint.textContent = 'Pilih pemilik dana.'; return; }
    const after = owner.balance - amount;
    hint.textContent = 'Porsi ' + owner.name + ' sekarang ' + this._rp(owner.balance) + (amount > 0 && after >= 0 ? ' → ' + this._rp(after) + ' setelah dipindah' : '');
    if (amount > owner.balance) { err.textContent = 'Nominal melebihi sisa porsi ' + owner.name + ' (' + this._rp(owner.balance) + ').'; err.style.display = ''; }
  },
  // Daftar pengingat di halaman Dana Titipan: pembayaran renovasi yang sudah Anda bayar dulu tetapi porsinya belum dipindah.
  pendingListHtml(limit) {
    if (typeof DanaTitipanOwnerMovementAPI === 'undefined' || !Array.isArray(D && D.transactions)) return '';
    const rows = [];
    const sorted = D.transactions.filter((t) => t && t.type === 'expense' && t.renovProjectLinkId != null).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    for (const t of sorted) {
      let st;
      try { st = DanaTitipanOwnerMovementAPI.getExpensePortionState(t.id); } catch (_e) { void _e; continue; }
      if (st.state === 'eligible') rows.push(st);
    }
    if (!rows.length) return '';
    const cap = Math.max(1, Number(limit) || 10);
    const items = rows.slice(0, cap).map((st) => `<div class="u-flex u-jcsb u-aic u-gap8 u-py4"><div class="u-fs12" style="min-width:0">${escapeHtml(String(st.tx.note || st.tx.category || 'Pengeluaran'))}<div class="u-fs11 u-t2">${escapeHtml(String(st.tx.date || ''))} · ${escapeHtml(this._rp(st.amount))}</div></div><button type="button" class="btn btn-ghost btn-sm" style="min-height:44px;white-space:nowrap" data-action="DanaTitipanOwnerMovementUI.openForExpense" data-args="${escapeHtml(JSON.stringify([String(st.tx.id)]))}">⇄ Pindah porsi</button></div>`).join('');
    return `<details class="u-mb8"><summary class="u-fs12 u-fw700" style="min-height:44px;display:flex;align-items:center">⇄ ${rows.length} pembayaran renovasi belum dipindah porsinya</summary>${items}${rows.length > cap ? `<div class="u-fs11 u-t2 u-mt4">… ${rows.length - cap} lainnya, buka dari detail pembayaran renovasi.</div>` : ''}</details>`;
  },
  openForExpense(txId, onSaved) {
    if (typeof _financeMutationBlockedByStaleState === 'function' && _financeMutationBlockedByStaleState()) return false;
    const st = DanaTitipanOwnerMovementAPI.getExpensePortionState(txId);
    if (st.state !== 'eligible') { toast('⚠️ Tidak bisa pindah porsi: ' + this._errorText(st.code)); return false; }
    const owners = this._portionOwners();
    if (!owners.length) { toast('⚠️ Belum ada pemilik Dana Titipan. Tambahkan dulu di Dana Titipan.'); return false; }
    const el = this._portionEnsure();
    this._portionState = { txId: String(st.tx.id), owners, amount: st.amount, onSaved: typeof onSaved === 'function' ? onSaved : null, tx: st.tx };
    el.querySelector('#titipanPortionInfo').textContent = (st.tx.note || st.tx.category || 'Pengeluaran') + ' · ' + (st.tx.date || '') + ' · ' + this._rp(st.amount) + ' (sudah Anda bayar dulu)';
    const sel = el.querySelector('#titipanPortionOwner');
    // Pemilik tersinkron dari Dana Titipan. Bila hanya satu yang porsinya cukup, langsung dipilih; selain itu pengguna memilih.
    const enough = owners.filter((o) => o.balance >= st.amount);
    const preset = owners.length === 1 ? owners[0] : (enough.length === 1 ? enough[0] : null);
    sel.innerHTML = (preset ? '' : '<option value="">— Pilih pemilik —</option>') + this._options(owners, (o) => o.ownerId, (o) => o.name + ' — porsi ' + this._rp(o.balance));
    sel.value = preset ? preset.ownerId : '';
    el.querySelector('#titipanPortionAmount').value = String(st.amount);
    el.querySelector('#titipanPortionDate').value = String(st.tx.date || '').slice(0, 10) || (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10));
    this._portionHint();
    openModal(this._portionModalId);
    return true;
  },
  _portionSave() {
    const el = document.getElementById(this._portionModalId);
    const ps = this._portionState;
    if (!el || !ps) return false;
    const err = el.querySelector('#titipanPortionError');
    const ownerId = el.querySelector('#titipanPortionOwner').value;
    if (!ownerId) { err.textContent = 'Pilih pemilik dana dulu.'; err.style.display = ''; return false; }
    const result = DanaTitipanOwnerMovementAPI.recordReallocation({ sourceTxId: ps.txId, fromOwnerId: ownerId, toOwnerId: 'SELF', amount: Number(el.querySelector('#titipanPortionAmount').value), date: el.querySelector('#titipanPortionDate').value, note: ('Pindah porsi: ' + (ps.tx.note || ps.tx.category || 'Pengeluaran')).slice(0, 240) });
    if (!result || result.ok !== true) { err.textContent = 'Tidak tersimpan: ' + this._errorText(result && result.code); err.style.display = ''; return false; }
    closeModal(this._portionModalId);
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
    if (typeof refreshAfterMutation === 'function') refreshAfterMutation({ dashboard: true, finance: true });
    if (typeof Debt !== 'undefined' && Debt && typeof Debt.renderList === 'function') Debt.renderList();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    const cb = ps.onSaved || (() => { if (typeof RenovModalUI !== 'undefined' && RenovModalUI && typeof RenovModalUI._refresh === 'function') RenovModalUI._refresh(); });
    try { cb(); } catch (_e) { void _e; }
    toast('✅ Porsi ' + this._rp(Number(result.record && result.record.amount) || 0) + ' dipindah dari ' + ((result.record && result.record.fromOwnerName) || 'pemilik') + ' ke Anda');
    this._portionState = null;
    return true;
  },
  openForExpenseFromTx(txId) {
    return this.openForExpense(txId, () => {
      try { if (typeof closeModal === 'function') closeModal('txModal'); } catch (_e) { void _e; }
      try { if (typeof RenovModalUI !== 'undefined' && RenovModalUI && typeof RenovModalUI._refresh === 'function') RenovModalUI._refresh(); } catch (_e) { void _e; }
    });
  },
  async reverseForExpense(txId) {
    const st = DanaTitipanOwnerMovementAPI.getExpensePortionState(txId);
    if (st.state !== 'moved') { toast('⚠️ Tidak ada pemindahan porsi aktif untuk pengeluaran ini'); return false; }
    const ok = typeof askConfirm === 'function'
      ? await askConfirm('Batalkan pemindahan porsi ' + this._rp(st.amount) + '? Porsi pemilik dana dikembalikan. Kas dan pengeluaran tidak berubah.', { title: 'Batalkan Pemindahan Porsi', okText: 'Ya, Batalkan' })
      : true;
    if (!ok) return false;
    const date = typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10);
    const result = DanaTitipanOwnerMovementAPI.reverseReallocation({ movementId: st.movementId, date, note: 'Pembatalan pindah porsi' });
    if (!result || result.ok !== true) { toast('⚠️ Tidak tersimpan: ' + this._errorText(result && result.code)); return false; }
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
    if (typeof refreshAfterMutation === 'function') refreshAfterMutation({ dashboard: true, finance: true });
    try { if (typeof RenovModalUI !== 'undefined' && RenovModalUI && typeof RenovModalUI._refresh === 'function') RenovModalUI._refresh(); } catch (_e) { void _e; }
    toast('✅ Pemindahan porsi dibatalkan');
    return true;
  },
  _ERRORS: {
    SOURCE_EXPENSE_REQUIRED: 'pilih transaksi pengeluaran sumber',
    SOURCE_EXPENSE_NOT_SELF_PAID: 'transaksi sumber harus dibayar dari rekening SELF',
    SOURCE_EXPENSE_ALREADY_REALLOCATED: 'transaksi sumber sudah pernah direalokasi',
    SOURCE_EXPENSE_ALREADY_TRACKED: 'pengeluaran ini sudah tercatat sebagai talangan/investasi proyek; ubah lewat Perlakuan dana',
    INSUFFICIENT_SOURCE_CASH: 'saldo rekening sumber tidak cukup',
    INSUFFICIENT_SELF_CASH: 'saldo rekening SELF tidak cukup, pilih rekening lain',
    INSUFFICIENT_OWNER_ALLOCATION: 'sisa alokasi pemilik tidak cukup',
    INVALID_AMOUNT: 'nominal tidak valid atau melebihi sisa',
    INVALID_DATE: 'tanggal tidak valid',
    DATE_REQUIRED: 'tanggal wajib diisi',
    INVALID_ACCOUNTS: 'rekening tidak valid',
    SAME_OWNER: 'pemilik asal dan tujuan sama',
    UNKNOWN_OWNER: 'pemilik tidak dikenal',
    DESTINATION_NOT_SELF_ACCOUNT: 'rekening tujuan harus rekening SELF',
    REPAYMENT_ACCOUNT_NOT_SELF: 'rekening cicilan harus rekening SELF',
    BORROWING_SOURCE_ACCOUNT_UNAVAILABLE: 'rekening titipan asal pinjaman sudah tidak tersedia; selesaikan dulu (pulihkan rekening atau koreksi manual), uang tidak dialihkan otomatis',
    REPAYMENT_ACCOUNT_SAME_AS_SOURCE: 'rekening cicilan tidak boleh sama dengan rekening titipan asal',
    SOURCE_NOT_EXCLUSIVE_OWNER_ACCOUNT: 'rekening sumber harus rekening khusus pemilik',
    BORROWING_NOT_ACTIVE: 'pinjaman tidak aktif atau sudah lunas',
    REALLOCATION_NOT_ACTIVE: 'realokasi tidak aktif',
    STALE_CROSS_TAB: 'data berubah di tab lain, muat ulang halaman',
    PERSISTENCE_FAILED: 'penyimpanan gagal',
    ATOMIC_MUTATION_FAILED: 'perubahan dibatalkan karena kesalahan data',
    REPAYMENT_CATEGORY_UNAVAILABLE: 'kategori pengeluaran Utang tidak tersedia',
  },
  _errorText(code) {
    if (!code) return 'periksa data dan rekening';
    return (this._ERRORS && this._ERRORS[code]) || String(code);
  },
  save() {
    const el = document.getElementById(this._modalId);
    if (!el) return false;
    const mode = el.querySelector('#titipanOwnerMovementMode').value;
    const amount = Number(el.querySelector('#titipanOwnerMovementAmount').value);
    const date = el.querySelector('#titipanOwnerMovementDate').value;
    const note = el.querySelector('#titipanOwnerMovementNote').value;
    let result;
    if (mode === 'REALLOCATION') result = DanaTitipanOwnerMovementAPI.recordReallocation({ sourceTxId: el.querySelector('#titipanOwnerMovementSourceTx').value, fromOwnerId: el.querySelector('#titipanOwnerMovementOwner').value, toOwnerId: 'SELF', amount, date, note });
    else if (mode === 'BORROW') result = DanaTitipanOwnerMovementAPI.recordBorrowingTransfer({ ownerId: el.querySelector('#titipanOwnerMovementOwner').value, sourceAccountId: el.querySelector('#titipanOwnerMovementSource').value, destAccountId: el.querySelector('#titipanOwnerMovementDest').value, amount, date, note });
    else if (mode === 'REPAY') result = DanaTitipanOwnerMovementAPI.recordBorrowingRepayment({ borrowingId: el.querySelector('#titipanOwnerMovementBorrow').value, accountId: el.querySelector('#titipanOwnerMovementPayAcc').value, amount, date, note });
    else result = DanaTitipanOwnerMovementAPI.reverseReallocation({ movementId: el.querySelector('#titipanOwnerMovementReversal').value, date, note });
    if (!result || result.ok !== true) { toast('⚠️ Tidak tersimpan: ' + this._errorText(result && result.code)); return false; }
    closeModal(this._modalId);
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
    if (typeof refreshAfterMutation === 'function') refreshAfterMutation({ dashboard: true, finance: true });
    if (typeof Debt !== 'undefined' && Debt && typeof Debt.renderList === 'function') Debt.renderList();
    if (typeof renderBillList === 'function') renderBillList();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    toast('✅ Perubahan Dana Titipan tersimpan');
    if (typeof this._afterSave === 'function') { const cb = this._afterSave; this._afterSave = null; try { cb(); } catch (_cbError) { void _cbError; } }
    return true;
  }
};
if (typeof window !== 'undefined') window.DanaTitipanOwnerMovementUI = DanaTitipanOwnerMovementUI;
if (typeof module !== 'undefined' && module.exports) module.exports = DanaTitipanOwnerMovementUI;
