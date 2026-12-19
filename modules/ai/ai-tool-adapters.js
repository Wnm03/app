// ai-tool-adapters.js — S3436 (Fase A agen AI): adaptor alat (function-calling) lintas provider.
//
// KENAPA ADA: AIToolLoop sudah generik, tapi format kawat tiap provider beda:
//   - OpenAI-compat (ChatGPT/Groq/OpenRouter): tools=[{type:'function',function:{...}}], balasan alat role:'tool'.
//   - Claude: tools=[{name,description,input_schema}], panggilan = blok `tool_use`, hasil = blok `tool_result`
//     di SATU pesan user.
//   - Gemini: tools=[{functionDeclarations:[...]}], panggilan = part `functionCall`, hasil = part `functionResponse`.
// Modul ini MURNI (tanpa DOM/fetch/D) dan BELUM dipakai jalur produksi selain AIReadTools.specs() (output
// OpenAI identik dgn sebelumnya). Pemakaian Claude/Gemini menyusul di sesi S3437 (saklar aiAgentV2).
//
// Format "netral" alat: { name, description, parameters:<JSON Schema object> }. Semua fungsi juga menerima
// bentuk OpenAI ({type:'function',function:{...}}) supaya AIReadTools.specs() bisa langsung diumpankan.
//
// Butir bertanda [VERIFIKASI] bergantung pada perilaku API sungguhan (sandbox tanpa internet): cek dokumentasi
// resmi + uji di HP sebelum diandalkan.

