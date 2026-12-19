// ai-chat-steps-ui.js — S3443 baris langkah alat + S3444 tombol Stop untuk chat AI.
//
// DI BALIK SAKLAR D.profile.aiSteps (default MATI, harus persis true). Mati / modul tak ada -> chat berjalan persis S3440:
// tombol Kirim dinonaktifkan selama proses, tidak ada baris langkah, tidak ada tombol Stop.
//
// Yang ditampilkan: nama alat (label ramah), durasi, status, jumlah baris yang kembali. TIDAK menampilkan isi hasil alat
// (privasi + hemat layar). Semua teks yang berasal dari model/argumen di-escapeHtml. Gaya lewat kelas CSS (minimal-ui-theme.css).
//
// Stop: satu AbortController per pesan. Kirim -> Stop selama proses; ketuk Stop membatalkan fetch yang sedang jalan
// (lewat AIToolLoop signal) DAN langsung melepas UI walau jalur yang dipakai tidak bisa dibatalkan (mis. fallback prompt penuh).
// Usulan aksi yang belum terbentuk tidak dibuat; kartu konfirmasi yang sudah tampil tetap menunggu konfirmasi pengguna.
//
// API: begin(box, loadingEl) -> sesi | null; stop(); end(); enabled(); toggle(id)
//   sesi: {signal, onStep, guard(promise), aborted}

