// ai-tool-loop.js — S3434 Tahap 1: loop function-calling generik (murni logic, tanpa DOM/fetch).
//
// Model dipanggil berulang: kalau membalas permintaan alat (toolCalls), alat dieksekusi lalu hasilnya
// dikirim balik; berhenti saat model membalas teks biasa. Dibatasi keras supaya tidak boros kuota
// atau berputar tanpa akhir:
//   - maxRounds (default 5): putaran terakhir memanggil model dgn allowTools=false -> dipaksa menjawab.
//   - maxCallsPerRound (default 4): sisa permintaan alat dalam 1 putaran diabaikan.
//   - maxResultChars (default 6000): hasil alat dipotong.
// S3439 (batas, timeout, diagnosis) — SEMUA angka ada di DEFAULTS di bawah (satu tempat, mudah disetel):
//   - maxTotalResultChars (20000): total karakter hasil alat per pesan. Kenapa: ±5–7 ribu token, aman utk tier gratis
//     yg kuota token/menitnya kecil [VERIFIKASI]. Lewat itu alat dimatikan & model dipaksa menjawab.
//   - softMs (90 dtk): lewat batas lunak, TIDAK ada putaran alat baru (model dipaksa menjawab dgn data yg ada).
//   - hardMs (150 dtk): batas keras; panggilan model yg masih berjalan dibatalkan -> galat 'timeout'.
//   - callTimeoutMs (45 dtk) & idleTimeoutMs (20 dtk, utk streaming S3449) dipakai AIToolLimits.fetchJson per panggilan jaringan.
//   - Cache: alat+argumen identik dalam SATU pesan tidak dieksekusi ulang (hanya hasil sukses; galat bisa sementara).
// Provider-spesifik (format pesan, fetch) ada di callModel/toolResultMsg yang disuntikkan pemanggil.
//
//   callModel({messages, allowTools, signal}) -> Promise<{ok, text?, toolCalls?:[{id,name,args}], assistantMsg?, errMsg?, status?}>
//   execute(name, args)               -> hasil JSON-serializable (sinkron/async), tidak boleh throw (kalau throw, ditangkap)
//   toolResultMsg(call, contentStr)   -> pesan role-tool sesuai format provider
//   opsi baru (semua opsional): provider, noCache:[nama alat], onDiag(entry), now()
// S3443/S3444 (baris langkah + Stop) — opsi opsional; tanpa keduanya perilaku sama seperti S3440:
//   - onStep({phase:'model'|'tool', state:'start'|'end', round, name?, args?, ms?, ok?, cached?, rows?}) dipanggil sinkron;
//     galat di dalam callback DITELAN (tampilan tidak boleh menjatuhkan jawaban).
//   - signal (AbortSignal dari tombol Stop): bila sudah/ketika dibatalkan -> berhenti SEGERA dgn {ok:false, code:'aborted'}.
//     Kenapa: pengguna menghentikan pesan; alat berikutnya tidak boleh jalan & panggilan jaringan berjalan ikut dibatalkan.

