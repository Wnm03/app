// E2E browser nyata (opt-in) S3437: chat Claude & Gemini memakai alat baca di balik saklar aiAgentV2.
//   BACKUP=/path/backup.json node e2e/s3437-agen-claude-gemini-browser.js     E2E_SHOTS=/dir untuk tangkapan layar
// Jaringan ke penyedia AI DIMOCK (sandbox tanpa internet): yang diuji = kode app asli (bundle produksi) di Chromium.
// Format respons mock ditulis tangan dari dokumentasi => perilaku API sungguhan tetap [VERIFIKASI] di HP.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const BACKUP = process.env.BACKUP;
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = BACKUP && fs.existsSync(BACKUP) ? JSON.parse(fs.readFileSync(BACKUP, 'utf8')) : null;
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 260) : '')); };
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3437-' + n + '.png') }); };
  const hits = [];
  let script = null; // fungsi (host, body, n) -> {status, body}
  await p.route(/api\.(anthropic|openai|groq)\.com|openrouter\.ai|generativelanguage\.googleapis\.com/, async (route) => {
    const u = route.request().url(); const host = new URL(u).host;
    const bodyTxt = route.request().postData() || '';
    let body = null; try { body = JSON.parse(bodyTxt); } catch (e) { void e; }
    hits.push({ host, url: u, body });
    const r = script ? script(host, body, hits.length) : { status: 200, body: {} };
    return route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body) });
  });
  const chatText = () => ev(() => (document.getElementById('chatBox') || document.body).innerText);
  const ask = async (q) => {
    await p.fill('#chatInput', q);
    await ev(() => { sendChat(); });
    await sleep(2500);
  };
  try {
    if (BK) {
      const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      for (let i = 0; i < 3 && !(await loaded()); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup 14 Des termuat (akun + >100 transaksi)', await loaded());
    }
    const accName = await ev(() => (D.accounts[0] || {}).name || '');

    // 1. modul ada di bundle produksi; saklar default mati
    ck('AIAgentProviders termuat di bundle', await ev(() => typeof AIAgentProviders === 'object' && typeof AIAgentProviders.canUse === 'function'));
    ck('Saklar default MATI: canUse(claude/gemini) = false', await ev(() => D.profile.aiAgentV2 !== true && !AIAgentProviders.canUse('claude') && !AIAgentProviders.canUse('gemini')));

    // 2. saklar di Pengaturan -> AI Asisten (UI nyata)
    await ev(() => { showPage('settings'); }); await sleep(500);
    await ev(() => { const b = document.querySelector('[data-action="setSettingsTab"][data-args*="profil"]'); if (b) b.click(); }); await sleep(300);
    await ev(() => { const c = document.getElementById('cardStgAi'); const head = c.querySelector('.card-collapse-head'); if (head.getAttribute('aria-expanded') !== 'true') head.click(); }); await sleep(500);
    const swState = await ev(() => { const el = document.getElementById('sAIAgentV2'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.closest('.setting-item').getBoundingClientRect(); return { checked: el.checked, vis: r.width > 0 && r.height > 0 }; });
    ck('Saklar "Agen AI" ada, terlihat, dan awalnya mati', swState && swState.vis && swState.checked === false, swState);
    await shot('01-saklar-agen');

    // 3. SAKLAR MATI: Claude memakai prompt penuh tanpa alat (= perilaku S3435)
    await ev(() => { D.profile.apiProvider = 'claude'; D.profile.apiKey = 'sk-ant-test'; D.profile.aiFailover = false; D.chatHistory = []; });
    script = () => ({ status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'jawaban-claude-lama' }] } });
    await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } }); await sleep(400);
    hits.length = 0; await ask('saldo semua akun?');
    const fullSystemLen = hits[0] && hits[0].body ? String(hits[0].body.system || '').length : 0;
    ck('Saklar mati: Claude 1 permintaan, TANPA tools, prompt penuh', hits.length === 1 && hits[0].body && !hits[0].body.tools && fullSystemLen > 3000, { n: hits.length, sysLen: fullSystemLen });
    ck('Saklar mati: jawaban tampil di chat', /jawaban-claude-lama/.test(await chatText()));

    // 4. NYALAKAN saklar lewat UI nyata
    await ev(() => showPage('settings')); await sleep(400);
    await ev(() => { const t = document.getElementById('sAIAgentV2'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(400);
    ck('Saklar menyimpan D.profile.aiAgentV2 = true; canUse(claude)=true; canUse(groq)=false', await ev(() => D.profile.aiAgentV2 === true && AIAgentProviders.canUse('claude') && !AIAgentProviders.canUse('groq')));

    // 5. CLAUDE beralat: tool_use -> hasil alat nyata (backup) -> jawaban
    await ev(() => { D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    script = (host, body, n) => {
      const hasResult = JSON.stringify(body.messages || []).includes('tool_result');
      return hasResult
        ? { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'jawaban-claude-alat' }] } }
        : { status: 200, body: { stop_reason: 'tool_use', content: [{ type: 'text', text: 'cek saldo' }, { type: 'tool_use', id: 'toolu_e2e1', name: 'get_account_balances', input: {} }] } };
    };
    await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } }); await sleep(400);
    hits.length = 0; await ask('saldo semua akun?');
    const c1 = hits[0] && hits[0].body, c2 = hits[1] && hits[1].body;
    ck('Claude+saklar: 2 permintaan (tool_use lalu jawaban)', hits.length === 2, hits.map((h) => h.host));
    ck('Putaran 1: tools + tool_choice auto + prompt HEMAT (jauh lebih pendek dari prompt penuh)', c1 && Array.isArray(c1.tools) && c1.tools.length >= 10 && c1.tool_choice && c1.tool_choice.type === 'auto' && String(c1.system).length < fullSystemLen / 2, { sysLen: c1 && String(c1.system).length, full: fullSystemLen });
    const lastMsg = c2 && c2.messages[c2.messages.length - 1];
    ck('Putaran 2: giliran model utuh + tool_result berisi saldo NYATA dari backup', c2 && c2.messages.some((m) => m.role === 'assistant' && Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_use')) && lastMsg && lastMsg.role === 'user' && Array.isArray(lastMsg.content) && lastMsg.content[0].type === 'tool_result' && String(lastMsg.content[0].content).includes(accName), lastMsg && String(lastMsg.content[0] && lastMsg.content[0].content).slice(0, 120));
    ck('Jawaban akhir tampil di chat', /jawaban-claude-alat/.test(await chatText()));
    await shot('02-chat-claude-alat');

    // 6. GEMINI beralat
    await ev(() => { D.profile.apiProvider = 'gemini'; D.profile.apiKey = 'AIza-test'; D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    script = (host, body) => {
      const hasResp = JSON.stringify(body.contents || []).includes('functionResponse');
      return hasResp
        ? { status: 200, body: { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'jawaban-gemini-alat' }] } }] } }
        : { status: 200, body: { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ functionCall: { name: 'get_account_balances', args: {} }, thoughtSignature: 'SIG-E2E' }] } }] } };
    };
    hits.length = 0; await ask('saldo semua akun?');
    const g1 = hits[0] && hits[0].body, g2 = hits[1] && hits[1].body;
    ck('Gemini+saklar: 2 permintaan; putaran 1 membawa functionDeclarations + mode AUTO', hits.length === 2 && g1 && g1.tools && g1.tools[0].functionDeclarations.length >= 10 && g1.toolConfig.functionCallingConfig.mode === 'AUTO', hits.map((h) => h.host));
    const gm = g2 && g2.contents;
    ck('Putaran 2: parts model utuh (thoughtSignature) + functionResponse berisi saldo NYATA', gm && gm.some((c) => c.role === 'model' && c.parts[0].thoughtSignature === 'SIG-E2E') && JSON.stringify(gm[gm.length - 1]).includes('functionResponse') && JSON.stringify(gm[gm.length - 1]).includes(accName));
    ck('Key Gemini lewat header (bukan query)', hits.every((h) => !/[?&]key=/.test(h.url)));
    ck('Jawaban Gemini tampil di chat', /jawaban-gemini-alat/.test(await chatText()));

    // 7. 400 pada jalur beralat -> turun ke prompt penuh utk permintaan itu saja
    await ev(() => { D.profile.apiProvider = 'claude'; D.profile.apiKey = 'sk-ant-test'; D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    script = (host, body) => (body.tools ? { status: 400, body: { error: { message: 'tools.0.input_schema: tidak valid' } } } : { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'jawaban-prompt-penuh' }] } });
    hits.length = 0; await ask('saldo semua akun?');
    ck('400 pada alat -> 2 permintaan: beralat (ditolak) lalu prompt penuh tanpa alat', hits.length === 2 && hits[0].body.tools && !hits[1].body.tools && String(hits[1].body.system).length > 3000, hits.map((h) => !!(h.body && h.body.tools)));
    ck('Jawaban dari prompt penuh tampil; tidak ada galat ke pengguna', /jawaban-prompt-penuh/.test(await chatText()) && !/Gagal hubungi/.test(await chatText()));

    // 8. 429 pada jalur beralat TIDAK memicu fallback prompt penuh (satu permintaan, galat ramah)
    await ev(() => { D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    script = () => ({ status: 429, body: { error: { message: 'rate limit' } } });
    hits.length = 0; await ask('saldo semua akun?');
    ck('429 -> 1 permintaan saja (tanpa ulang ke provider yang sama) + pesan galat', hits.length === 1 && /Gagal hubungi Claude/.test(await chatText()), hits.length);

    // 9. saklar bertahan setelah reload; ChatGPT (OpenAI-compat) tidak terpengaruh
    await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    ck('Setelah reload: aiAgentV2 tetap true', await ev(() => D.profile.aiAgentV2 === true));
    await ev(() => { D.profile.apiProvider = 'groq'; D.profile.apiKey = 'gsk-test'; D.chatHistory = []; });
    script = () => ({ status: 200, body: { choices: [{ message: { content: 'jawaban-groq' } }] } });
    await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } }); await sleep(400);
    hits.length = 0; await ask('halo');
    ck('Groq tetap jalur OpenAI-compat (body "tools" format function, bukan Claude/Gemini)', hits.length === 1 && hits[0].host === 'api.groq.com' && hits[0].body.tools && hits[0].body.tools[0].type === 'function', hits.map((h) => h.host));

    // 10. matikan saklar -> kembali ke prompt penuh
    await ev(() => { D.profile.aiAgentV2 = false; D.profile.apiProvider = 'claude'; D.profile.apiKey = 'sk-ant-test'; D.chatHistory = []; });
    script = () => ({ status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok-lama' }] } });
    hits.length = 0; await ask('halo');
    ck('Saklar dimatikan lagi: Claude kembali tanpa alat (rollback = matikan saklar)', hits.length === 1 && !hits[0].body.tools);

    const real = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada pageerror/console error JS', real.length === 0, real);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
