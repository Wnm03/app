// titipan-expense-ui.js — Sesi 521 (S521-B2, UI ONLY, DESIGN-S520-DANA-
// TITIPAN-UI-MULTIOWNER.md, baseline v1251/S519 + S521-A/S521-B1).
//
// Scope: SATU-SATUNYA hal baru di sesi ini adalah `TitipanExpenseUI` —
// controller DOM tipis buat modal `titipanExpenseModal` (HTML-nya SUDAH
// dibuat S521-B1 di modules/shared/modals.js, TIDAK disentuh lagi di sini
// selain menambah oninput/onblur pada 1 field Jumlah supaya nyambung ke
// controller ini — lihat catatan di bawah). TIDAK ada perubahan ke
// `TitipanExpenseFlow` (titipan-expense-flow.js, S521-A) ATAU primitive
// S519 (`applyTxTitipanLinkageOnSave()`/`maybeCreateTitipanTalanganPiutang()`/
// `delTx()` dst) — file ini MURNI baca form -> panggil
// `TitipanExpenseFlow.validate()`/`submit()` yang sudah ada & teruji.
//
// Pola mengikuti UI serupa yang sudah ada di repo ini:
//   - Draft-array + render-ulang-list (bukan querySelectorAll) — pola SAMA
//     PERSIS `Aset._renderOwnersList()`/`addOwnerRow()`/`onOwnerPorsiInput()`
//     (modules/asset/aset.js) & `InvestmentUI` owners modal: tiap baris
//     checkbox/porsi punya index eksplisit lewat inline
//     oninput="TitipanExpenseUI.xxx(i,this.value)", BUKAN class selector +
//     querySelectorAll (lebih gampang dites tanpa perlu DOM stub stateful
//     penuh, & konsisten sama codebase).
//   - save() dibungkus `withSaveGuardAsync('titipanExpense',
//     'titipanExpenseModal', fn)` — pola sama `Piutang.save()`/dst — SEBAGAI
//     TAMBAHAN thd guard `_submitting` yang sudah ada di dalam
//     `TitipanExpenseFlow.submit()` sendiri (S521-A §17); dua lapis guard
//     ini tidak saling menduplikasi logic, cuma menutup 2 sumber re-entrant
//     berbeda (klik ganda di DOM vs pemanggilan langsung submit()).
//
// Field HTML yang dipakai (SEMUA sudah ada di titipanExpenseModal, S521-B1
// kecuali titipanExpenseAcc -- lihat catatan wiring §2 di bawah; toggle
// "Arah Dana" titipanExpenseDirToggle/Biasa/Piutang/Utang ditambah S714,
// MENGGANTIKAN checkbox lama `titipanExpenseTalangan` yang sudah dihapus
// dari template -- lihat `_direction`/`setDirection()` di bawah):
//   titipanExpenseAmt, titipanExpenseAmtPreview, titipanExpenseAcc,
//   titipanExpenseOwnersList, titipanExpenseSplitPreview,
//   titipanExpenseDirToggle/DirBiasa/DirPiutang/DirUtang, titipanExpenseNote,
//   titipanExpenseDate, titipanExpensePortfolioInfo, titipanExpenseSaveBtn,
//   titipanExpenseDelBtn.
//
// Keputusan wiring (didokumentasikan eksplisit, BUKAN scope creep diam2):
//   1. Field "Kategori / Keterangan" (titipanExpenseNote) dipakai sbg
//      `category` (fallback 'Dana Titipan' kalau kosong) SEKALIGUS `note`
//      transaksi -- modal ini sengaja 1 field bebas teks (bukan dropdown
//      kategori txModal), sesuai Design Lock §18 ("mengikuti
//      kategori/metadata transaksi existing yang sesuai" -- expense biasa
//      tetap punya field category string, cuma sumbernya di sini 1 field
//      gabungan, bukan 2 field terpisah).
//   2. REVISI (audit "Pemilik Sumber Potongan" tidak muncul/tidak sync):
//      modal ini SEKARANG punya selector Akun (`#titipanExpenseAcc`,
//      modals.js), diisi & direset ke akun pertama tiap open() -- pola
//      SAMA PERSIS `billAcc` (tagihan-kalender.js). Sebelumnya accountId
//      selalu hardcode ke `D.accounts[0].id` tanpa field, jadi tidak ada
//      cara ganti akun & tidak pernah ada `#txAcc`-equivalent buat memicu
//      dropdown "Pemilik Sumber Potongan" muncul di layar ini -- fallback
//      ke akun pertama tetap dipertahankan hanya untuk elemen yang belum
//      sempat terisi (0 regresi kasus lama).
//   3. `titipanExpenseAmt` (S521-B1) belum py oninput/onblur -- ditambah 1
//      baris di modals.js sesi ini (oninput=preview jumlah+split,
//      onblur=evalAmtExpr sama seperti field jumlah lain di app) supaya
//      preview real-time & ekspresi kalkulator ("1.500.000+250.000")
//      benar2 jalan -- TANPA mengubah bagian modal lain (struktur/field
//      lain titipanExpenseModal PERSIS punya S521-B1).
//   4. Tombol Hapus (`titipanExpenseDelBtn`) SELALU disembunyikan --
//      modal ini murni "catat baru" (submit() SELALU membuat transaksi
//      baru, tidak ada mode edit), DELETE tetap satu2nya lewat `delTx()`
//      dari Riwayat Transaksi Keuangan (Design Lock §14). deleteFromModal()
//      cuma diisi supaya data-action tidak error kalau tak sengaja ke-klik.