const AIToolAdapters = {
  // Nama alat yang diterima ketiga provider: huruf/angka/_/-, maks 64 (OpenAI & Claude). Gemini lebih longgar,
  // jadi aturan ini aman untuk semuanya.
  NAME_RE: /^[A-Za-z0-9_-]{1,64}$/,

  // Kata kunci JSON Schema yang DIBUANG utk Gemini (subset OpenAPI saja; yang tak dikenal membuat request 400). [VERIFIKASI]
  _GEMINI_DROP: ['$schema', '$id', '$ref', '$defs', 'definitions', 'additionalProperties', 'default', 'examples',
    'title', 'const', 'patternProperties', 'pattern', 'format', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
    'uniqueItems', 'oneOf', 'allOf', 'not', 'if', 'then', 'else'],

  // Keluarga format kawat. Mirror cabang callAIProviderOnce: gemini -> gemini; compat (openai/groq/openrouter)
  // -> openai; selain itu (claude) -> claude.
  family(provider) {
    const p = String(provider || '').toLowerCase();
    if (p === 'gemini') return 'gemini';
    if (p === 'claude' || p === 'anthropic') return 'claude';
    if (typeof AIFailover !== 'undefined' && AIFailover && typeof AIFailover.isCompat === 'function') {
      try { if (AIFailover.isCompat(p)) return 'openai'; } catch (e) { void e; }
    }
    if (p === 'openai' || p === 'groq' || p === 'openrouter') return 'openai';
    return 'claude';
  },

  // ---- Alat ----

  // Terima format netral / OpenAI -> kembalikan netral {name, description, parameters}.
  _neutral(t) {
    const src = (t && t.function && typeof t.function === 'object') ? t.function : (t || {});
    let params = src.parameters || src.input_schema || src.schema;
    if (!params || typeof params !== 'object') params = { type: 'object', properties: {} };
    return { name: String(src.name || ''), description: String(src.description || ''), parameters: params };
  },
  _list(tools) { return (Array.isArray(tools) ? tools : []).map(AIToolAdapters._neutral).filter(t => t.name); },

  toOpenAI(tools) {
    // parameters diteruskan APA ADANYA (referensi sama) -> keluaran AIReadTools.specs() tidak berubah sedikit pun.
    return AIToolAdapters._list(tools).map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  },

  toClaude(tools) {
    // Claude mewajibkan input_schema bertipe object.
    return AIToolAdapters._list(tools).map(t => {
      const sch = Object.assign({ type: 'object', properties: {} }, t.parameters);
      if (!sch.properties || typeof sch.properties !== 'object') sch.properties = {};
      return { name: t.name, description: t.description, input_schema: sch };
    });
  },

  // Bersihkan JSON Schema ke subset yang diterima Gemini. Tidak memutasi input (salin dalam).
  _geminiSchema(node) {
    if (Array.isArray(node)) return node.map(AIToolAdapters._geminiSchema);
    if (!node || typeof node !== 'object') return node;
    const out = {};
    Object.keys(node).forEach((k) => {
      if (AIToolAdapters._GEMINI_DROP.indexOf(k) >= 0) return;
      if (k === 'properties' && node.properties && typeof node.properties === 'object') {
        out.properties = {};
        Object.keys(node.properties).forEach((pk) => { out.properties[pk] = AIToolAdapters._geminiSchema(node.properties[pk]); });
      } else if (k === 'items') out.items = AIToolAdapters._geminiSchema(node.items);
      else out[k] = node[k];
    });
    // type berupa larik (['string','null']) -> ambil tipe pertama bukan-null + nullable. [VERIFIKASI]
    if (Array.isArray(out.type)) {
      const real = out.type.filter(x => x !== 'null');
      if (out.type.indexOf('null') >= 0) out.nullable = true;
      out.type = real[0] || 'string';
    }
    // enum non-string ditolak Gemini -> buang enum, pindahkan nilai ke deskripsi supaya model tetap tahu. [VERIFIKASI]
    if (Array.isArray(out.enum) && out.enum.some(v => typeof v !== 'string')) {
      out.description = (out.description ? out.description + ' ' : '') + 'Nilai yang diizinkan: ' + out.enum.join(', ') + '.';
      delete out.enum;
    }
    // required hanya boleh menyebut properti yang ada.
    if (Array.isArray(out.required)) {
      const props = out.properties || {};
      out.required = out.required.filter(r => Object.prototype.hasOwnProperty.call(props, r));
      if (!out.required.length) delete out.required;
    }
    return out;
  },

  toGemini(tools) {
    const decls = AIToolAdapters._list(tools).map((t) => {
      const d = { name: t.name, description: t.description };
      const sch = AIToolAdapters._geminiSchema(t.parameters);
      // Gemini menolak parameters object tanpa properti -> alat tanpa argumen: parameters dihilangkan. [VERIFIKASI]
      if (sch && sch.properties && Object.keys(sch.properties).length) d.parameters = sch;
      return d;
    });
    return decls.length ? [{ functionDeclarations: decls }] : [];
  },

  // Daftar masalah (string) bila alat tidak aman dikirim ke provider mana pun; kosong = valid.
  validate(tools) {
    const problems = [];
    const seen = {};
    (Array.isArray(tools) ? tools : []).forEach((raw, i) => {
      const t = AIToolAdapters._neutral(raw);
      const tag = t.name || ('#' + i);
      if (!AIToolAdapters.NAME_RE.test(t.name)) problems.push(tag + ': nama alat tidak valid');
      if (seen[t.name]) problems.push(tag + ': nama alat ganda');
      seen[t.name] = true;
      if (!t.description) problems.push(tag + ': deskripsi kosong');
      if (t.parameters.type !== 'object') problems.push(tag + ': parameters harus bertipe object');
    });
    return problems;
  },

  // Potongan body request yang mengatur alat. allowTools=false = putaran terakhir (model dipaksa menjawab teks).
  // KENAPA bukan sekadar "hapus tools": Claude menolak request yang memuat blok tool_use/tool_result tanpa
  // `tools`; jadi alat tetap dikirim + tool_choice 'none'. Gemini: mode NONE. OpenAI: tools dihilangkan
  // (perilaku S3434/S3435 dipertahankan). [VERIFIKASI] tool_choice 'none' Claude & mode NONE Gemini.
  toolControl(provider, tools, allowTools) {
    const fam = AIToolAdapters.family(provider);
    const list = AIToolAdapters._list(tools);
    if (!list.length) return {};
    if (fam === 'openai') return allowTools ? { tools: AIToolAdapters.toOpenAI(list) } : {};
    if (fam === 'claude') return { tools: AIToolAdapters.toClaude(list), tool_choice: { type: allowTools ? 'auto' : 'none' } };
    return { tools: AIToolAdapters.toGemini(list), toolConfig: { functionCallingConfig: { mode: allowTools ? 'AUTO' : 'NONE' } } };
  },

  // ---- Balasan model ----

  _safeObj(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; },

  // Ubah body JSON balasan provider -> bentuk yang diminta AIToolLoop.callModel:
  //   { ok:true, text, toolCalls:[{id,name,args}], assistantMsg, finish }  atau  { ok:false, errMsg }
  // `data` = body JSON respons (sudah di-parse), BUKAN objek fetch.
  parseResponse(provider, data) {
    const fam = AIToolAdapters.family(provider);
    if (!data || typeof data !== 'object') return { ok: false, errMsg: 'respons kosong' };
    if (fam === 'openai') return AIToolAdapters._parseOpenAI(data);
    if (fam === 'claude') return AIToolAdapters._parseClaude(data);
    return AIToolAdapters._parseGemini(data);
  },

  parseCalls(provider, data) {
    const r = AIToolAdapters.parseResponse(provider, data);
    return r.ok ? r.toolCalls : [];
  },

  _parseOpenAI(data) {
    const choice = (data.choices && data.choices[0]) || {};
    const msg = choice.message || {};
    const valid = (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).filter(c => c && c.function && c.function.name);
    const toolCalls = valid.map((c, i) => {
      let args = {}; let badArgs = false;
      try { args = AIToolAdapters._safeObj(JSON.parse(c.function.arguments || '{}')); } catch (e) { badArgs = true; void e; }
      const call = { id: c.id || ('call_' + i + '_' + c.function.name), name: c.function.name, args };
      if (badArgs) call.badArgs = true;
      return call;
    });
    // Hanya panggilan valid yang dikirim balik: setiap tool_call_id HARUS dibalas (OpenAI menolak yang tidak).
    const assistantMsg = { role: 'assistant', content: msg.content || null };
    if (valid.length) assistantMsg.tool_calls = valid.map((c, i) => Object.assign({}, c, { id: c.id || ('call_' + i + '_' + c.function.name) }));
    return { ok: true, text: String(msg.content || '').trim(), toolCalls, assistantMsg, finish: choice.finish_reason || null };
  },

  _parseClaude(data) {
    const blocks = Array.isArray(data.content) ? data.content : [];
    const text = blocks.filter(b => b && b.type === 'text').map(b => b.text || '').join('\n').trim();
    const truncated = data.stop_reason === 'max_tokens';
    // Blok tool_use yang terpotong max_tokens bisa berisi input setengah jadi -> diabaikan, bukan dieksekusi. [VERIFIKASI]
    const toolCalls = truncated ? [] : blocks.filter(b => b && b.type === 'tool_use' && b.name)
      .map((b, i) => ({ id: b.id || ('toolu_' + i + '_' + b.name), name: b.name, args: AIToolAdapters._safeObj(b.input) }));
    // Giliran model disimpan UTUH (termasuk blok lain mis. thinking/server_tool_use): Claude mewajibkan blok
    // itu dikirim balik apa adanya agar tool_result cocok.
    return { ok: true, text, toolCalls, assistantMsg: { role: 'assistant', content: blocks }, finish: data.stop_reason || null, truncated };
  },

  _parseGemini(data) {
    const cand = (data.candidates && data.candidates[0]) || null;
    if (!cand) {
      const why = data.promptFeedback && data.promptFeedback.blockReason;
      return { ok: false, errMsg: why ? ('permintaan diblokir model (' + why + ')') : 'model tidak memberi jawaban' };
    }
    if (cand.finishReason === 'MALFORMED_FUNCTION_CALL') return { ok: false, errMsg: 'model mengirim panggilan alat yang tidak valid' };
    const parts = (cand.content && Array.isArray(cand.content.parts)) ? cand.content.parts : [];
    // Bagian "pikiran" (thought:true) bukan jawaban untuk pengguna.
    const text = parts.filter(p => p && typeof p.text === 'string' && p.thought !== true).map(p => p.text).join('\n').trim();
    const toolCalls = [];
    parts.forEach((p) => {
      if (!p || !p.functionCall || !p.functionCall.name) return;
      const fc = p.functionCall;
      const call = { id: fc.id || ('gcall_' + toolCalls.length + '_' + fc.name), name: fc.name, args: AIToolAdapters._safeObj(fc.args) };
      if (fc.id) call.nativeId = fc.id;
      toolCalls.push(call);
    });
    // Giliran model disimpan UTUH (parts apa adanya): Gemini versi baru dapat membawa thoughtSignature yang harus
    // dikirim balik; jangan direkonstruksi. [VERIFIKASI]
    return { ok: true, text, toolCalls, assistantMsg: { role: 'model', parts }, finish: cand.finishReason || null };
  },

  // ---- Hasil alat ----

  // Satu pesan hasil untuk satu panggilan (bentuk yang diminta AIToolLoop.toolResultMsg).
  toolResultMsg(provider, call, contentStr) {
    const fam = AIToolAdapters.family(provider);
    const content = String(contentStr == null ? '' : contentStr);
    if (fam === 'openai') return { role: 'tool', tool_call_id: call.id, content };
    if (fam === 'claude') return { role: 'user', content: [{ type: 'tool_result', tool_use_id: call.id, content }] };
    // Gemini: response harus objek (Struct). Hasil alat berupa string JSON (bisa terpotong '…[dipotong]').
    let resp;
    try {
      const parsed = JSON.parse(content);
      resp = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : { result: parsed };
    } catch (e) { resp = { result: content }; void e; }
    const fr = { name: call.name, response: resp };
    if (call.nativeId) fr.id = call.nativeId;
    return { role: 'user', parts: [{ functionResponse: fr }] };
  },

  // Gabungkan pesan hasil-alat yang berurutan jadi SATU giliran (Claude & Gemini mewajibkan semua hasil dari satu
  // putaran berada di giliran user yang sama). OpenAI: tidak berubah. Tidak memutasi input.
  mergeToolResults(provider, messages) {
    const fam = AIToolAdapters.family(provider);
    const src = Array.isArray(messages) ? messages : [];
    if (fam === 'openai') return src.slice();
    const key = fam === 'claude' ? 'content' : 'parts';
    const kind = fam === 'claude' ? 'tool_result' : 'functionResponse';
    const isResultTurn = (m) => !!m && m.role === 'user' && Array.isArray(m[key]) && m[key].length > 0 &&
      m[key].every(b => b && (fam === 'claude' ? b.type === kind : !!b[kind]));
    const out = [];
    src.forEach((m) => {
      const last = out[out.length - 1];
      if (isResultTurn(m) && last && isResultTurn(last)) last[key] = last[key].concat(m[key]);
      else out.push(isResultTurn(m) ? Object.assign({}, m, { [key]: m[key].slice() }) : m);
    });
    return out;
  },
};

if (typeof window !== 'undefined') window.AIToolAdapters = AIToolAdapters;
