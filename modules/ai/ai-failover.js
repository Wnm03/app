// S3435: failover antar provider AI (Claude, Gemini, ChatGPT, Groq, OpenRouter).
// Provider utama gagal karena kuota/saldo/server sibuk/key ditolak/koneksi -> coba provider cadangan berurutan.
// - Default MATI (D.profile.aiFailover). Saat mati, perilaku app persis seperti sebelumnya.
// - Key cadangan disimpan TERPISAH dari data utama (tidak ikut backup/Drive/Sheets):
//   terenkripsi bila PIN aktif (kw_aibk_enc), apa adanya bila PIN tidak aktif (kw_aibk_nopin) — sama seperti key utama.
// - Error 400 biasa TIDAK memicu pindah (data tidak dikirim sia-sia ke provider lain).
// - Fitur yang butuh pencarian web hanya dilayani provider berkemampuan webSearch (Claude/Gemini).
const AIFailover = {
  COOLDOWN_MS: 5 * 60 * 1000,
  STORAGE_ENC: 'kw_aibk_enc',
  STORAGE_NOPIN: 'kw_aibk_nopin',
  PROVIDERS: {
    claude: { label: 'Claude', webSearch: true, tools: false, compat: false, keyUrl: 'https://console.anthropic.com', keyPh: 'sk-ant-...' },
    gemini: { label: 'Gemini', webSearch: true, tools: false, compat: false, keyUrl: 'https://aistudio.google.com/apikey', keyPh: 'AIza...' },
    openai: { label: 'ChatGPT', webSearch: false, tools: true, compat: true, url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-5-mini', keyUrl: 'https://platform.openai.com/api-keys', keyPh: 'sk-...' },
    groq: { label: 'Groq', webSearch: false, tools: true, compat: true, url: 'https://api.groq.com/openai/v1/chat/completions', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys', keyPh: 'gsk_...' },
    openrouter: { label: 'OpenRouter', webSearch: false, tools: true, compat: true, url: 'https://openrouter.ai/api/v1/chat/completions', model: 'meta-llama/llama-3.3-70b-instruct:free', keyUrl: 'https://openrouter.ai/keys', keyPh: 'sk-or-...' },
  },
  DEFAULT_ORDER: ['gemini', 'groq', 'openrouter', 'claude', 'openai'],
  _keys: {}, // provider -> key (khusus NON-utama; key utama tetap di D.profile.apiKey)
  _cool: {}, // provider -> timestamp bebas-cooldown

  label(p) { const m = AIFailover.PROVIDERS[p]; return m ? m.label : String(p || '?'); },
  isKnown(p) { return Object.prototype.hasOwnProperty.call(AIFailover.PROVIDERS, p); },
  isCompat(p) { const m = AIFailover.PROVIDERS[p]; return !!(m && m.compat); },
  supportsWeb(p) { const m = AIFailover.PROVIDERS[p]; return !!(m && m.webSearch); },
  supportsTools(p) { const m = AIFailover.PROVIDERS[p]; return !!(m && m.tools); },

  enabled() { return !!(typeof D !== 'undefined' && D.profile && D.profile.aiFailover === true); },

  // Urutan cadangan: pilihan user (D.profile.aiFailoverOrder) + sisa provider default di belakangnya. Hanya id dikenal, tanpa duplikat.
  order() {
    const saved = (typeof D !== 'undefined' && D.profile && Array.isArray(D.profile.aiFailoverOrder)) ? D.profile.aiFailoverOrder : [];
    const out = [];
    saved.concat(AIFailover.DEFAULT_ORDER).forEach(p => { if (AIFailover.isKnown(p) && out.indexOf(p) < 0) out.push(p); });
    return out;
  },
  moveInOrder(p, dir) {
    const o = AIFailover.order(); const i = o.indexOf(p); const j = i + dir;
    if (i < 0 || j < 0 || j >= o.length) return o;
    const t = o[i]; o[i] = o[j]; o[j] = t;
    if (typeof D !== 'undefined' && D.profile) D.profile.aiFailoverOrder = o;
    return o;
  },

  // ---- penentuan error yang boleh memicu pindah ----
  // 429 (limit), 402 (saldo), 5xx/529 (server sibuk), 401/403 (key ditolak), 404 (model/endpoint tak tersedia), tanpa status (koneksi gagal).
  // 400 & status lain TIDAK memicu pindah.
  isFailoverError(r) {
    if (!r || r.ok) return false;
    if (r.errMsg === 'no_api_key') return false;
    // S3439: dihentikan pengguna (Stop) / dibatalkan sengaja bukan kegagalan provider -> jangan pindah ke provider lain.
    if (r.code === 'aborted') return false;
    const s = Number(r.status);
    if (!s) return true;
    return s === 429 || s === 402 || s === 401 || s === 403 || s === 404 || s === 529 || (s >= 500 && s <= 599);
  },
  // Kena limit/saldo/server/key: lewati provider itu 5 menit. Koneksi gagal & 404 tidak di-cooldown.
  _shouldCool(r) {
    const s = Number(r && r.status);
    return s === 429 || s === 402 || s === 401 || s === 403 || s === 529 || (s >= 500 && s <= 599);
  },
  markCool(p, now) { AIFailover._cool[p] = (now || Date.now()) + AIFailover.COOLDOWN_MS; },
  isCool(p, now) { return (AIFailover._cool[p] || 0) > (now || Date.now()); },
  resetCooldown() { AIFailover._cool = {}; },

  // ---- key cadangan ----
  backupKey(p) { return String(AIFailover._keys[p] || ''); },
  setBackupKey(p, key) {
    if (!AIFailover.isKnown(p)) return;
    const k = String(key || '').trim();
    if (k) AIFailover._keys[p] = k; else delete AIFailover._keys[p];
    AIFailover.persistKeys();
  },
  // Ganti provider utama: key lama diamankan sebagai cadangan, key provider baru (kalau ada) dimuat sebagai key utama.
  swapPrimary(oldP, newP, currentKey) {
    const cur = String(currentKey || '').trim();
    if (AIFailover.isKnown(oldP) && cur) AIFailover._keys[oldP] = cur;
    const nk = AIFailover.backupKey(newP);
    delete AIFailover._keys[newP];
    AIFailover.persistKeys();
    return { newKey: nk };
  },
  _serialize() { return JSON.stringify(AIFailover._keys); },
  persistKeys() {
    if (AIFailover._persistTimer) clearTimeout(AIFailover._persistTimer);
    AIFailover._persistTimer = setTimeout(() => { AIFailover._persistNow(); }, 400);
  },
  async _persistNow() {
    try {
      const plain = AIFailover._serialize();
      const empty = plain === '{}';
      const hasPin = !!localStorage.getItem('kw_pin');
      const pin = (typeof getSessionRawPinForAI === 'function') ? getSessionRawPinForAI() : null;
      if (!hasPin) {
        if (empty) localStorage.removeItem(AIFailover.STORAGE_NOPIN); else safeSetItem(AIFailover.STORAGE_NOPIN, plain);
        localStorage.removeItem(AIFailover.STORAGE_ENC);
        return;
      }
      if (!pin) return; // PIN aktif tapi terkunci: jangan sentuh salinan terenkripsi
      if (empty) { localStorage.removeItem(AIFailover.STORAGE_ENC); localStorage.removeItem(AIFailover.STORAGE_NOPIN); return; }
      const enc = await encryptApiKeyWithPin(pin, plain);
      safeSetItem(AIFailover.STORAGE_ENC, JSON.stringify(enc));
      localStorage.removeItem(AIFailover.STORAGE_NOPIN);
    } catch (e) { console.warn('Gagal menyimpan key AI cadangan:', e); }
  },
  _parseKeys(txt) {
    try {
      const o = JSON.parse(txt);
      const out = {};
      if (o && typeof o === 'object') Object.keys(o).forEach(p => { if (AIFailover.isKnown(p) && typeof o[p] === 'string' && o[p]) out[p] = o[p]; });
      return out;
    } catch (e) { return {}; }
  },
  // Boot tanpa PIN (sinkron). Bila PIN aktif: jalur loadKeysOnUnlock.
  loadKeysNoPin() {
    try {
      if (localStorage.getItem('kw_pin')) return false;
      const t = localStorage.getItem(AIFailover.STORAGE_NOPIN);
      if (!t) return false;
      AIFailover._keys = AIFailover._parseKeys(t);
      return true;
    } catch (e) { return false; }
  },
  async loadKeysOnUnlock(pin) {
    try {
      if (!pin) return false;
      const raw = localStorage.getItem(AIFailover.STORAGE_ENC);
      if (raw) {
        let encObj = null; try { encObj = JSON.parse(raw); } catch (e) { void e; }
        const dec = await decryptApiKeyWithPin(pin, encObj);
        if (dec !== null) { AIFailover._keys = AIFailover._parseKeys(dec); return true; }
        return false;
      }
      // PIN baru diaktifkan: pindahkan salinan tanpa-PIN (kalau ada) ke bentuk terenkripsi.
      const np = localStorage.getItem(AIFailover.STORAGE_NOPIN);
      if (np) { AIFailover._keys = AIFailover._parseKeys(np); await AIFailover._persistNow(); return true; }
    } catch (e) { console.warn('Gagal memuat key AI cadangan:', e); }
    return false;
  },

  // ---- inti: jalankan panggilan dengan failover ----
  // callOne(provider, key) -> {ok,text,...} | {ok:false,errMsg,status}. opts.webSearch = fitur butuh web.
  // Hasil sukses dari provider selain utama diberi {via, primary, fellBack:true}.
  async run(primary, primaryKey, callOne, opts) {
    if (!AIFailover.enabled()) return callOne(primary, primaryKey);
    const web = !!(opts && opts.webSearch);
    const list = [];
    if (primaryKey) list.push({ p: primary, key: primaryKey });
    AIFailover.order().forEach(p => {
      if (p === primary) return;
      const k = AIFailover.backupKey(p);
      if (k) list.push({ p, key: k });
    });
    // Fitur web: lewati provider tanpa pencarian web. Bila tidak ada satu pun yang mampu, biarkan provider utama menjawab dengan pesan jelasnya.
    let cands = web ? list.filter(x => AIFailover.supportsWeb(x.p)) : list;
    if (!cands.length) return callOne(primary, primaryKey);
    const live = cands.filter(x => !AIFailover.isCool(x.p));
    if (live.length) cands = live; else cands = cands.slice(0, 1); // semua sedang cooldown: coba yang pertama saja
    const tried = [];
    let first = null, last = null;
    for (let i = 0; i < cands.length; i++) {
      const c = cands[i];
      let r;
      try { r = await callOne(c.p, c.key); }
      catch (e) { r = { ok: false, errMsg: (e && e.message) || 'koneksi bermasalah' }; }
      if (r && r.ok) {
        if (c.p !== primary) { r.fellBack = true; r.via = c.p; r.primary = primary; r.tried = tried.slice(); }
        return r;
      }
      tried.push({ provider: c.p, status: r && r.status, errMsg: r && r.errMsg });
      if (!first) first = r;
      last = r;
      if (!AIFailover.isFailoverError(r)) return r; // 400 dsb: berhenti, jangan kirim ke provider lain
      if (AIFailover._shouldCool(r)) AIFailover.markCool(c.p);
    }
    const out = Object.assign({}, first || last || { ok: false, errMsg: 'semua provider gagal' });
    if (tried.length > 1) {
      out.errMsg = String(out.errMsg || '') + ' — provider cadangan juga gagal: ' + tried.slice(1).map(t => AIFailover.label(t.provider) + (t.status ? ' (' + t.status + ')' : '')).join(', ');
    }
    out.tried = tried;
    return out;
  },
  // Catatan kecil untuk gelembung chat saat yang menjawab bukan provider utama.
  fallbackNote(r) {
    if (!r || !r.fellBack) return '';
    return '↪️ Dijawab oleh ' + AIFailover.label(r.via) + ' (' + AIFailover.label(r.primary) + ' sedang tidak bisa dipakai)';
  },
};
if (typeof window !== 'undefined') window.AIFailover = AIFailover;
