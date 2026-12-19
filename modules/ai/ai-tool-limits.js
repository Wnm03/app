// ai-tool-limits.js — S3439 (Fase A agen AI): timeout jaringan, pesan galat ramah, dan diagnosis lokal.
//
// KENAPA ADA: tanpa batas waktu, koneksi yang menggantung membuat chat "beku" tanpa kabar, dan galat mentah dari API
// (kadang berbahasa Inggris, kadang memantulkan potongan API key) tampil apa adanya. Modul ini murni utilitas:
//   - fetchJson(): fetch + baca JSON dengan batas waktu (AbortController); TIDAK PERNAH melempar, selalu mengembalikan
//     {ok,status,data,errMsg,code}. code: 'timeout' | 'offline' | 'network' | 'aborted' | undefined (galat HTTP).
//   - redact(): menyamarkan pola API key (sk-…, AIza…, gsk_…, Bearer …) dari teks galat sebelum ditampilkan/dicatat.
//   - friendly(): pesan Indonesia ramah per jenis galat. Galat HTTP tetap dibantu aiErrorHint() di ai-chat.js.
//   - Diagnosis: ring buffer 50 entri DI MEMORI (bukan di D, tidak ikut backup/sync/Drive/Sheets, hilang saat tutup aplikasi).
//     Entri hanya berisi provider, jenis, nama alat, durasi, status — TANPA isi percakapan dan TANPA angka keuangan.
// Angka batas ada di AIToolLoop.DEFAULTS (satu tempat). Tidak ada saklar sendiri: modul pasif, hanya dipakai jalur beralat
// (D.profile.aiAgentV2 / jalur OpenAI-compat); saklar mati -> jalur lama memanggil fetch biasa seperti S3435.