const AIToolLoop = {
  DEFAULTS: {
    maxRounds: 5, maxCallsPerRound: 4, maxResultChars: 6000,
    maxTotalResultChars: 20000, callTimeoutMs: 45000, idleTimeoutMs: 20000, softMs: 90000, hardMs: 150000, diagMax: 50,
  },

  _stringify(result, maxChars) {
    let s;
    try { s = JSON.stringify(result === undefined ? null : result); } catch (e) { s = JSON.stringify({ error: 'hasil tidak bisa diserialisasi' }); }
    if (typeof s !== 'string') s = 'null';
    if (s.length > maxChars) s = s.slice(0, maxChars) + '…[dipotong]';
    return s;
  },

  // Kunci cache stabil: urutan properti argumen tidak mempengaruhi (model sering menukar urutan).
  _cacheKey(name, args) {
    const norm = (v) => {
      if (Array.isArray(v)) return v.map(norm);
      if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach((k) => { o[k] = norm(v[k]); }); return o; }
      return v;
    };
    try { return String(name) + '|' + JSON.stringify(norm(args === undefined ? null : args)); } catch (e) { return null; }
  },

  // Balapan promise vs batas waktu. Kenapa: fetch tanpa respons / retry 429 yang menumpuk tidak boleh menggantung
  // lebih dari batas keras. Timer SELALU dibersihkan (tidak menahan proses/test).
  _race(promise, ms, onTimeout, now, extSignal) {
    // Tanpa setTimeout (sandbox minimal) tidak ada tenggat keras — jalur lama S3434 tetap utuh.
    if (typeof setTimeout !== 'function' || typeof clearTimeout !== 'function') return promise;
    let t;
    const t0 = now();
    const lim = Math.max(1, ms);
    const timeout = new Promise((resolve) => {
      t = setTimeout(() => {
        // Penjaga: timer yang terpicu SEBELUM waktunya (setTimeout palsu/langsung-jalan di sandbox tes, tidak terjadi di
        // browser) diabaikan; kalau tidak, tenggat keras akan menolak semua panggilan. Toleransi kecil untuk jitter timer.
        if (now() - t0 < lim - Math.min(50, lim / 2)) return;
        try { if (onTimeout) onTimeout(); } catch (e) { void e; }
        resolve({ ok: false, errMsg: 'Waktu tunggu habis', code: 'timeout' });
      }, lim);
    });
    // S3444: Stop harus melepas balapan SEGERA walau panggilan yang menggantung tidak menghormati sinyal
    // (tanpa ini Stop menunggu sampai batas keras 150 dtk). Pendengar dilepas di finally.
    let onAbort = null;
    const stopped = new Promise((resolve) => {
      if (!extSignal || typeof extSignal.addEventListener !== 'function') return;
      const fin = () => resolve({ ok: false, errMsg: 'Dihentikan', code: 'aborted' });
      if (extSignal.aborted) { fin(); return; }
      onAbort = fin; extSignal.addEventListener('abort', onAbort);
    });
    return Promise.race([promise, timeout, stopped]).finally(() => { clearTimeout(t); if (onAbort) extSignal.removeEventListener('abort', onAbort); });
  },

  // S3444: ringkas hasil alat jadi jumlah baris untuk baris langkah (BUKAN isi data — privasi + hemat layar).
  _rows(result) {
    if (Array.isArray(result)) return result.length;
    if (result && typeof result === 'object') {
      for (const k of Object.keys(result)) if (Array.isArray(result[k])) return result[k].length;
    }
    return null;
  },

  async run(opts) {
    const o = Object.assign({}, AIToolLoop.DEFAULTS, opts || {});
    if (typeof o.callModel !== 'function' || typeof o.execute !== 'function' || typeof o.toolResultMsg !== 'function') {
      return { ok: false, errMsg: 'AIToolLoop: callModel/execute/toolResultMsg wajib diisi' };
    }
    const now = typeof o.now === 'function' ? o.now : () => Date.now();
    // Diagnosis: pemanggil boleh menyuntikkan; bila tidak, pakai AIToolLimits (ring buffer di memori) kalau modulnya ada.
    // Entri TIDAK memuat isi percakapan / angka — hanya provider, alat, durasi, status.
    const diag = (e) => {
      try {
        const f = typeof o.onDiag === 'function' ? o.onDiag : (typeof AIToolLimits !== 'undefined' ? AIToolLimits.record : null);
        if (f) f(Object.assign({ provider: o.provider || '' }, e));
      } catch (err) { void err; }
    };
    // S3443: callback langkah — galat ditelan supaya UI yang rusak tidak membatalkan jawaban.
    const step = (e) => { try { if (typeof o.onStep === 'function') o.onStep(e); } catch (err) { void err; } };
    // S3444: sinyal Stop dari pemanggil. Kenapa dicek di tiap titik: pembatalan harus berlaku sebelum alat berikutnya jalan.
    const ext = o.signal || null;
    const aborted = () => !!(ext && ext.aborted);
    const abortedRes = (rounds) => ({ ok: false, errMsg: 'Dihentikan', code: 'aborted', rounds, trace });
    const noCache = Array.isArray(o.noCache) ? o.noCache : [];
    const messages = Array.isArray(o.messages) ? o.messages.slice() : [];
    const trace = [];
    const cache = new Map();
    const t0 = now();
    let used = 0;
    let forcedBy = null; // 'anggaran' | 'waktu' — alasan alat dimatikan sebelum putaran terakhir
    const done = (r) => { diag({ kind: 'run', ms: now() - t0, ok: !!r.ok, rounds: r.rounds, status: r.status, code: r.code, forcedBy }); return r; };
    for (let round = 1; round <= o.maxRounds; round++) {
      if (aborted()) return done(abortedRes(round - 1));
      const elapsed = now() - t0;
      if (elapsed >= o.hardMs) return done({ ok: false, errMsg: 'Waktu tunggu habis', code: 'timeout', rounds: round - 1, trace });
      if (!forcedBy && used >= o.maxTotalResultChars) forcedBy = 'anggaran';
      if (!forcedBy && elapsed >= o.softMs) forcedBy = 'waktu';
      // Kenapa dua syarat tambahan: anggaran habis / lewat batas lunak -> model dipaksa menjawab dgn data yg sudah ada.
      const allowTools = round < o.maxRounds && !forcedBy;
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
      // S3444: Stop membatalkan panggilan jaringan yang sedang berjalan lewat AbortController per-panggilan yang sama.
      const onExt = () => { if (ac) ac.abort(); };
      if (ext && ac && typeof ext.addEventListener === 'function') ext.addEventListener('abort', onExt);
      step({ phase: 'model', state: 'start', round });
      const tm = now();
      let r;
      try {
        r = await AIToolLoop._race(Promise.resolve(o.callModel({ messages, allowTools, signal: ac ? ac.signal : undefined })), o.hardMs - elapsed, () => { if (ac) ac.abort(); }, now, ext);
      } finally {
        if (ext && typeof ext.removeEventListener === 'function') ext.removeEventListener('abort', onExt);
      }
      step({ phase: 'model', state: 'end', round, ms: now() - tm, ok: !!(r && r.ok) });
      // Dibatalkan pengguna: jangan diperlakukan sbg galat jaringan biasa (tidak ada failover/ulang).
      if (aborted()) return done(abortedRes(round));
      diag({ kind: 'model', round, ms: now() - tm, ok: !!(r && r.ok), status: r && r.status, code: r && r.code });
      if (!r || !r.ok) return done(Object.assign({ ok: false, errMsg: 'gagal' }, r || {}, { ok: false, rounds: round, trace }));
      const calls = allowTools && Array.isArray(r.toolCalls) ? r.toolCalls : [];
      if (!calls.length) return done({ ok: true, text: r.text || '', rounds: round, trace, forcedBy, resultChars: used });
      messages.push(r.assistantMsg);
      const batch = calls.slice(0, o.maxCallsPerRound);
      for (const call of batch) {
        if (aborted()) return done(abortedRes(round)); // S3444: alat berikutnya tidak dijalankan setelah Stop
        const ts = now();
        step({ phase: 'tool', state: 'start', round, name: call.name, args: call.args });
        const key = noCache.indexOf(call.name) >= 0 ? null : AIToolLoop._cacheKey(call.name, call.args);
        let s;
        let cached = false;
        let ok = true;
        let rows = null;
        if (used >= o.maxTotalResultChars) {
          // Anggaran habis di tengah putaran: tetap HARUS membalas tool_call (OpenAI menolak id tanpa balasan).
          s = JSON.stringify({ error: 'anggaran data alat habis, jawab dari data yang sudah ada' });
          ok = false;
        } else if (key && cache.has(key)) {
          s = cache.get(key); cached = true;
        } else {
          let result;
          try { result = await o.execute(call.name, call.args); } catch (e) { result = { error: (e && e.message) || 'gagal' }; }
          ok = !(result && typeof result === 'object' && result.error);
          rows = AIToolLoop._rows(result);
          s = AIToolLoop._stringify(result, o.maxResultChars);
          if (key && ok) cache.set(key, s); // hanya hasil sukses; galat bisa sementara
        }
        // Potong ke sisa anggaran total (cache menyimpan versi penuh; potongan hanya untuk pesan ini).
        const remain = o.maxTotalResultChars - used;
        if (s.length > remain) s = s.slice(0, Math.max(0, remain)) + '…[dipotong: batas total hasil alat]';
        used += s.length;
        trace.push({ round, name: call.name, ms: now() - ts, ok, cached });
        step({ phase: 'tool', state: 'end', round, name: call.name, args: call.args, ms: now() - ts, ok, cached, rows });
        diag({ kind: 'tool', round, name: call.name, ms: now() - ts, ok, cached });
        messages.push(o.toolResultMsg(call, s));
      }
      // Permintaan alat yg melebihi batas tetap HARUS dijawab (OpenAI menolak tool_call_id tanpa balasan).
      for (const call of calls.slice(o.maxCallsPerRound)) {
        messages.push(o.toolResultMsg(call, JSON.stringify({ error: 'melebihi batas alat per putaran, abaikan' })));
      }
    }
    return done({ ok: false, errMsg: 'loop alat melewati batas putaran', rounds: o.maxRounds, trace });
  },
};

if (typeof window !== 'undefined') window.AIToolLoop = AIToolLoop;