const AIChatSteps = {
  _cur: null,
  _seq: 0,
  _detail: {}, // id -> {name, args, ms, ok, rows, cached}; hanya di memori, dibuang saat sesi berikutnya

  // Label ramah per alat; alat tak dikenal -> "Membaca data (nama)". Kenapa peta kecil: pengguna awam tak paham nama teknis.
  LABELS: {
    get_account_balances: '🔎 Mengecek saldo akun', get_transactions: '🔎 Membaca transaksi', get_category_spending: '🔎 Menghitung pengeluaran per kategori',
    get_bills: '🔎 Mengecek tagihan', get_debts_receivables: '🔎 Mengecek utang & piutang', get_assets: '🔎 Mengecek aset', get_net_worth: '🔎 Menghitung kekayaan bersih',
    get_targets: '🔎 Mengecek target', get_shop_summary: '🔎 Membaca ringkasan toko', get_titipan_owners: '🔎 Mengecek dana titipan',
    propose_action: '📝 Menyiapkan usulan (belum disimpan)',
  },

  enabled() { return !!(typeof D !== 'undefined' && D && D.profile && D.profile.aiSteps === true); },

  label(name) {
    const n = String(name || '');
    if (AIChatSteps.LABELS[n]) return AIChatSteps.LABELS[n];
    return '🔎 Membaca data (' + n + ')';
  },

  _esc(s) { return typeof escapeHtml === 'function' ? escapeHtml(String(s)) : String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },

  _fmtMs(ms) { return (Math.max(0, Number(ms) || 0) / 1000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' dtk'; },

  _argsText(args) {
    let s = '';
    try { s = JSON.stringify(args === undefined ? {} : args); } catch (e) { s = '{}'; }
    return s.length > 160 ? s.slice(0, 160) + '…' : s;
  },

  // Tombol Kirim <-> Stop. Kenapa lewat atribut aria: pembaca layar harus tahu fungsi tombol berubah.
  _btn(stop) {
    const b = typeof document !== 'undefined' ? document.getElementById('chatSendBtn') : null;
    if (!b) return;
    if (stop) { b.textContent = '■'; b.setAttribute('aria-label', 'Hentikan'); b.classList.add('is-stop'); b.disabled = false; }
    else { b.textContent = '↑'; b.setAttribute('aria-label', 'Kirim pesan'); b.classList.remove('is-stop'); }
  },

  begin(box, loadingEl) {
    if (!AIChatSteps.enabled() || !box || typeof document === 'undefined') return null;
    AIChatSteps.end();
    AIChatSteps._detail = {};
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const wrap = document.createElement('div');
    wrap.className = 'ai-steps';
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    if (loadingEl && loadingEl.parentNode === box) box.insertBefore(wrap, loadingEl); else box.appendChild(wrap);
    let stopResolve = null;
    const stopped = new Promise((resolve) => { stopResolve = resolve; });
    const rowEls = {};
    const s = {
      aborted: false,
      signal: ac ? ac.signal : undefined,
      _wrap: wrap,
      _stop() { if (s.aborted) return; s.aborted = true; try { if (ac) ac.abort(); } catch (e) { void e; } stopResolve({ ok: false, errMsg: 'Dihentikan', code: 'aborted' }); },
      // Balapan hasil panggilan vs Stop: UI langsung bebas walau jalur panggilan tak bisa dibatalkan.
      guard(p) { return Promise.race([Promise.resolve(p), stopped]); },
      onStep(e) {
        if (!e || e.phase !== 'tool') return;
        const key = e.round + ':' + e.name + ':' + AIChatSteps._argsText(e.args);
        if (e.state === 'start') {
          const id = 'st' + (++AIChatSteps._seq);
          const el = document.createElement('div');
          el.className = 'ai-step is-run';
          el.innerHTML = '<button type="button" class="ai-step-btn" data-action="toggleAIStep" data-args=\'["' + id + '"]\' aria-expanded="false" aria-controls="' + id + 'd">'
            + '<span class="ai-step-t">' + AIChatSteps._esc(AIChatSteps.label(e.name)) + '…</span><span class="ai-step-s" aria-hidden="true">⏳</span></button>'
            + '<div class="ai-step-d u-dnone" id="' + id + 'd"></div>';
          wrap.appendChild(el);
          rowEls[key] = { el, id };
          AIChatSteps._detail[id] = { name: e.name, args: e.args };
        } else if (e.state === 'end') {
          const r = rowEls[key];
          if (!r) return;
          r.el.className = 'ai-step ' + (e.ok ? 'is-ok' : 'is-err');
          const t = r.el.querySelector('.ai-step-t');
          const st = r.el.querySelector('.ai-step-s');
          if (t) t.textContent = AIChatSteps.label(e.name);
          if (st) st.textContent = (e.ok ? '✓ ' : '✗ ') + AIChatSteps._fmtMs(e.ms) + (e.cached ? ' (cache)' : '');
          const d = AIChatSteps._detail[r.id] || {};
          Object.assign(d, { ms: e.ms, ok: e.ok, rows: e.rows, cached: e.cached });
          const det = r.el.querySelector('.ai-step-d');
          if (det) det.innerHTML = '<div>Alat: <code>' + AIChatSteps._esc(e.name) + '</code></div><div>Argumen: <code>' + AIChatSteps._esc(AIChatSteps._argsText(e.args)) + '</code></div>'
            + '<div>' + (e.rows == null ? 'Hasil diterima' : AIChatSteps._esc(e.rows) + ' baris kembali') + (e.ok ? '' : ' (gagal)') + '</div>';
        }
        try { box.scrollTop = box.scrollHeight; } catch (er) { void er; }
      },
    };
    AIChatSteps._cur = s;
    AIChatSteps._btn(true);
    return s;
  },

  // Dipanggil tombol saat proses jalan.
  stop() { const s = AIChatSteps._cur; if (s) s._stop(); return !!s; },

  // Kembalikan tombol; idempoten. Baris langkah dibiarkan tampil sebagai jejak jawaban (hilang saat chat dibersihkan).
  end() {
    if (AIChatSteps._cur) { const w = AIChatSteps._cur._wrap; if (w && !w.querySelector('.ai-step')) { try { w.remove(); } catch (e) { void e; } } }
    AIChatSteps._cur = null;
    AIChatSteps._btn(false);
  },

  // Tampilan setelah Stop (dipanggil ai-chat.js; logika UI di modul ini supaya ai-chat.js tidak membesar).
  showStopped(box, loadingEl) {
    if (loadingEl) loadingEl.remove();
    box.innerHTML += '<div class="chat-bubble ai u-t2">⏹ Dihentikan.</div>';
    box.scrollTop = box.scrollHeight;
  },

  // Ketuk baris: buka/tutup detail. aria-expanded selalu sinkron.
  toggle(id) {
    const d = typeof document !== 'undefined' ? document.getElementById(String(id) + 'd') : null;
    if (!d) return;
    const open = d.classList.toggle('u-dnone') === false;
    const b = d.previousElementSibling;
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  },
};

function toggleAIStep(id) { AIChatSteps.toggle(id); }

if (typeof window !== 'undefined') { window.AIChatSteps = AIChatSteps; window.toggleAIStep = toggleAIStep; }
