// E2E browser nyata (opt-in) S3436: AIToolAdapters ada di bundle B, 10 alat baca valid & terkonversi untuk
// OpenAI/Claude/Gemini pada data backup nyata, hasil alat nyata (read-only) lolos adaptor Gemini/Claude,
// dan chat produksi (Groq via mock) tidak berubah.
//   BACKUP=/path/backup.json node e2e/s3436-adaptor-alat-browser.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
const BACKUP = process.env.BACKUP;
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = BACKUP && fs.existsSync(BACKUP) ? JSON.parse(fs.readFileSync(BACKUP, 'utf8')) : null;
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); };
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  try {
    if (BK) {
      const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      for (let i = 0; i < 3 && !(await loaded()); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup termuat (akun + >100 transaksi)', await loaded());
    }
    ck('AIToolAdapters termuat di bundle & diekspos ke window', await ev(() => typeof AIToolAdapters === 'object' && window.AIToolAdapters === AIToolAdapters));
    ck('10 alat baca netral & valid untuk ketiga provider', await ev(() => { const n = AIReadTools.neutralSpecs(); return n.length === 10 && AIToolAdapters.validate(n).length === 0; }));
    const conv = await ev(() => { const n = AIReadTools.neutralSpecs(); return { o: AIToolAdapters.toOpenAI(n).length, c: AIToolAdapters.toClaude(n).length, g: AIToolAdapters.toGemini(n)[0].functionDeclarations.length, same: JSON.stringify(AIReadTools.specs()) === JSON.stringify(AIToolAdapters.toOpenAI(n)) }; });
    ck('Konversi 10 alat: OpenAI=Claude=Gemini=10 & specs() identik', conv.o === 10 && conv.c === 10 && conv.g === 10 && conv.same, conv);
    // Hasil alat NYATA dari data backup masuk ke format Claude/Gemini tanpa error & tanpa mutasi D
    const real = await ev(async () => {
      const before = JSON.stringify(D);
      const out = {};
      for (const name of ['get_account_balances', 'get_net_worth', 'get_bills']) {
        const r = AIReadTools.execute(name, {});
        const s = JSON.stringify(r);
        const cl = AIToolAdapters.toolResultMsg('claude', { id: 't_' + name, name }, s);
        const ge = AIToolAdapters.toolResultMsg('gemini', { id: 'g_' + name, name }, s);
        out[name] = { len: s.length, claudeOk: cl.content[0].type === 'tool_result', geminiObj: typeof ge.parts[0].functionResponse.response === 'object' && !Array.isArray(ge.parts[0].functionResponse.response) };
      }
      return { out, dUnchanged: JSON.stringify(D) === before };
    });
    ck('Hasil alat nyata -> tool_result Claude & functionResponse Gemini valid, D tidak berubah', real.dUnchanged && Object.values(real.out).every((x) => x.len > 2 && x.claudeOk && x.geminiObj), real);
    const dec = await ev(() => { const g = AIToolAdapters.toGemini(AIReadTools.neutralSpecs())[0].functionDeclarations; const bad = []; const walk = (n, w) => { if (n && typeof n === 'object') { ['additionalProperties', 'default', '$schema'].forEach((k) => { if (k in n) bad.push(w + '.' + k); }); Object.keys(n).forEach((k) => walk(n[k], w + '.' + k)); } }; g.forEach((d) => walk(d.parameters, d.name)); return bad; });
    ck('Skema Gemini bersih dari kata kunci terlarang', dec.length === 0, dec);
    // Chat produksi tidak berubah: provider OpenAI-compat tetap memakai alat & kirim tools format OpenAI
    let sentBody = null;
    await p.route(/api\.groq\.com/, async (route) => {
      try { sentBody = JSON.parse(route.request().postData() || '{}'); } catch (e) { void e; }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: 'jawaban-groq' } }] }) });
    });
    const r = await ev(async () => { D.profile.apiProvider = 'groq'; D.profile.apiKey = 'gsk-test'; return await callOpenAIWithTools('sistem', [{ role: 'user', content: 'saldo?' }], { provider: 'groq', apiKey: 'gsk-test' }); });
    ck('callOpenAIWithTools (produksi) tetap jalan: jawaban diterima', r && r.ok === true && r.text === 'jawaban-groq', r);
    // S3438b: jalur OpenAI-compat kini juga menawarkan `propose_action` (tidak menulis; hanya mengantre usulan) => 10 alat baca + 1 = 11.
    // Ekspektasi lama (10) basi sejak S3438b; yang dijaga tetap: format OpenAI, 10 alat baca utuh, dan tidak ada alat tulis lain.
    const gTools = (sentBody && Array.isArray(sentBody.tools)) ? sentBody.tools.map((t) => t.function && t.function.name) : [];
    ck('Body ke Groq memuat tools format OpenAI (10 alat baca + propose_action)', sentBody && gTools.length === 11 && sentBody.tools[0].type === 'function' && gTools.filter((n) => n === 'propose_action').length === 1 && gTools.filter((n) => /^get_/.test(n)).length === 10, gTools);
    const realErrs = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada pageerror/console error JS', realErrs.length === 0, realErrs);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
