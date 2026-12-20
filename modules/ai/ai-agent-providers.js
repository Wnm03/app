// ai-agent-providers.js — S3437 (Fase A agen AI): loop alat (function-calling) untuk Claude dan Gemini.
//
// KENAPA ADA: sejak S3434/S3435 hanya provider berformat OpenAI (ChatGPT/Groq/OpenRouter) yang memakai prompt hemat
// + alat baca (callOpenAIWithTools). Claude & Gemini masih memakai prompt penuh (seluruh data keuangan dikirim tiap
// pesan). Modul ini memberi mereka jalur yang sama, memakai AIToolLoop + AIToolAdapters (S3436) apa adanya.
//
// DI BALIK SAKLAR: D.profile.aiAgentV2 (default MATI). Mati / modul pendukung tak ada -> canUse() false -> chat
// berjalan persis seperti S3435 (prompt penuh). Jalur provider berformat OpenAI TIDAK disentuh oleh modul ini.
//
// Aturan fallback (rencana S3437): bila model/provider menolak permintaan beralat dengan HTTP 400 (mis. skema alat
// tak diterima model itu), turun ke prompt penuh UNTUK PERMINTAAN ITU SAJA. Kenapa hanya 400: 429/5xx/401/403 bukan
// salah alat -> diteruskan apa adanya ke failover S3435 (provider lain), bukan diulang ke provider yang sama.
//
// Ketergantungan global (dari bundle): AIToolLoop, AIToolAdapters, AIReadTools; opsional geminiModelChain(),
// geminiRetryDelayMs() dari ai-chat.js (ada cadangan bila tak ada, supaya modul bisa diuji sendiri).
// Butir [VERIFIKASI] bergantung API sungguhan (sandbox tanpa internet) -> uji di HP.