const AIToolLimits = {
  _buf: [],

  _L() {
    const d = (typeof AIToolLoop !== 'undefined' && AIToolLoop.DEFAULTS) || {};
    return { callTimeoutMs: d.callTimeoutMs || 45000, diagMax: d.diagMax || 50, hardMs: d.hardMs || 150000 };
  },

  // ---- Penyamaran key ----
  // Kenapa: OpenAI/Groq memantulkan "Incorrect API key provided: sk-abc***xyz" di pesan galat; Gemini kadang menyertakan
  // key di URL. Prinsip S3439: tidak membocorkan key/respons mentah. Urutan: pola khusus dulu, lalu token panjang umum.
  redact(s) {
    let t = String(s == null ? '' : s);
    t = t.replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, 'Bearer ***');
    t = t.replace(/\b(sk-ant-|sk-or-v1-|sk-proj-|sk-|gsk_|AIza|xai-)[A-Za-z0-9._\-*]{6,}/g, '$1***');
    t = t.replace(/([?&](?:key|api_key|apikey)=)[^&\s"']+/gi, '$1***');
    return t;
  },

  // ---- Pesan galat ramah ----
  // r = {status?, code?, errMsg?}. Mengembalikan teks Indonesia singkat TANPA respons mentah panjang.
  friendly(r) {
    r = r || {};
    const sec = Math.round(AIToolLimits._L().callTimeoutMs / 1000);
    if (r.code === 'timeout') return 'Respons AI terlalu lama (lebih dari ' + sec + ' detik). Coba lagi, atau persingkat pertanyaannya.';
    if (r.code === 'offline') return 'Tidak ada koneksi internet. Cek jaringan lalu coba lagi.';
    if (r.code === 'network') return 'Koneksi ke layanan AI terputus. Cek jaringan lalu coba lagi.';
    if (r.code === 'aborted') return 'Dihentikan.';
    return AIToolLimits.redact(r.errMsg || 'error tidak diketahui');
  },

  // ---- fetch dengan batas waktu ----
  // Timer mencakup header + pembacaan body (fetch bisa menggantung saat membaca body). `outer` = AbortSignal pemanggil
  // (mis. loop yang menghentikan di batas keras); bila sudah/sewaktu abort -> code 'aborted'.
  async fetchJson(url, init, timeoutMs, outer) {
    const lim = timeoutMs || AIToolLimits._L().callTimeoutMs;
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timedOut = false;
    const t0 = Date.now();
    // Penjaga yang sama dgn AIToolLoop._race: timer palsu yang terpicu sebelum waktunya (sandbox tes) diabaikan.
    const hasTimer = typeof setTimeout === 'function' && typeof clearTimeout === 'function';
    const t = !hasTimer ? null : setTimeout(() => { if (Date.now() - t0 < lim - Math.min(50, lim / 2)) return; timedOut = true; if (ac) ac.abort(); }, lim);
    let onAbort = null;
    if (outer && ac) {
      if (outer.aborted) ac.abort();
      else { onAbort = () => ac.abort(); outer.addEventListener('abort', onAbort); }
    }
    try {
      const res = await fetch(url, ac ? Object.assign({}, init, { signal: ac.signal }) : init);
      const data = await res.json().catch(() => ({}));
      // Kenapa: .catch di atas menelan abort saat body terputus -> tanpa cek ini timeout tampak seperti sukses dgn data kosong.
      if (timedOut || (outer && outer.aborted)) throw new Error('abort');
      if (!res.ok) {
        const raw = data && data.error && (data.error.message || (typeof data.error === 'string' ? data.error : ''));
        return { ok: false, status: res.status, data, errMsg: AIToolLimits.redact(raw || ('HTTP ' + res.status)) };
      }
      return { ok: true, status: res.status, data };
    } catch (e) {
      // Urutan: timeout kita sendiri dulu; lalu abort dari luar; lalu offline; sisanya galat jaringan umum.
      let code = 'network';
      if (timedOut) code = 'timeout';
      else if (outer && outer.aborted) code = 'aborted';
      else if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) code = 'offline';
      return { ok: false, status: undefined, data: {}, code, errMsg: AIToolLimits.friendly({ code }) };
    } finally {
      if (hasTimer) clearTimeout(t);
      if (onAbort && outer) outer.removeEventListener('abort', onAbort);
    }
  },

  // ---- Diagnosis lokal (di memori) ----
  record(e) {
    const B = AIToolLimits._buf;
    const x = e || {};
    B.push({
      t: Date.now(), kind: String(x.kind || ''), provider: String(x.provider || ''), name: x.name ? String(x.name) : '',
      round: x.round | 0, ms: Math.max(0, Math.round(Number(x.ms) || 0)), ok: !!x.ok,
      status: x.status == null ? '' : x.status, code: x.code || '', cached: !!x.cached, forcedBy: x.forcedBy || '',
    });
    const max = AIToolLimits._L().diagMax;
    while (B.length > max) B.shift();
  },
  // Catatan untuk pengguna bila jawaban disusun dari data yang dibatasi (anggaran/waktu). Kenapa: tanpa ini jawaban bisa
  // tampak lengkap padahal sebagian hasil alat dipotong. '' bila tidak dibatasi.
  limitNote(forcedBy) {
    if (forcedBy === 'anggaran') return 'ℹ️ Catatan: data yang diambil sangat banyak, jadi jawaban ini disusun dari sebagian data. Persempit pertanyaan (mis. satu bulan atau satu akun) bila perlu rincian.';
    if (forcedBy === 'waktu') return 'ℹ️ Catatan: pengambilan data memakan waktu lama, jadi jawaban ini disusun dari data yang sudah terkumpul.';
    return '';
  },
  list() { return AIToolLimits._buf.slice(); },
  clear() { AIToolLimits._buf.length = 0; },

  // Ringkasan untuk panel Pengaturan: jumlah permintaan (kind 'run'), yang gagal, galat beruntun terakhir.
  summary() {
    const runs = AIToolLimits._buf.filter((e) => e.kind === 'run');
    let streak = 0;
    for (let i = runs.length - 1; i >= 0 && !runs[i].ok; i--) streak++;
    return { runs: runs.length, failed: runs.filter((e) => !e.ok).length, failStreak: streak, entries: AIToolLimits._buf.length };
  },

  // Teks tampilan (sudah di-escape pemanggil lewat escapeHtml). Terbaru di atas, maks 20 baris.
  lines() {
    const esc = (typeof escapeHtml === 'function') ? escapeHtml : (s) => String(s);
    return AIToolLimits._buf.slice(-20).reverse().map((e) => {
      const jam = new Date(e.t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const what = e.kind === 'tool' ? 'alat ' + (e.name || '?') + (e.cached ? ' (cache)' : '') : (e.kind === 'run' ? 'permintaan' : (e.kind === 'fallback' ? 'turun ke prompt penuh' : 'model'));
      const st = e.ok ? '✓' : ('✗' + (e.status !== '' ? ' ' + e.status : '') + (e.code ? ' ' + e.code : ''));
      return esc(jam + ' · ' + (e.provider || '-') + ' · ' + what + ' · ' + (e.ms / 1000).toFixed(1) + ' dtk · ' + st + (e.forcedBy ? ' · dipaksa menjawab (' + e.forcedBy + ')' : ''));
    });
  },

  render() {
    const el = typeof document !== 'undefined' ? document.getElementById('aiDiagBody') : null;
    if (!el) return;
    const s = AIToolLimits.summary();
    const ls = AIToolLimits.lines();
    el.innerHTML = '<div class="u-fs11 u-t2 u-lh15">Permintaan: ' + s.runs + ' · gagal: ' + s.failed + ' · galat beruntun: ' + s.failStreak + '</div>'
      + (ls.length ? '<div class="u-fs11 u-lh15">' + ls.join('<br>') + '</div>' : '<div class="u-fs11 u-t2 u-lh15">Belum ada catatan sesi ini.</div>');
  },
};

// Dipanggil lewat data-action di Pengaturan -> AI Asisten (panel diagnosis).
function aiDiagRefresh() { AIToolLimits.render(); }
function aiDiagClear() { AIToolLimits.clear(); AIToolLimits.render(); }

if (typeof window !== 'undefined') { window.AIToolLimits = AIToolLimits; window.aiDiagRefresh = aiDiagRefresh; window.aiDiagClear = aiDiagClear; }