const TitipanExpenseUI = {

  // _draft — array {ownerId, ownerName, selected, porsi} hasil
  // DanaTitipanPortfolioAPI.listExistingOwners() saat open(). Index di
  // draft ini yang dipakai sbg argumen inline (toggleOwner(i,...)/
  // onPorsiInput(i,...)) -- BUKAN ownerId langsung -- supaya render ulang
  // list tetap murah (tidak perlu re-fetch listExistingOwners() tiap
  // ketik) & konsisten sama pola Aset._ownersDraft.
  _draft: [],

  // _splitMode — 'manual' (DEFAULT, porsi diisi manual per baris — ini
  // perilaku ORIGINAL sebelum sesi ini, dipertahankan sbg default supaya
  // TIDAK mengubah behavior lama tanpa aksi eksplisit user) atau 'rata'
  // (porsi dibagi rata otomatis tiap owner tercentang berubah). Murni
  // state UI di memori, TIDAK pernah ditulis ke D — reset ke 'manual'
  // tiap open(). Dropdown pemilihan HANYA muncul kalau >1 owner
  // tercentang (selaras Design Lock §7 single-owner: porsi tidak relevan).
  _splitMode: 'manual',

  // _direction — S714 (lanjutan rencana "arah dana eksplisit Piutang vs
  // Utang", menggantikan checkbox lama `titipanExpenseTalangan` dgn toggle
  // 3-arah "Arah Dana" Biasa/Piutang/Utang di titipanExpenseModal, lihat
  // modals.js `#titipanExpenseDirToggle`). 'biasa' (DEFAULT) = pengeluaran
  // dana titipan biasa (0 talangan/pinjaman); 'piutang' = talangan (pola
  // SAMA PERSIS perilaku checkbox lama, `tx.titipanTalangan=true`);
  // 'utang' = pinjam dari dana titipan owner ini (`tx.titipanPinjamUtang
  // =true`, S714 Sesi 1-3, piutang-utang.js). Murni state UI di memori,
  // TIDAK pernah ditulis ke D -- reset ke 'biasa' tiap open() (0 nyangkut
  // dari sesi buka-modal sebelumnya).
  _direction: 'biasa',

  // setDirection(mode) — setter murni utk `_direction` + toggle class
  // "active" 3 tombol pm-btn (pola SAMA PERSIS setPayMethod()/setTxType()
  // di file lain), dipanggil dari data-action="TitipanExpenseUI.
  // setDirection" (modals.js). Mode di luar 3 pilihan diabaikan (fallback
  // 'biasa', 0 state tak dikenal tersimpan).
  setDirection(mode) {
    this._direction = (mode === 'piutang' || mode === 'utang') ? mode : 'biasa';
    const map = { biasa: 'titipanExpenseDirBiasa', piutang: 'titipanExpenseDirPiutang', utang: 'titipanExpenseDirUtang' };
    Object.keys(map).forEach((key) => {
      const el = document.getElementById(map[key]);
      if (el) el.className = 'pm-btn' + (key === this._direction ? ' active' : '');
    });
    this._refreshDirectionWarning();
  },

  // S3188 — _directionWarning(): teks peringatan bila arah "Utang (lama)" dipilih
  // pada akun SELF murni, selain itu ''. PURE (hanya membaca D lewat
  // TitipanExpenseFlow), dipakai _refreshDirectionWarning() dan bisa dites tanpa DOM.
  _directionWarning() {
    if (this._direction !== 'utang') return '';
    if (typeof TitipanExpenseFlow === 'undefined' || typeof TitipanExpenseFlow.checkPinjamUtangAccount !== 'function') return '';
    const accEl = document.getElementById('titipanExpenseAcc');
    const chk = TitipanExpenseFlow.checkPinjamUtangAccount(accEl ? accEl.value : '');
    return chk.ok ? '' : chk.reason;
  },

  // S3188 — _refreshDirectionWarning(): tampilkan/sembunyikan #titipanExpenseDirWarn.
  _refreshDirectionWarning() {
    const el = document.getElementById('titipanExpenseDirWarn');
    if (!el) return;
    const msg = this._directionWarning();
    el.textContent = msg;
    el.style.display = msg ? '' : 'none';
  },

  // open(presetAmount) — reset seluruh form + isi daftar owner dari
  // DanaTitipanPortfolioAPI.listExistingOwners() (Design Lock §6: HANYA
  // owner existing, tidak bisa bikin baru di sini). 0 tulis ke D.
  //
  // presetAmount (opsional, S709 — tombol "📤 Catat Dana Keluar" di baris
  // "Total Estimasi Belum Teralokasi", dana-titipan-portfolio-render.js):
  // kalau diisi angka > 0, field Jumlah langsung terisi nilai itu (user
  // tinggal cek/edit, tidak perlu ngitung ulang manual). TIDAK mengubah
  // apa pun di flow submit/talangan yang sudah ada -- murni prefill 1
  // field, checkbox "Talangan (jadi piutang, akan ditagih balik)" TETAP
  // pilihan manual user (dana keluar ini bisa jadi pinjaman/piutang KALAU
  // dicentang, atau transaksi pengeluaran biasa kalau tidak -- 2 tujuan
  // yang diminta user sama2 sudah dilayani mekanisme talangan yang ada,
  // 0 field/flow baru). Dipanggil TANPA argumen di semua pemanggilan lama
  // (tombol "💸 Catat Pengeluaran Dana Titipan" di atas daftar owner) --
  // 0 regresi, presetAmount undefined -> perilaku identik sebelum sesi ini.
  open(presetAmount) {
    if (typeof TitipanExpenseFlow === 'undefined' || typeof DanaTitipanPortfolioAPI === 'undefined') {
      if (typeof toast === 'function') toast('⚠️ Fitur pengeluaran dana titipan belum siap dimuat');
      return;
    }
    const allOwners = (typeof DanaTitipanPortfolioAPI.listExistingOwners === 'function')
      ? (DanaTitipanPortfolioAPI.listExistingOwners() || []) : [];
    // S2893: hanya pemilik dengan kartu Dana Titipan nyata (aturan S2852); build() gagal -> daftar penuh.
    const active = this._activeOwnerIds();
    const owners = active ? allOwners.filter((o) => o && active.has(String(o.ownerId))) : allOwners;
    this._draft = owners.map((o) => ({ ownerId: o.ownerId, ownerName: o.ownerName, selected: owners.length === 1, porsi: null }));
    this._accTouched = false; this._showAccAutoHint(null);
    this._splitMode = 'manual';
    this._renderOwnersList();

    const amtEl = document.getElementById('titipanExpenseAmt');
    const hasPreset = typeof presetAmount === 'number' && isFinite(presetAmount) && presetAmount > 0;
    if (amtEl) amtEl.value = hasPreset ? String(Math.round(presetAmount)) : '';
    if (typeof updateAmtPreview === 'function') updateAmtPreview('titipanExpenseAmt', 'titipanExpenseAmtPreview');
    // FIX (audit "Pemilik Sumber Potongan" tidak muncul/tidak sync): modal
    // ini sebelumnya TIDAK punya field Akun sama sekali (accountId hardcode
    // ke D.accounts[0] di save()) -- sekarang diisi & direset ke akun
    // pertama tiap open(), pola SAMA PERSIS billAcc (tagihan-kalender.js).
    const accEl = document.getElementById('titipanExpenseAcc');
    if (accEl && typeof D !== 'undefined' && D && Array.isArray(D.accounts)) {
      accEl.innerHTML = D.accounts.map((a) => `<option value="${escapeHtml(a.id)}">${a.emoji || ''} ${escapeHtml(a.name)}</option>`).join('');
      accEl.value = D.accounts[0] ? D.accounts[0].id : '';
      if (!accEl._titipanPickBound && typeof accEl.addEventListener === 'function') {
        accEl._titipanPickBound = true;
        accEl.addEventListener('change', () => TitipanExpenseUI.onAccountPick());
      }
    }
    this._syncAccountToOwner();
    this._updateSplitPreview();
    this.setDirection('biasa');
    const noteEl = document.getElementById('titipanExpenseNote');
    if (noteEl) noteEl.value = '';
    const dateEl = document.getElementById('titipanExpenseDate');
    if (dateEl) dateEl.value = (typeof todayStr === 'function') ? todayStr() : '';
    const previewEl = document.getElementById('titipanExpenseSplitPreview');
    if (previewEl) previewEl.innerHTML = '';
    const infoEl = document.getElementById('titipanExpensePortfolioInfo');
    if (infoEl) infoEl.innerHTML = owners.length ? '' : '';
    const delBtn = document.getElementById('titipanExpenseDelBtn');
    if (delBtn) delBtn.style.display = 'none';

    if (typeof openModal === 'function') openModal('titipanExpenseModal');
  },

  // _renderOwnersList() — render ulang #titipanExpenseOwnersList dari
  // _draft. Kolom porsi (%) HANYA muncul kalau >1 owner tercentang
  // (Design Lock §7 single-owner: porsi tidak relevan). Dipanggil tiap
  // ada perubahan centang (bukan tiap ketik porsi, supaya fokus input
  // porsi tidak hilang -- pola sama Aset._renderOwnersList()).
  _renderOwnersList() {
    const listBox = document.getElementById('titipanExpenseOwnersList');
    if (!listBox) return;
    if (!this._draft.length) {
      listBox.innerHTML = '<div class="empty"><div class="empty-text">Belum ada owner Dana Titipan. Catat Pokok Dana Titipan dulu.</div></div>';
      return;
    }
    const selectedCount = this._draft.filter((o) => o.selected).length;
    // splitModeBox — dropdown pilih cara bagi porsi, HANYA muncul kalau
    // >1 owner tercentang. 'rata' (default) = porsi dihitung otomatis rata
    // & field porsi jadi read-only (angka ditampilkan sbg teks); 'manual'
    // = balik ke perilaku lama (field angka bisa diedit bebas per baris).
    const splitModeBox = (selectedCount > 1)
      ? `<div style="display:flex;align-items:center;gap:8px;padding:2px 0 10px">
          <span style="font-size:12px;color:var(--text2)">Bagi porsi:</span>
          <select class="fs" style="width:auto;padding:6px 10px;font-size:12px" data-onchange="TitipanExpenseUI.onSplitModeChange" data-onchange-args='["$value"]'>
            <option value="rata"${this._splitMode === 'rata' ? ' selected' : ''}>⚖️ Rata Otomatis</option>
            <option value="manual"${this._splitMode !== 'rata' ? ' selected' : ''}>✍️ Manual (%)</option>
          </select>
        </div>`
      : '';
    listBox.innerHTML = splitModeBox + this._draft.map((o, i) => {
      let porsiField = '';
      if (selectedCount > 1 && o.selected) {
        porsiField = (this._splitMode === 'manual')
          ? `<input type="number" class="fi" id="titipanExpenseOwnerPorsi${i}" style="width:70px" placeholder="%" inputmode="decimal" value="${o.porsi !== null && o.porsi !== undefined ? o.porsi : ''}" data-oninput="TitipanExpenseUI.onPorsiInput" data-oninput-args='[${i},"$value"]'>`
          : `<span style="width:70px;text-align:right;font-size:12px;color:var(--text2)">${o.porsi !== null && o.porsi !== undefined ? o.porsi : ''}%</span>`;
      }
      let nominalField = '';
      if (selectedCount > 1 && o.selected) {
        const amt = this._readAmount();
        const nomVal = (amt > 0 && o.porsi !== null && o.porsi !== undefined && isFinite(o.porsi)) ? Math.round(amt * o.porsi / 100) : '';
        nominalField = (this._splitMode === 'manual')
          ? `<input type="text" class="fi" id="titipanExpenseOwnerNominal${i}" style="width:104px" placeholder="Rp" inputmode="decimal" value="${nomVal}" data-oninput="TitipanExpenseUI.onNominalInput" data-oninput-args='[${i},"$value"]'>`
          : `<span id="titipanExpenseOwnerNominal${i}" style="width:104px;text-align:right;font-size:12px;color:var(--text2)">${nomVal === '' ? '' : (typeof fmt === 'function' ? fmt(nomVal) : nomVal)}</span>`;
      }
      return `<label style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
        <input type="checkbox" style="width:16px;height:16px" ${o.selected ? 'checked' : ''} data-onchange="TitipanExpenseUI.toggleOwner" data-onchange-args='[${i},"$checked"]'>
        <span style="flex:1;font-size:13px">${escapeHtml(o.ownerName)}</span>
        ${porsiField}
        ${nominalField}
      </label>`;
    }).join('');
  },

  // onSplitModeChange(mode) — ganti _splitMode ('rata'/'manual'). Pindah ke
  // 'rata' langsung menghitung ulang porsi rata utk seluruh owner
  // tercentang saat ini (menimpa nilai manual sebelumnya, sesuai namanya);
  // pindah ke 'manual' TIDAK mengubah angka porsi yang sudah ada (biar
  // user tinggal lanjut edit dari hasil rata terakhir kalau mau).
  onSplitModeChange(mode) {
    this._splitMode = (mode === 'manual') ? 'manual' : 'rata';
    if (this._splitMode === 'rata') this._autoFillEqualPorsi();
    this._renderOwnersList();
    this._updateSplitPreview();
  },

  // _autoFillEqualPorsi() — bagi 100% rata ke seluruh owner tercentang di
  // _draft (murni in-memory, 0 tulis ke D). Sisa pembulatan (kalau 100/n
  // tidak bulat 2 desimal) dibebankan ke owner TERAKHIR yang tercentang,
  // pola sama residual-ke-baris-terakhir yang dipakai
  // TitipanExpenseFlow.computeSplitRows() -- supaya total SELALU persis
  // 100 (lolos MultiOwnerEngine.validateOwners(), bukan cuma "mendekati").
  _autoFillEqualPorsi() {
    const selected = this._draft.filter((o) => o.selected);
    const n = selected.length;
    if (n < 2) return;
    const base = Math.floor((100 / n) * 100) / 100;
    let assigned = 0;
    selected.forEach((o, idx) => {
      if (idx === n - 1) {
        o.porsi = Math.round((100 - assigned) * 100) / 100;
      } else {
        o.porsi = base;
        assigned += base;
      }
    });
  },

  // S2893 — _activeOwnerIds(): id pemilik yang punya kartu Dana Titipan nyata (aturan SAMA dgn dropdown talangan tagihan, S2852:
  // DanaTitipanPortfolioAPI.build().owners). null = build() tak tersedia/gagal -> daftar penuh (perilaku lama).
  _activeOwnerIds() {
    try {
      if (typeof DanaTitipanPortfolioAPI === 'undefined' || !DanaTitipanPortfolioAPI || typeof DanaTitipanPortfolioAPI.build !== 'function') return null;
      const r = DanaTitipanPortfolioAPI.build();
      if (!r || !Array.isArray(r.owners)) return null;
      return new Set(r.owners.filter((o) => o && o.ownerId != null).map((o) => String(o.ownerId)));
    } catch (_e) { void _e; return null; }
  },

  // S2893 — _accountForOwner(ownerId): akun pertama yang dimiliki pemilik tsb (resolveOwnerDefaultForAccount, aturan pemeriksa).
  // Akun yang HANYA milik pemilik itu didahulukan. null kalau tak ada.
  _accountForOwner(ownerId) {
    try {
      if (typeof resolveOwnerDefaultForAccount !== 'function' || typeof D === 'undefined' || !D || !Array.isArray(D.accounts)) return null;
      let any = null;
      for (const a of D.accounts) {
        const r = resolveOwnerDefaultForAccount(a.id);
        if (!r || !r.ok || !Array.isArray(r.owners)) continue;
        if (!r.owners.some((x) => String(x && x.ownerId) === String(ownerId))) continue;
        if (r.owners.length === 1) return a.id;
        if (any === null) any = a.id;
      }
      return any;
    } catch (_e) { void _e; return null; }
  },

  // S2893 — _syncAccountToOwner(): akun pindah ke akun milik pemilik terpilih (hanya bila tepat 1 pemilik tercentang dan akun
  // belum dipilih manual oleh pengguna). Tak ada akun milik -> akun dibiarkan.
  _syncAccountToOwner() {
    if (this._accTouched) return;
    const sel = this._draft.filter((o) => o.selected);
    if (sel.length !== 1) return;
    const accEl = document.getElementById('titipanExpenseAcc');
    if (!accEl) return;
    const acc = this._accountForOwner(sel[0].ownerId);
    const before = accEl.value;
    if (acc != null) accEl.value = String(acc);
    this._showAccAutoHint(acc != null && String(acc) !== String(before) ? accEl : null);
    this._refreshDirectionWarning();
  },

  // S3360 — petunjuk satu baris: akun berpindah otomatis mengikuti pemilik (aturan S2893) supaya tidak terasa "berubah sendiri".
  // Elemen #titipanExpenseAccAutoHint ada di template modal; disembunyikan bila akun tidak berpindah / dipilih manual.
  _showAccAutoHint(accEl) {
    try {
      const h = document.getElementById('titipanExpenseAccAutoHint');
      if (!h) return;
      if (!accEl) { h.style.display = 'none'; return; }
      const opt = accEl.options && accEl.selectedIndex >= 0 ? accEl.options[accEl.selectedIndex] : null;
      const nm = opt && opt.text ? opt.text : 'akun pemilik';
      h.textContent = 'Akun otomatis dipindah ke ' + nm + ' (akun milik pemilik yang dicentang). Ubah manual kalau perlu.';
      h.style.display = '';
    } catch (_e) { void _e; }
  },

  // S2893 — onAccountPick(): pengguna memilih akun sendiri -> jangan ditimpa lagi.
  onAccountPick() { this._accTouched = true; this._showAccAutoHint(null); this._refreshDirectionWarning(); },

  // toggleOwner(i, checked) — murni ubah draft di memori + render ulang
  // list (supaya kolom porsi muncul/hilang sesuai jumlah tercentang) +
  // update preview split. 0 tulis ke D.
  toggleOwner(i, checked) {
    if (!this._draft[i]) return;
    this._draft[i].selected = !!checked;
    if (this._splitMode === 'rata') this._autoFillEqualPorsi();
    this._syncAccountToOwner();
    this._renderOwnersList();
    this._updateSplitPreview();
  },

  // onPorsiInput(i, val) — murni ubah draft.porsi, TIDAK render ulang
  // list (supaya fokus input tidak hilang tiap ketik), cuma update
  // preview split.
  onPorsiInput(i, val) {
    if (!this._draft[i]) return;
    this._draft[i].porsi = (val === '' || val === null || typeof val === 'undefined') ? null : parseFloat(val);
    this._syncNominals(i);
    this._updateSplitPreview();
  },

  // onNominalInput(i, val) — arah sebaliknya: isi Nominal (Rp) -> porsi (%) dihitung dari Jumlah (presisi 1e-10).
  // Hanya draft.porsi yang jadi sumber (nominal tidak disimpan). Dengan 2 owner tercentang, owner lain otomatis jadi sisa 100%.
  onNominalInput(i, val) {
    if (!this._draft[i]) return;
    const amt = this._readAmount();
    if (!(amt > 0)) return;
    const n = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
    this._draft[i].porsi = Math.round(((isFinite(n) ? n : 0) / amt * 100) * 1e10) / 1e10;
    const pe = document.getElementById('titipanExpenseOwnerPorsi' + i);
    if (pe) pe.value = this._draft[i].porsi;
    this._autoFillOther(i);
    this._syncNominals(-1, i);
    this._updateSplitPreview();
  },

  // _autoFillOther(i) — tepat 2 owner tercentang: yang satunya = 100 - porsi baris i (auto-fill sisa).
  _autoFillOther(i) {
    const sel = this._draft.map((o, k) => k).filter((k) => this._draft[k].selected);
    if (sel.length !== 2 || !sel.includes(i)) return;
    const t = sel[0] === i ? sel[1] : sel[0];
    const mine = Number(this._draft[i].porsi) || 0;
    this._draft[t].porsi = Math.max(0, Math.round((100 - mine) * 1e10) / 1e10);
    const pe = document.getElementById('titipanExpenseOwnerPorsi' + t);
    if (pe) pe.value = this._draft[t].porsi;
  },

  // _syncNominals(skipPorsiIdx, skipNominalIdx) — tulis ulang kolom Nominal (Rp) semua owner tercentang dari porsi x Jumlah.
  _syncNominals(skipP, skipN) {
    if (skipP >= 0) this._autoFillOther(skipP);
    const amt = this._readAmount();
    this._draft.forEach((o, k) => {
      if (!o.selected) return;
      const pe = document.getElementById('titipanExpenseOwnerPorsi' + k);
      if (pe && k !== skipP && o.porsi !== null && o.porsi !== undefined) pe.value = o.porsi;
      const ne = document.getElementById('titipanExpenseOwnerNominal' + k);
      if (!ne || k === skipN) return;
      const v = (amt > 0 && o.porsi !== null && o.porsi !== undefined && isFinite(o.porsi)) ? Math.round(amt * o.porsi / 100) : '';
      if ('value' in ne && ne.tagName !== 'SPAN') ne.value = v; else ne.textContent = v === '' ? '' : (typeof fmt === 'function' ? fmt(v) : String(v));
    });
  },

  // onAmtInput() — dipanggil dari oninput field Jumlah (lihat catatan
  // wiring §3 di atas file). Cuma update preview split, TIDAK menyentuh D.
  onAmtInput() {
    this._syncNominals(-1, -1);
    this._updateSplitPreview();
  },

  // onNoteInput() — S(baru): auto-suggest owner dari isi field Kategori/
  // Keterangan (titipanExpenseNote). Kalau catatan yang diketik mengandung
  // PERSIS NAMA 1 owner existing (case-insensitive substring match) DAN
  // belum ada owner manapun yang tercentang (supaya TIDAK menimpa pilihan
  // manual user), owner itu otomatis tercentang -- murni kemudahan input,
  // user tetap bebas uncheck/ubah manual kapan saja setelahnya. Kalau
  // catatan cocok ke >1 nama owner sekaligus (ambigu) atau tidak ada yang
  // cocok, tidak ada yang diubah. 0 tulis ke D, pola sama toggleOwner().
  onNoteInput() {
    const noteEl = document.getElementById('titipanExpenseNote');
    const note = noteEl ? String(noteEl.value || '').trim().toLowerCase() : '';
    if (!note || !this._draft.length) return;
    if (this._draft.some((o) => o.selected)) return;
    const matches = this._draft.filter((o) => o.ownerName && note.indexOf(String(o.ownerName).toLowerCase()) !== -1);
    if (matches.length !== 1) return;
    const idx = this._draft.indexOf(matches[0]);
    this._draft[idx].selected = true;
    this._renderOwnersList();
    this._updateSplitPreview();
  },

  // _readAmount() — baca nilai numerik field Jumlah (sudah dibersihkan
  // dari format ribuan/simbol Rp kalau evalAmtExpr belum sempat jalan).
  _readAmount() {
    const amtEl = document.getElementById('titipanExpenseAmt');
    if (!amtEl) return NaN;
    // S19-B-30: parser STRIK (koma = desimal; teks sembarang ditolak) -- dulu karakter non-angka dibuang lalu parseFloat ('1500,50' jadi 150050).
    const raw = String(amtEl.value || '').replace(/^\s*rp\.?\s*/i, '').trim();
    if (raw === '') return NaN;
    if (typeof parseAmtStrict === 'function') return parseAmtStrict(raw);
    return /^-?\d+(?:\.\d+)?$/.test(raw) ? parseFloat(raw) : NaN;
  },

  // _accountOwnerMismatch(accountId, ownersInput) — nama pemilik terpilih yang
  // TIDAK termasuk pemilik akun (aturan = checkTransactionOwnerRefs). PURE.
  // Akun tanpa resolver/pemilik (source:'none') -> [] (hindari false-positive).
  _accountOwnerMismatch(accountId, ownersInput) {
    try {
      if (typeof resolveOwnerDefaultForAccount !== 'function' || !accountId) return [];
      const r = resolveOwnerDefaultForAccount(accountId);
      if (!r || !r.ok || !Array.isArray(r.owners) || !r.owners.length) return [];
      const valid = new Set(r.owners.map((o) => String(o && o.ownerId)));
      return (ownersInput || [])
        .filter((o) => !valid.has(String(o.ownerId)))
        .map((o) => {
          const d = (this._draft || []).find((x) => String(x.ownerId) === String(o.ownerId));
          return (d && d.ownerName) || String(o.ownerId);
        });
    } catch (_e) { void _e; return []; }
  },

  // _selectedOwnersInput() — bentuk owners[] sesuai shape yang diterima
  // TitipanExpenseFlow.validate()/submit() ({ownerId} utk single,
  // {ownerId,porsi} utk multi) -- 0 validasi di sini, murni transformasi
  // draft -> input flow (validasi 100% didelegasikan ke
  // TitipanExpenseFlow, S521-A).
  _selectedOwnersInput() {
    const sel = this._draft.filter((o) => o.selected);
    if (sel.length <= 1) return sel.map((o) => ({ ownerId: o.ownerId }));
    return sel.map((o) => ({ ownerId: o.ownerId, porsi: o.porsi }));
  },

  // _updateSplitPreview() — panggil TitipanExpenseFlow.computeSplitRows()
  // (PURE, sudah ada sejak S521-A) buat preview pembagian nominal
  // real-time, TIDAK menyentuh D sama sekali (beda dari submit()).
  _updateSplitPreview() {
    const previewEl = document.getElementById('titipanExpenseSplitPreview');
    if (!previewEl) return;
    if (typeof TitipanExpenseFlow === 'undefined') { previewEl.innerHTML = ''; return; }
    const nominal = this._readAmount();
    const ownersInput = this._selectedOwnersInput();
    if (!ownersInput.length || !nominal || !isFinite(nominal) || nominal <= 0) { previewEl.innerHTML = ''; return; }
    const resolved = ownersInput.map((o) => {
      const known = this._draft.find((d) => String(d.ownerId) === String(o.ownerId));
      return { ownerId: o.ownerId, ownerName: known ? known.ownerName : o.ownerId, porsi: ownersInput.length === 1 ? 100 : o.porsi };
    });
    const split = TitipanExpenseFlow.computeSplitRows(nominal, resolved);
    if (!split.ok) {
      previewEl.innerHTML = '<span style="color:var(--accent2)">⚠️ ' + escapeHtml(split.reason) + '</span>';
      return;
    }
    previewEl.innerHTML = split.rows
      .map((r) => escapeHtml(r.ownerName) + ': ' + (typeof fmt === 'function' ? fmt(r.amount) : String(r.amount)))
      .join(' &middot; ');
  },

  // save() — baca form -> TitipanExpenseFlow.submit() (SATU-SATUNYA jalur
  // penulisan ke D.transactions, 0 logic ditulis ulang di sini, pola sama
  // DanaTitipanCommitmentUI.save()/DanaTitipanReturnUI.save()). Dibungkus
  // withSaveGuardAsync() (Design Lock §17 duplicate-submit, LAPIS UI --
  // TitipanExpenseFlow._submitting sendiri sudah jadi LAPIS logic).
  async save() {
    if (typeof TitipanExpenseFlow === 'undefined') {
      if (typeof toast === 'function') toast('⚠️ Fitur pengeluaran dana titipan belum siap dimuat');
      return;
    }
    const run = async () => {
      if (typeof evalAmtExpr === 'function') evalAmtExpr('titipanExpenseAmt');
      const nominal = this._readAmount();
      const ownersInput = this._selectedOwnersInput();
      if (!ownersInput.length) {
        if (typeof toast === 'function') toast('⚠️ Pilih minimal satu pemilik Dana Titipan');
        return;
      }
      const noteEl = document.getElementById('titipanExpenseNote');
      const note = noteEl ? String(noteEl.value || '').trim() : '';
      const dateEl = document.getElementById('titipanExpenseDate');
      const date = dateEl ? dateEl.value : '';
      // S714 — talangan/titipanPinjamUtang sekarang derived dari toggle
      // "Arah Dana" (_direction), menggantikan checkbox lama
      // `titipanExpenseTalangan` (dihapus dari template, S714). 'piutang'
      // = talangan (perilaku SAMA PERSIS checkbox lama); 'utang' = flag
      // baru `titipanPinjamUtang` (S714, delegasi ke
      // maybeCreateTitipanPinjamUtang() lewat applyTxTitipanLinkageOnSave(),
      // piutang-utang.js) -- TitipanExpenseFlow.submit() sendiri belum
      // tahu soal 'utang', jadi flag ini diset manual ke tiap tx hasil
      // submit() di bawah (lihat blok sesudah res.ok).
      const talangan = this._direction === 'piutang';
      const pinjamUtang = this._direction === 'utang';
      // FIX (audit "Pemilik Sumber Potongan"): accountId sekarang dibaca
      // dari dropdown #titipanExpenseAcc (diisi/direset di open()), bukan
      // lagi hardcode ke D.accounts[0] -- fallback ke akun pertama TETAP
      // dipertahankan hanya untuk kasus elemen belum sempat terisi (0
      // regresi kasus lama).
      const accEl = document.getElementById('titipanExpenseAcc');
      const accountId = (accEl && accEl.value)
        || ((typeof D !== 'undefined' && D && Array.isArray(D.accounts) && D.accounts[0]) ? D.accounts[0].id : '');

      // S3188: arah "Utang (lama)" ditolak pada akun SELF murni SEBELUM dialog
      // konfirmasi akun di bawah, supaya pengguna tidak diminta "Tetap Simpan"
      // untuk simpanan yang pasti ditolak validate().
      if (pinjamUtang) {
        const chk = TitipanExpenseFlow.checkPinjamUtangAccount(accountId);
        if (!chk.ok) {
          if (typeof toast === 'function') toast('⚠️ ' + chk.reason);
          return;
        }
      }

      // REKOMENDASI E2E (2026-11-20): akun yang bukan milik pemilik terpilih
      // (mis. Cash/SELF untuk dana titipan renov) dulu tersimpan diam-diam lalu
      // ditandai orphan oleh TitipanReconcile.checkTransactionOwnerRefs().
      // Aturan SAMA dgn pemeriksa itu (resolveOwnerDefaultForAccount) -- hanya
      // peringatan + konfirmasi, TIDAK memblokir (0 regresi alur lama).
      const mismatch = this._accountOwnerMismatch(accountId, ownersInput);
      if (mismatch.length) {
        let okGo = true;
        if (typeof askConfirm === 'function') {
          okGo = await askConfirm('Akun ini bukan milik ' + mismatch.join(', ') + '. Pengeluaran akan ditandai tidak sinkron oleh pemeriksa data. Tetap simpan? (disarankan pilih akun milik pemilik tersebut)', { okText: 'Tetap Simpan' });
        }
        if (!okGo) return;
      }

      const input = {
        nominal,
        owners: ownersInput,
        // FIX B3 (audit browser 2026-11-11): kategori SELALU 'Dana Titipan'; teks catatan
        // dulu dipakai sbg kategori (`note || 'Dana Titipan'`) -> ditolak SOT kalau catatan diisi.
        category: 'Dana Titipan',
        subcategory: '',
        accountId,
        date,
        note,
        talangan,
        pinjamUtang,
      };
      const res = TitipanExpenseFlow.submit(input);
      if (!res || !res.ok) {
        if (typeof toast === 'function') toast('⚠️ ' + ((res && res.reason) || 'Gagal menyimpan pengeluaran dana titipan'));
        return;
      }
      if (typeof closeModal === 'function') closeModal('titipanExpenseModal');
      if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
      // FIX (audit tombol "Lepas Keterikatan" — bug sekelas ditemukan di
      // sini juga): pencatatan pengeluaran Dana Titipan mengubah baris
      // "Estimasi dari Transaksi <Akun>" di kartu owner, tapi container
      // #danaTitipanTabList (sub-tab Laporan > Dana Titipan) tidak ikut
      // di-refresh di sini — sync eksplisit, pola PERSIS sama dgn
      // save()/deleteCommitment()/removeOwnerLinkage() (dana-titipan-
      // portfolio-render.js).
      if (typeof DanaTitipanPortfolioPresenter !== 'undefined' && typeof DanaTitipanPortfolioPresenter.renderInto === 'function') DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');
      if (typeof renderKeuangan === 'function') renderKeuangan();
      if (typeof toast === 'function') {
        toast(res.txIds.length > 1
          ? ('✅ ' + res.txIds.length + ' transaksi pengeluaran dana titipan tersimpan')
          : '✅ Pengeluaran dana titipan tersimpan');
      }
    };
    if (typeof withSaveGuardAsync === 'function') {
      await withSaveGuardAsync('titipanExpense', 'titipanExpenseModal', run);
    } else {
      await run();
    }
  },

  // deleteFromModal() — tombol ini SELALU disembunyikan oleh open() (lihat
  // catatan §4 di atas file); fungsi ini cuma jaga2 supaya data-action
  // tidak error kalau ke-trigger. TIDAK memanggil delTx() dari sini --
  // DELETE tetap 100% lewat Riwayat Transaksi (Design Lock §14).
  async deleteFromModal() {
    if (typeof toast === 'function') toast('ℹ️ Hapus transaksi pengeluaran dana titipan lewat Riwayat Transaksi di tab Keuangan.');
  },

};

if (typeof window !== 'undefined') {
  window.TitipanExpenseUI = TitipanExpenseUI;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = TitipanExpenseUI;
}