const AIAgentProviders = {
  CLAUDE_MODEL: 'claude-sonnet-4-6', // sama dgn callAIProviderOnce (jangan menebak model lain)
  CLAUDE_URL: 'https://api.anthropic.com/v1/messages',
  GEMINI_BASE: 'https://generativelanguage.googleapis.com/v1beta/models/',
  _GEMINI_FALLBACK_CHAIN: ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'], // S3446: sama dgn GEMINI_MODEL_CHAIN (ai-chat.js)

  enabled() { return !!(typeof D !== 'undefined' && D && D.profile && D.profile.aiAgentV2 === true); },

  _depsOk() {
    return typeof AIToolLoop !== 'undefined' && typeof AIToolAdapters !== 'undefined' && typeof AIReadTools !== 'undefined';
  },

  // Hanya keluarga claude/gemini; provider berformat OpenAI punya jalurnya sendiri (callOpenAIWithTools).
  supports(provider) {
    if (!AIAgentProviders._depsOk()) return false;
    const f = AIToolAdapters.family(provider);
    return f === 'claude' || f === 'gemini';
  },

  canUse(provider) { return AIAgentProviders.enabled() && AIAgentProviders.supports(provider); },

  // Hanya HTTP 400 yang dianggap "permintaan beralat ditolak". Tanpa status (koneksi) / 401 / 403 / 429 / 5xx -> bukan.
  shouldFallback(r) { return !!(r && r.ok === false && Number(r.status) === 400); },

  _geminiChain() {
    try { if (typeof geminiModelChain === 'function') { const c = geminiModelChain(); if (Array.isArray(c) && c.length) return c; } } catch (e) { void e; }
    return AIAgentProviders._GEMINI_FALLBACK_CHAIN.slice();
  },
  _geminiRetryMs(data) {
    try { if (typeof geminiRetryDelayMs === 'function') return geminiRetryDelayMs(data) || 0; } catch (e) { void e; }
    return 0;
  },

  // ---- Format pesan ----

  // Riwayat chat {role,content:string} -> contents Gemini. Pesan yang sudah berbentuk Gemini ({parts}) dibiarkan.
  _toGeminiContents(msgs) {
    return (Array.isArray(msgs) ? msgs : []).map((m) => {
      if (m && Array.isArray(m.parts)) return m;
      return { role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user', parts: [{ text: String(m.content == null ? '' : m.content) }] };
    });
  },
  // Riwayat chat -> pesan Claude. Pesan yang content-nya sudah larik blok (giliran model / tool_result) dibiarkan.
  _toClaudeMsgs(msgs) {
    return (Array.isArray(msgs) ? msgs : []).map((m) => {
      if (m && Array.isArray(m.content)) return m;
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content == null ? '' : m.content) };
    });
  },

  // ---- Penyusun body (murni; diuji tanpa jaringan) ----

  buildClaudeBody(systemPrompt, msgs, tools, allowTools, maxTokens) {
    const A = AIToolAdapters;
    const body = {
      model: AIAgentProviders.CLAUDE_MODEL,
      max_tokens: maxTokens || 4096,
      system: systemPrompt,
      // Semua tool_result satu putaran harus ada di SATU giliran user (adaptor S3436). [VERIFIKASI]
      messages: A.mergeToolResults('claude', AIAgentProviders._toClaudeMsgs(msgs)),
    };
    return Object.assign(body, A.toolControl('claude', tools, allowTools));
  },

  buildGeminiBody(systemPrompt, msgs, tools, allowTools, maxTokens) {
    const A = AIToolAdapters;
    const body = {
      system_instruction: { parts: [{ text: systemPrompt }] },
      // Konversi dulu ke bentuk Gemini, baru digabung (mergeToolResults mengenali part functionResponse).
      contents: A.mergeToolResults('gemini', AIAgentProviders._toGeminiContents(msgs)),
      generationConfig: { maxOutputTokens: maxTokens || 4096 },
    };
    return Object.assign(body, A.toolControl('gemini', tools, allowTools));
  },

  // ---- Satu panggilan model (dipakai AIToolLoop.callModel) ----

  // S3439: satu pintu jaringan. Dengan AIToolLimits -> ada batas waktu 45 dtk + galat ramah + key disamarkan.
  // Tanpa modul itu (mis. tes yang memuat modul ini sendirian) -> fetch biasa seperti S3437. Selalu {ok,status,data,errMsg,code}.
  async _fj(url, init, signal) {
    if (typeof AIToolLimits !== 'undefined') return AIToolLimits.fetchJson(url, init, 0, signal);
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, status: res.status, data } : { ok: false, status: res.status, data, errMsg: (data && data.error && data.error.message) || ('HTTP ' + res.status) };
  },

  async _claudeCall(apiKey, body, signal) {
    // Header disalin persis dari callAIProviderOnce (cabang Claude).
    const x = await AIAgentProviders._fj(AIAgentProviders.CLAUDE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify(body),
    }, signal);
    if (!x.ok) return { ok: false, errMsg: x.errMsg, status: x.status, code: x.code };
    return AIToolAdapters.parseResponse('claude', x.data);
  },

  // Gemini: daftar model berurutan seperti callAIProviderOnce (429 dgn retryDelay pendek diulang 1x; 404/503/429 lanjut
  // model berikutnya). Model yang berhasil diingat (`st.model`) dan dicoba duluan di putaran berikutnya supaya satu
  // percakapan alat tidak berpindah model di tengah jalan (thoughtSignature terikat giliran model). [VERIFIKASI]
  async _geminiCall(apiKey, body, st, signal) {
    const base = AIAgentProviders._geminiChain();
    const chain = st && st.model ? [st.model].concat(base.filter((m) => m !== st.model)) : base;
    let last = { ok: false, errMsg: 'tidak ada model Gemini yang bisa dipakai' };
    for (const model of chain) {
      const url = AIAgentProviders.GEMINI_BASE + model + ':generateContent';
      for (let attempt = 0; attempt < 2; attempt++) {
        const x = await AIAgentProviders._fj(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body) }, signal);
        const data = x.data;
        if (x.ok) {
          const p = AIToolAdapters.parseResponse('gemini', data);
          if (!p.ok) return Object.assign({}, p, { status: 400, parseError: true, model }); // 400 -> turun ke prompt penuh
          if (st) st.model = model;
          return Object.assign({}, p, { model });
        }
        last = { ok: false, errMsg: x.errMsg, status: x.status, code: x.code, model };
        // S3439: timeout/putus/dihentikan -> jangan mencoba model lain di provider yang sama (tiap percobaan bisa 45 dtk lagi).
        if (x.code) return last;
        if (x.status === 429 && attempt === 0) {
          const wait = AIAgentProviders._geminiRetryMs(data);
          if (wait > 0 && wait <= 20000) { await new Promise((r) => setTimeout(r, wait)); continue; }
        }
        break;
      }
      if (last.status !== 429 && last.status !== 404 && last.status !== 503) break;
    }
    return last;
  },

  // ---- Chat beralat ----

  // Return sama dengan callOpenAIWithTools: {ok,text,rounds,trace} / {ok:false,errMsg,status}.
  async callWithTools(provider, apiKey, systemPrompt, messages, opts) {
    if (!apiKey) return { ok: false, errMsg: 'no_api_key' };
    if (!AIAgentProviders.supports(provider)) return { ok: false, errMsg: 'modul alat AI belum dimuat' };
    const A = AIToolAdapters;
    const fam = A.family(provider);
    const maxTokens = (opts && opts.maxTokens) || 4096;
    // S3438: alat usulan aksi ditambahkan ke daftar alat baca; usulan ditampung (tidak menulis) dan dikembalikan di r.proposals.
    const _wp = typeof AIWriteProposals !== 'undefined' ? AIWriteProposals : null;
    if (_wp) _wp.reset();
    const tools = AIReadTools.neutralSpecs().concat(_wp ? [_wp.neutralSpec()] : []);
    const st = {};
    try {
      const _res = await AIToolLoop.run({
        provider, // S3439: untuk diagnosis
        signal: opts && opts.signal, onStep: opts && opts.onStep, // S3443/S3444: baris langkah + Stop (opsional)
        noCache: _wp ? [_wp.NAME] : [], // S3439: usulan aksi tidak boleh di-cache (tiap panggilan = usulan sendiri; dedup di AIWriteProposals)
        messages: (Array.isArray(messages) ? messages : []).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
        execute: (name, args) => ((_wp && name === _wp.NAME) ? _wp.propose(args) : AIReadTools.execute(name, args)),
        toolResultMsg: (call, content) => A.toolResultMsg(provider, call, content),
        callModel: async ({ messages: msgs, allowTools, signal }) => (fam === 'claude'
          ? AIAgentProviders._claudeCall(apiKey, AIAgentProviders.buildClaudeBody(systemPrompt, msgs, tools, allowTools, maxTokens), signal)
          : AIAgentProviders._geminiCall(apiKey, AIAgentProviders.buildGeminiBody(systemPrompt, msgs, tools, allowTools, maxTokens), st, signal)),
      });
      if (_wp && _res && typeof _res === 'object') _res.proposals = _wp.take();
      return _res;
    } catch (e) {
      return { ok: false, errMsg: (e && e.message) || 'koneksi bermasalah' };
    }
  },

  // Titik masuk dari _chatOne: coba jalur beralat; bila ditolak 400, panggil opts.fallback() (prompt penuh) SEKALI.
  async run(provider, apiKey, leanPrompt, messages, opts) {
    const r = await AIAgentProviders.callWithTools(provider, apiKey, leanPrompt, messages, opts);
    if (!AIAgentProviders.shouldFallback(r) || !opts || typeof opts.fallback !== 'function') return r;
    // S3439: catat di diagnosis bahwa permintaan ini turun ke prompt penuh (alasan umum: model menolak skema alat).
    if (typeof AIToolLimits !== 'undefined') AIToolLimits.record({ kind: 'fallback', provider, ok: false, status: r.status, ms: 0 });
    const fb = await opts.fallback();
    if (fb && typeof fb === 'object') fb.agentFallback = true; // penanda utk diagnosis (S3439)
    return fb;
  },
};

if (typeof window !== 'undefined') window.AIAgentProviders = AIAgentProviders;
