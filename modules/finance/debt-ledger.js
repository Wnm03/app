// DebtLedger — S3279. Buku Utang & Piutang: (1) pilah "wajib dibayar" vs "titipan/bukan kewajiban",
// (2) kelompokkan baris milik 1 kreditur/pemilik jadi 1 kartu, (3) riwayat lengkap (dicatat, edit nilai,
// koreksi otomatis, lunas, dibuka kembali, dihapus) per baris. Riwayat disimpan di baris itu sendiri
// (`riwayat[]` append-only + `rwSnap` snapshot terakhir) sehingga ikut backup/restore tanpa key data baru.
// Tidak mengubah nilai/rumus apa pun: Total Utang, Kekayaan Bersih, DSR tetap dihitung Debt.totalValue().
const DebtLedger = (function () {
  'use strict';
  const MAX_EVENTS = 200;
  const PREFIXES = ['pinjam dana titipan:', 'talangan dana titipan:', 'dana titipan:'];
  const SECTIONS = {
    debt: [
      { id: 'wajib', title: '💳 Wajib dibayar', sub: 'Pinjaman yang harus dikembalikan' },
      { id: 'titipan', title: '🔒 Titipan — bukan kewajiban', sub: 'Dana milik orang lain yang Anda kelola; tidak masuk Total Utang' },
      { id: 'bagihasil', title: '🧾 Bagi hasil proyek', sub: 'Dana tertahan, bukan utang kas' }
    ],
    piutang: [
      { id: 'tagih', title: '🤝 Tagihan ke orang', sub: 'Uang Anda yang dipinjam / ditalangi orang' },
      { id: 'talangan', title: '🔒 Talangan Dana Titipan', sub: 'Diganti dari dana titipan pemiliknya' }
    ]
  };
  function _esc(s) { return typeof escapeHtml === 'function' ? escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); }
  function _fmt(n) { return typeof fmt === 'function' ? fmt(n) : 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID'); }
  function _today() {
    if (typeof todayStr === 'function') return todayStr();
    const n = new Date();
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }
  function _norm(s) {
    let v = String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
    PREFIXES.forEach((p) => { if (v.indexOf(p) === 0) v = v.slice(p.length).trim(); });
    return v;
  }
  function _ownerName(id) {
    if (id == null || id === '') return '';
    try {
      const list = (typeof OwnerRegistry !== 'undefined' && OwnerRegistry && typeof OwnerRegistry.listAll === 'function') ? OwnerRegistry.listAll() : [];
      const o = list.find((x) => x && String(x.id) === String(id));
      return o && o.name ? String(o.name) : '';
    } catch (e) { void e; return ''; }
  }
  function _displayName(r) {
    const byOwner = _ownerName(r.autoTitipanOwnerId != null ? r.autoTitipanOwnerId : r.linkedOwnerId);
    if (byOwner) return byOwner;
    const raw = String(r.name || '').trim();
    const low = raw.toLowerCase();
    for (let i = 0; i < PREFIXES.length; i++) if (low.indexOf(PREFIXES[i]) === 0) return raw.slice(PREFIXES[i].length).trim() || raw;
    return raw || '(tanpa nama)';
  }
  // Klasifikasi: 'wajib' | 'titipan' | 'bagihasil' (utang) dan 'tagih' | 'talangan' (piutang).
  function classify(kind, r) {
    if (!r) return kind === 'piutang' ? 'tagih' : 'wajib';
    if (kind === 'piutang') return r.autoTitipanOwnerId != null && r.autoTitipanOwnerId !== '' ? 'talangan' : 'tagih';
    if (r.renovBagiProjectId != null) return 'bagihasil';
    if (r.linkedAssetId || r.linkedInvestmentId || r.linkedAccountId) return 'titipan';
    return 'wajib';
  }
  function groupKey(r) { return 'nm:' + _norm(_displayName(r)); }
  function _isAuto(r) { return !!(r && (r.autoTxId != null || r.autoBillId != null || r.autoTitipanBorrowingId != null || r.linkedAssetId || r.linkedInvestmentId || r.linkedAccountId || r.renovBagiProjectId != null)); }
  function _snap(r) {
    return { n: Math.round(Number(r.nilai) || 0), l: !!r.lunas, nm: String(r.name || ''), jt: String(r.jatuhTempo || ''), ct: String(r.catatan || ''), lt: r.linkedTxId == null ? null : String(r.linkedTxId), po: r.linkedPayoffTxId == null ? null : String(r.linkedPayoffTxId) };
  }
  function _trim(r) {
    if (r.riwayat.length <= MAX_EVENTS) return;
    r.riwayat = [r.riwayat[0]].concat(r.riwayat.slice(r.riwayat.length - (MAX_EVENTS - 1)));
  }
  // Satu baris: bandingkan dengan snapshot terakhir, tambahkan event bila ada perubahan. true = ada perubahan data.
  function _syncRow(r, today) {
    if (!r || typeof r !== 'object') return false;
    const cur = _snap(r);
    if (!Array.isArray(r.riwayat)) r.riwayat = [];
    if (!r.rwSnap || typeof r.rwSnap !== 'object') {
      if (!r.riwayat.length) r.riwayat.push({ t: Date.now(), tgl: r.tanggal || today, k: 'AWAL', ke: cur.n, lunas: cur.l });
      r.rwSnap = cur;
      return true;
    }
    const prev = r.rwSnap;
    const ev = [];
    if (prev.n !== cur.n) ev.push({ k: 'NILAI', dari: prev.n, ke: cur.n, auto: _isAuto(r) });
    if (prev.l !== cur.l) ev.push({ k: cur.l ? 'LUNAS' : 'BUKA' });
    if (prev.nm !== cur.nm) ev.push({ k: 'NAMA', dari: prev.nm, ke: cur.nm });
    if (prev.jt !== cur.jt) ev.push({ k: 'TEMPO', dari: prev.jt, ke: cur.jt });
    if (prev.ct !== cur.ct) ev.push({ k: 'CATATAN', ke: (prev.ct && cur.ct.indexOf(prev.ct) === 0) ? '+ ' + cur.ct.slice(prev.ct.length).replace(/^[\s|]+/, '').slice(0, 160) : cur.ct.slice(0, 160) });
    if (prev.lt !== undefined && prev.lt !== cur.lt) ev.push({ k: 'KAS', fase: 'awal', ke: cur.lt });
    if (prev.po !== undefined && prev.po !== cur.po) ev.push({ k: 'KAS', fase: 'lunas', ke: cur.po });
    if (!ev.length) return false;
    ev.forEach((e) => { e.t = Date.now(); e.tgl = today; r.riwayat.push(e); });
    _trim(r);
    r.rwSnap = cur;
    return true;
  }
  // Catat event eksplisit (mis. BAYAR sebagian) bersama perubahan datanya, tanpa event NILAI/LUNAS ganda.
  function record(r, ev, mutate) {
    if (!r || typeof r !== 'object' || !ev) { if (typeof mutate === 'function') mutate(r); return false; }
    const today = _today();
    _syncRow(r, today);
    if (typeof mutate === 'function') mutate(r);
    ev.t = Date.now(); ev.tgl = today;
    r.riwayat.push(ev);
    _trim(r);
    r.rwSnap = _snap(r);
    return true;
  }
  // Dipanggil dari save() (gerbang tunggal semua jalur: manual, sinkron titipan, transaksi sumber diedit).
  function sync() {
    if (typeof D === 'undefined' || !D) return false;
    const today = _today();
    let changed = false;
    ['debts', 'piutang'].forEach((key) => {
      if (!Array.isArray(D[key])) return;
      D[key].forEach((r) => { if (_syncRow(r, today)) changed = true; });
    });
    return changed;
  }
  // Dipanggil BillDebtPiutangCanonicalWriter setelah baris dihapus: jejaknya dititipkan ke baris saudara
  // (kreditur yang sama) supaya riwayat kelompok tidak hilang. Kelompok yang habis -> tidak ada yang dicatat.
  function noteRemoved(key, removed) {
    if (!Array.isArray(removed) || !removed.length || typeof D === 'undefined' || !D || !Array.isArray(D[key])) return 0;
    const kind = key === 'piutang' ? 'piutang' : 'debt';
    const today = _today();
    let n = 0;
    removed.forEach((r) => {
      if (!r) return;
      const gk = groupKey(r), cls = classify(kind, r);
      const sib = D[key].find((x) => x && classify(kind, x) === cls && groupKey(x) === gk);
      if (!sib) return;
      if (!Array.isArray(sib.riwayat)) sib.riwayat = [];
      sib.riwayat.push({ t: Date.now(), tgl: today, k: 'HAPUS', ref: { name: String(r.name || ''), nilai: Math.round(Number(r.nilai) || 0), tgl: r.tanggal || '', lunas: !!r.lunas } });
      _trim(sib);
      n++;
    });
    return n;
  }
  function timeline(r) {
    if (r && Array.isArray(r.riwayat) && r.riwayat.length) return r.riwayat;
    return [{ t: 0, tgl: (r && r.tanggal) || '', k: 'AWAL', ke: Math.round(Number(r && r.nilai) || 0), lunas: !!(r && r.lunas) }];
  }
  function eventText(e) {
    switch (e.k) {
      case 'AWAL': return 'Dicatat ' + _fmt(e.ke) + (e.lunas ? ' (sudah lunas)' : '');
      case 'NILAI': return (e.auto ? 'Koreksi otomatis ' : 'Edit nilai ') + _fmt(e.dari) + ' → ' + _fmt(e.ke);
      case 'LUNAS': return 'Ditandai lunas';
      case 'BUKA': return 'Dibuka kembali (koreksi)';
      case 'NAMA': return 'Nama "' + _esc(e.dari) + '" → "' + _esc(e.ke) + '"';
      case 'TEMPO': return 'Jatuh tempo ' + _esc(e.dari || '—') + ' → ' + _esc(e.ke || '—');
      case 'CATATAN': return 'Catatan diubah: ' + _esc(e.ke || '(kosong)');
      case 'KAS': return (e.fase === 'lunas' ? 'Pelunasan' : 'Pencatatan awal') + (e.ke ? ' tercatat ke arus kas (transaksi #' + _esc(e.ke) + ')' : ' di arus kas dibatalkan');
      case 'BAYAR': return (e.arah === 'terima' ? 'Diterima sebagian ' : 'Dibayar sebagian ') + _fmt(e.jml) + ' · sisa ' + _fmt(e.sisa) + (e.lunas ? ' (lunas)' : '') + (e.tx ? ' · kas #' + _esc(e.tx) : '');
      case 'HAPUS': return 'Dihapus: ' + _esc(e.ref && e.ref.name) + ' ' + _fmt(e.ref && e.ref.nilai);
      default: return _esc(e.k);
    }
  }
  // Gabungan riwayat semua anggota kelompok, urut waktu; tiap event diberi label "ke-N" anggota asalnya.
  function groupTimeline(members) {
    const ordered = members.slice().sort((a, b) => String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || (Number(a.id) || 0) - (Number(b.id) || 0));
    const out = [];
    ordered.forEach((m, i) => timeline(m).forEach((e) => out.push({ e, label: 'ke-' + (i + 1), seq: i })));
    out.sort((a, b) => String(a.e.tgl || '').localeCompare(String(b.e.tgl || '')) || (a.e.t || 0) - (b.e.t || 0) || a.seq - b.seq);
    return out;
  }
  function _groupCard(kind, name, members, rowsHtml, valueOf, secId) {
    const aktif = members.filter((m) => !m.lunas);
    const total = members.reduce((s, m) => s + (Number(m.nilai) || 0), 0);
    const sisa = aktif.reduce((s, m) => s + valueOf(m, secId), 0);
    const word = kind === 'piutang' ? 'piutang' : (secId === 'titipan' ? 'titipan' : (secId === 'bagihasil' ? 'bagi hasil' : 'pinjaman'));
    const lines = groupTimeline(members).map((x) => '<div style="padding:3px 0;border-bottom:1px solid var(--border)"><span style="color:var(--text2)">' + _esc(x.e.tgl || '—') + '</span> · <b>' + _esc(x.label) + '</b> · ' + eventText(x.e) + '</div>').join('');
    return '<details class="dl-group u-r10 u-mb10" style="border:1px solid var(--border);background:var(--bg2)">'
      + '<summary class="u-pointer" style="padding:10px 12px;list-style:none"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center">'
      + '<div><b>' + _esc(name) + '</b> <span class="u-fs10 u-r6 u-ml4" style="background:var(--bg3);padding:1px 6px;border:1px solid var(--border)">' + members.length + '× ' + word + '</span>'
      + '<div class="u-fs12" style="color:var(--text2)">Total saat ini ' + _fmt(total) + ' · ' + aktif.length + ' aktif · ' + (members.length - aktif.length) + ' lunas · ▾ riwayat</div></div>'
      + '<div class="tx-amount' + (kind === 'piutang' ? ' green' : ' red') + '">' + _fmt(sisa) + '</div></div></summary>'
      + '<div style="padding:0 6px 6px">' + rowsHtml + '</div>'
      + '<div class="u-fs12" style="padding:6px 12px 10px"><div style="font-weight:600;margin-bottom:4px">Riwayat lengkap (dicatat · edit · koreksi · lunas)</div>' + lines + '</div></details>';
  }
  function _sectionHead(sec, total, n) {
    return '<div style="margin:12px 2px 6px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>' + sec.title + ' <span class="u-fs12" style="color:var(--text2)">(' + n + ')</span></b>'
      + (total == null ? '' : '<b>' + _fmt(total) + '</b>') + '</div><div class="u-fs12" style="color:var(--text2)">' + sec.sub + '</div></div>';
  }
  // rows[i] <-> rowHtml[i]. opts: valueOf(r, secId) -> nilai yang dihitung (default r.nilai), extra:{<secId>:{html,total}}.
  function compose(kind, rows, rowHtml, opts) {
    opts = opts || {};
    const valueOf = typeof opts.valueOf === 'function' ? opts.valueOf : (r) => Number(r.nilai) || 0;
    const extra = opts.extra || {};
    const secs = SECTIONS[kind] || SECTIONS.debt;
    const buckets = {};
    secs.forEach((s) => { buckets[s.id] = []; });
    (rows || []).forEach((r, i) => {
      const c = classify(kind, r);
      (buckets[c] || buckets[secs[0].id]).push({ r, html: rowHtml[i] });
    });
    let out = '';
    secs.forEach((sec) => {
      const items = buckets[sec.id], ex = extra[sec.id];
      if (!items.length && !(ex && ex.html)) return;
      const groups = [];
      const idx = {};
      items.forEach((it) => {
        const k = groupKey(it.r);
        if (idx[k] == null) { idx[k] = groups.length; groups.push({ k, name: _displayName(it.r), items: [] }); }
        groups[idx[k]].items.push(it);
      });
      const secTotal = items.filter((it) => !it.r.lunas).reduce((s, it) => s + valueOf(it.r, sec.id), 0) + ((ex && ex.total) || 0);
      let body = '';
      groups.forEach((g) => {
        if (g.items.length < 2) { body += g.items[0].html; return; }
        body += _groupCard(kind, g.name, g.items.map((x) => x.r), g.items.map((x) => x.html).join(''), valueOf, sec.id);
      });
      out += _sectionHead(sec, secTotal, items.length + (ex && ex.count ? ex.count : 0)) + body + ((ex && ex.html) || '');
    });
    return out;
  }
  return { classify, groupKey, record, sync, noteRemoved, timeline, groupTimeline, eventText, compose, SECTIONS };
})();
if (typeof window !== 'undefined') window.DebtLedger = DebtLedger;
if (typeof module !== 'undefined' && module.exports) module.exports = DebtLedger;
