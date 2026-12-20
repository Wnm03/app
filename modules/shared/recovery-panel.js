// S3445b: Panel Pemulihan Data. Saat boot masuk mode pemulihan (penjaga kontinuitas deploy / storage tak terbaca),
// dashboard SENGAJA tidak ditampilkan agar state kosong tidak menimpa data. Sebelumnya pengguna terkunci tanpa jalan keluar.
// Panel ini menampilkan salinan yang masih ada di perangkat (storage utama, mirror IndexedDB, checkpoint migrasi, pengaman
// restore, salinan lokal otomatis), mengizinkan unduh salinan mentah, dan memulihkan dari salinan itu / file backup (.json).
// Pemulihan = tulis ulang storage lalu muat ulang, sehingga boot normal (migrasi + validasi) yang memuat datanya.
// Tidak ada yang ditimpa tanpa konfirmasi; isi storage sebelumnya disimpan dulu ke IndexedDB (kw_recovery_prev_*).
const KWRecoveryPanel = {
  COLLECTIONS: ['transactions', 'vehicles', 'accounts', 'servisLogs', 'partsStock', 'bbmLogs', 'kmLogs', 'jalanLogs', 'archiveHistory'],
  _cands: [],
  _pending: null,
  esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  // Bentuk data: objek state langsung, atau dibungkus {raw:'<json>'} (checkpoint migrasi) / {data:{...}}.
  parseCandidate(raw) {
    let o = null;
    try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
    for (let i = 0; i < 3 && o && typeof o === 'object'; i++) {
      if (Array.isArray(o.transactions) || Array.isArray(o.accounts)) return o;
      if (typeof o.raw === 'string') { try { o = JSON.parse(o.raw); continue; } catch (e) { return null; } }
      if (o.data && typeof o.data === 'object') { o = o.data; continue; }
      break;
    }
    return null;
  },
  countsOf(d) {
    const out = {};
    KWRecoveryPanel.COLLECTIONS.forEach((k) => { out[k] = d && Array.isArray(d[k]) ? d[k].length : 0; });
    return out;
  },
  // "Berisi" = ada catatan nyata. Akun/kendaraan saja TIDAK dihitung: boot mengisi bawaan (akun default, kendaraan contoh)
  // pada storage kosong, jadi salinan seperti itu tampak berisi padahal tidak punya data pengguna.
  hasData(d) { const c = KWRecoveryPanel.countsOf(d); return ['transactions', 'servisLogs', 'partsStock', 'bbmLogs', 'kmLogs', 'jalanLogs', 'archiveHistory'].some((k) => c[k] > 0); },
  validate(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, msg: 'Isi file bukan data aplikasi.' };
    if (!Array.isArray(d.transactions) && !Array.isArray(d.accounts)) return { ok: false, msg: 'File tidak memuat transaksi/akun — bukan backup Keluarga-W.' };
    if (!KWRecoveryPanel.hasData(d)) return { ok: false, msg: 'Salinan ini kosong, tidak ada yang bisa dipulihkan.' };
    const sv = Number(d.schemaVersion) || 0;
    if (typeof SCHEMA_VERSION !== 'undefined' && sv > Number(SCHEMA_VERSION)) return { ok: false, msg: 'Data memakai schema v' + sv + ' yang lebih baru dari app ini (v' + SCHEMA_VERSION + '). Perbarui app dulu.' };
    return { ok: true };
  },
  // High-water baru = isi salinan yang dipulihkan, supaya penjaga kontinuitas tidak memicu lagi karena sisa catatan lama.
  buildHighWater(d, build) {
    return Object.assign({ build: build || null, updatedAt: new Date().toISOString() }, KWRecoveryPanel.countsOf(d));
  },
  fmtSize(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; },
  fmtDate(t) { try { return new Date(t).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } },

  async _idbGet(k) { try { if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.get === 'function') { const v = await IDBStore.get(k); return v == null ? null : v; } } catch (e) { void e; } return null; },
  async _idbSet(k, v) { try { if (typeof IDBStore !== 'undefined' && IDBStore && typeof IDBStore.set === 'function') return (await IDBStore.set(k, v)) === true; } catch (e) { void e; } return false; },
  _ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },

  // Kumpulkan semua salinan yang masih terbaca dari perangkat ini.
  async scan() {
    const P = KWRecoveryPanel; const out = [];
    const add = (id, label, raw, when) => {
      if (raw == null || raw === '') return;
      const str = typeof raw === 'string' ? raw : JSON.stringify(raw);
      const d = P.parseCandidate(str);
      out.push({ id, label, when: when || null, size: str.length, data: d, counts: d ? P.countsOf(d) : null, raw: str, ok: !!d });
    };
    add('ls-main', 'Penyimpanan utama (localStorage)', P._ls('kw_v4'));
    add('idb-mirror', 'Cermin IndexedDB', await P._idbGet('kw_v4_mirror'));
    add('ls-premig', 'Checkpoint sebelum migrasi (localStorage)', P._ls('kw_v4_pre_migration_backup'));
    add('idb-premig', 'Checkpoint sebelum migrasi (IndexedDB)', await P._idbGet('kw_v4_pre_migration_backup'));
    add('ls-prerestore', 'Pengaman sebelum restore terakhir', P._ls('kw_v4_prerestore'));
    let meta = []; try { const m = await P._idbGet('kw_v4_autosnap_meta'); meta = typeof m === 'string' ? JSON.parse(m) : (Array.isArray(m) ? m : []); } catch (e) { meta = []; }
    for (let i = 0; i < 3; i++) {
      const m = (Array.isArray(meta) ? meta : []).find((x) => x && x.slot === i);
      add('snap-' + i, 'Salinan lokal otomatis #' + (i + 1), await P._idbGet('kw_v4_autosnap_' + i), m && m.t);
    }
    // Salinan pengaman hasil pemulihan sebelumnya (kw_recovery_prev_*) tidak dipindai: kuncinya dinamis; dibiarkan utuh di IndexedDB.
    // Urut: yang paling kaya transaksi dulu.
    out.sort((a, b) => ((b.counts && b.counts.transactions) || 0) - ((a.counts && a.counts.transactions) || 0));
    P._cands = out;
    return out;
  },

  async _writeRestored(d, raw) {
    const P = KWRecoveryPanel;
    const v = P.validate(d); if (!v.ok) return { ok: false, msg: v.msg };
    // Amankan isi storage saat ini (kalau ada) sebelum ditimpa.
    try { const cur = P._ls('kw_v4'); if (cur && cur.length > 2) await P._idbSet('kw_recovery_prev_' + Date.now(), cur); } catch (e) { void e; }
    let okLs = false, okIdb = false;
    try { localStorage.setItem('kw_v4', raw); okLs = true; } catch (e) { okLs = false; }
    okIdb = await P._idbSet('kw_v4_mirror', raw);
    if (!okLs && !okIdb) return { ok: false, msg: 'Gagal menulis ke penyimpanan perangkat (penuh/diblokir). Data belum diubah.' };
    const build = (typeof APP_BUILD_VERSION !== 'undefined') ? APP_BUILD_VERSION : null;
    try { localStorage.removeItem('kw_v4_persist_meta'); } catch (e) { void e; }
    try { localStorage.setItem('kw_v4_continuity_highwater_v1', JSON.stringify(P.buildHighWater(d, build))); } catch (e) { void e; }
    try { const m = JSON.parse(localStorage.getItem('kw_v4_runtime_meta') || '{}') || {}; m.build = build; localStorage.setItem('kw_v4_runtime_meta', JSON.stringify(m)); } catch (e) { void e; }
    return { ok: true, okLs, okIdb };
  },
  async restoreCandidate(id) {
    const P = KWRecoveryPanel; const c = P._cands.find((x) => x.id === id);
    if (!c || !c.ok) return { ok: false, msg: 'Salinan tidak terbaca.' };
    return P._writeRestored(c.data, JSON.stringify(c.data));
  },
  async restoreFromText(text) {
    const P = KWRecoveryPanel; const d = P.parseCandidate(text);
    if (!d) return { ok: false, msg: 'File bukan JSON backup yang valid.' };
    return P._writeRestored(d, JSON.stringify(d));
  },
  download(id) {
    const P = KWRecoveryPanel; const c = P._cands.find((x) => x.id === id); if (!c) return false;
    const d = new Date(); const p = (n) => String(n).padStart(2, '0');
    const name = 'kw-salinan-mentah-' + id + '-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.json';
    try {
      const blob = new Blob([c.raw], { type: 'application/json' });
      if (typeof _downloadBackupBlob === 'function' && _downloadBackupBlob(blob, name)) return true;
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return true;
    } catch (e) { return false; }
  },

  _root() { return document.getElementById('kwRecoveryPanel'); },
  _flash(msg, bad) { const el = document.getElementById('kwRecMsg'); if (el) { el.textContent = msg; el.style.color = bad ? '#ff8a80' : '#9be7a6'; el.style.display = msg ? 'block' : 'none'; } },
  _render(reason) {
    const P = KWRecoveryPanel; const root = P._root(); if (!root) return;
    const btn = 'border:0;border-radius:10px;padding:11px 14px;font-weight:700;font-size:14px;cursor:pointer;min-height:44px;';
    const rows = P._cands.map((c) => {
      const cn = c.counts;
      const info = c.ok ? (cn.transactions + ' transaksi · ' + cn.accounts + ' akun · ' + cn.vehicles + ' kendaraan') : 'tidak terbaca';
      const empty = c.ok && !P.hasData(c.data);
      return '<div style="background:#1d2030;border-radius:12px;padding:12px;margin-bottom:10px">'
        + '<div style="font-weight:700;font-size:14px">' + P.esc(c.label) + '</div>'
        + '<div style="font-size:12px;opacity:.75;margin:2px 0 8px">' + P.esc(info) + ' · ' + P.esc(P.fmtSize(c.size)) + (c.when ? ' · ' + P.esc(P.fmtDate(c.when)) : '') + (empty ? ' · kosong' : '') + '</div>'
        + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
        + (c.ok && !empty ? '<button data-rec="restore" data-id="' + P.esc(c.id) + '" style="' + btn + 'background:#d4b483;color:#1b1b1b">Pulihkan</button>' : '')
        + '<button data-rec="dl" data-id="' + P.esc(c.id) + '" style="' + btn + 'background:#2c3047;color:#e8e8ee">Unduh</button></div></div>';
    }).join('') || '<div style="opacity:.75;font-size:13px;margin-bottom:10px">Tidak ada salinan yang terbaca di perangkat/browser ini.</div>';
    root.innerHTML = '<div style="max-width:560px;margin:0 auto">'
      + '<div style="font-size:40px;text-align:center">🛡️</div>'
      + '<h2 style="text-align:center;margin:6px 0 8px;font-size:20px">Pemulihan Data</h2>'
      + '<div style="font-size:13px;line-height:1.5;opacity:.85;margin-bottom:14px">Dashboard dikunci agar data tidak tertimpa kosong. Pilih salinan di bawah untuk dipulihkan, atau pilih file backup (.json). Tidak ada yang diubah sebelum Anda konfirmasi.</div>'
      + (reason ? '<details style="font-size:12px;opacity:.7;margin-bottom:12px"><summary>Alasan teknis</summary><div style="margin-top:6px">' + P.esc(reason) + '</div></details>' : '')
      + '<div style="font-weight:700;margin:6px 0 8px">Salinan yang ditemukan di perangkat ini</div>' + rows
      + '<div style="font-weight:700;margin:16px 0 8px">Dari file backup</div>'
      + '<label style="' + btn + 'background:#2c3047;color:#e8e8ee;display:inline-flex;align-items:center">Pilih file .json<input id="kwRecFile" type="file" accept=".json,application/json" style="display:none"></label>'
      + '<div id="kwRecConfirm" style="display:none;background:#2a2417;border:1px solid #d4b483;border-radius:12px;padding:12px;margin-top:14px"></div>'
      + '<div id="kwRecMsg" style="display:none;margin-top:12px;font-size:13px;line-height:1.5"></div>'
      + '</div>';
    root.querySelectorAll('button[data-rec]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-id');
      if (b.getAttribute('data-rec') === 'dl') { const ok = P.download(id); P._flash(ok ? 'Unduhan dimulai.' : 'Browser tidak dapat memulai unduhan.', !ok); return; }
      const c = P._cands.find((x) => x.id === id); if (!c) return;
      P._askConfirm({ label: c.label, counts: c.counts, run: () => P.restoreCandidate(id) });
    }));
    const f = document.getElementById('kwRecFile');
    if (f) f.addEventListener('change', async () => {
      const file = f.files && f.files[0]; if (!file) return;
      let text = ''; try { text = await file.text(); } catch (e) { P._flash('Gagal membaca file.', true); return; }
      const d = P.parseCandidate(text); const v = d ? P.validate(d) : { ok: false, msg: 'File bukan JSON backup yang valid.' };
      if (!v.ok) { P._flash(v.msg, true); return; }
      P._askConfirm({ label: 'File ' + file.name, counts: P.countsOf(d), run: () => P._writeRestored(d, JSON.stringify(d)) });
    });
  },
  _askConfirm(o) {
    const P = KWRecoveryPanel; const box = document.getElementById('kwRecConfirm'); if (!box) return;
    const cn = o.counts || {};
    box.style.display = 'block';
    box.innerHTML = '<div style="font-size:13px;line-height:1.5">Pulihkan <b>' + P.esc(o.label) + '</b> (' + P.esc(cn.transactions || 0) + ' transaksi, ' + P.esc(cn.accounts || 0) + ' akun)? Isi penyimpanan saat ini diamankan dulu, lalu aplikasi dimuat ulang.</div>'
      + '<div style="display:flex;gap:8px;margin-top:10px"><button id="kwRecYes" style="border:0;border-radius:10px;padding:11px 14px;font-weight:700;min-height:44px;background:#d4b483;color:#1b1b1b">Ya, pulihkan</button><button id="kwRecNo" style="border:0;border-radius:10px;padding:11px 14px;font-weight:700;min-height:44px;background:#2c3047;color:#e8e8ee">Batal</button></div>';
    document.getElementById('kwRecNo').addEventListener('click', () => { box.style.display = 'none'; });
    document.getElementById('kwRecYes').addEventListener('click', async () => {
      const yes = document.getElementById('kwRecYes'); if (yes) yes.disabled = true;
      P._flash('Memulihkan…', false);
      const r = await o.run();
      if (!r || !r.ok) { P._flash((r && r.msg) || 'Pemulihan gagal.', true); if (yes) yes.disabled = false; return; }
      P._flash('✅ Berhasil. Memuat ulang…', false);
      setTimeout(() => { try { location.reload(); } catch (e) { void e; } }, 600);
    });
  },
  async show(reason) {
    const P = KWRecoveryPanel;
    if (typeof document === 'undefined' || !document.body) return;
    let root = P._root();
    if (!root) {
      root = document.createElement('div'); root.id = 'kwRecoveryPanel';
      root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Pemulihan Data');
      root.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;background:#141622;color:#e8e8ee;overflow:auto;padding:20px 16px 40px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;-webkit-overflow-scrolling:touch';
      document.body.appendChild(root);
    }
    root.innerHTML = '<div style="text-align:center;padding:60px 0;opacity:.8">Memeriksa salinan data…</div>';
    try { await P.scan(); } catch (e) { P._cands = []; console.warn('[KW Recovery] scan gagal:', e); }
    P._render(reason);
  },
};
if (typeof window !== 'undefined') window.KWRecoveryPanel = KWRecoveryPanel;
