// E2E browser nyata (opt-in) S3439: timeout, galat ramah, penyamaran key, cache alat, panel diagnosis.
//   BACKUP=/path/backup.json node e2e/s3439-batas-timeout-browser.js     E2E_SHOTS=/dir untuk tangkapan layar
// Jaringan ke penyedia AI DIMOCK (sandbox tanpa internet): yang diuji = kode app asli (bundle produksi) di Chromium.
// Perilaku abort fetch di Safari/Chrome HP tetap [VERIFIKASI] di perangkat.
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
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3439-' + n + '.png') }); };
  const hits = [];
  let script = null; // (host, body, n) -> {status, body, delay?}
  await p.route(/api\.(anthropic|openai|groq)\.com|openrouter\.ai|generativelanguage\.googleapis\.com/, async (route) => {
    const u = route.request().url();
    let body = null; try { body = JSON.parse(route.request().postData() || ''); } catch (e) { void e; }
    hits.push({ url: u, body });
    const r = script ? script(new URL(u).host, body, hits.length) : { status: 200, body: {} };
    if (r.delay) await new Promise((x) => setTimeout(x, r.delay));
    try { await route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body) }); } catch (e) { void e; } // klien sudah abort -> wajar
  });
  const chatText = () => ev(() => (document.getElementById('chatBox') || document.body).innerText);
  const toChat = async () => { await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } }); await sleep(400); };
  const ask = async (q, wait) => { await p.fill('#chatInput', q); await ev(() => { sendChat(); }); await sleep(wait || 2500); };
  const reset = () => ev(() => { D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
  try {
    if (BK) {
      const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      for (let i = 0; i < 3 && !(await loaded()); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup 14 Des termuat', await loaded());
    }
    ck('AIToolLimits & DEFAULTS termuat di bundle produksi', await ev(() => typeof AIToolLimits === 'object' && AIToolLoop.DEFAULTS.maxTotalResultChars === 20000 && AIToolLoop.DEFAULTS.callTimeoutMs === 45000 && typeof window.aiDiagClear === 'function'));
    await ev(() => { D.profile.aiAgentV2 = true; D.profile.apiProvider = 'claude'; D.profile.apiKey = 'sk-ant-test'; D.profile.aiFailover = false; AIToolLimits.clear(); });
    await toChat();

    // 1. timeout: server menggantung -> pesan ramah, tidak beku
    await ev(() => { AIToolLoop.DEFAULTS.callTimeoutMs = 900; });
    script = () => ({ status: 200, delay: 4000, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'terlambat' }] } });
    const t0 = Date.now(); await ask('saldo semua akun?', 2200);
    const txt = await chatText();
    ck('Timeout: pesan "terlalu lama" tampil < 3 dtk (bukan menggantung)', /terlalu lama/.test(txt) && !/terlambat/.test(txt) && Date.now() - t0 < 4500, txt.slice(-160));
    ck('Timeout: kotak kirim kembali aktif & riwayat tidak menyisakan pesan gagal', await ev(() => !document.getElementById('chatInput').disabled && D.chatHistory.length === 0));
    await ev(() => { AIToolLoop.DEFAULTS.callTimeoutMs = 45000; });

    // 2. key tidak bocor di pesan galat
    await reset();
    script = () => ({ status: 401, body: { error: { message: 'Invalid x-api-key: sk-ant-abcdefghijkl123456' } } });
    await ask('halo');
    const t2 = await chatText();
    ck('Galat 401: pesan tampil, potongan key disamarkan', /Gagal hubungi Claude/.test(t2) && !/abcdefghijkl123456/.test(t2) && /\*\*\*/.test(t2), t2.slice(-140));

    // 3. cache: dua tool_use identik dalam satu putaran -> satu eksekusi
    await reset();
    await ev(() => { window.__exec = 0; const o = AIReadTools.execute; AIReadTools.execute = function (n, a) { window.__exec++; return o.call(this, n, a); }; });
    script = (host, body) => (JSON.stringify(body.messages || []).includes('tool_result')
      ? { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'jawaban-cache' }] } }
      : { status: 200, body: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu1', name: 'get_account_balances', input: {} }, { type: 'tool_use', id: 'tu2', name: 'get_account_balances', input: {} }] } });
    await ask('saldo semua akun?');
    ck('Cache: 2 tool_use identik -> 1 eksekusi alat, jawaban tampil', (await ev(() => window.__exec)) === 1 && /jawaban-cache/.test(await chatText()), await ev(() => window.__exec));
    const reqToolResults = hits[hits.length - 1].body.messages.slice(-1)[0].content.filter((b) => b.type === 'tool_result').length;
    ck('Cache: kedua tool_use tetap dibalas (2 tool_result)', reqToolResults === 2, reqToolResults);

    // 4. anggaran total: hasil alat besar -> putaran berikutnya tanpa tools
    await reset();
    await ev(() => { AIReadTools.execute = function () { return { baris: 'x'.repeat(5900) }; }; });
    let nreq = 0;
    script = (host, body) => { nreq++; return body.tools && body.tool_choice && body.tool_choice.type !== 'none'
      ? { status: 200, body: { stop_reason: 'tool_use', content: [1, 2, 3, 4].map((i) => ({ type: 'tool_use', id: 'b' + nreq + i, name: 'get_transactions', input: { i: nreq * 10 + i } })) } }
      : { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'jawaban-anggaran' }] } }; };
    await ask('analisa semua transaksi', 3500);
    const bodies = hits.filter((h) => h.body && h.body.messages).slice(-nreq).map((h) => h.body);
    const lastB = bodies[bodies.length - 1];
    const sentChars = JSON.stringify(lastB.messages).length;
    ck('Anggaran 20.000: putaran terakhir dipaksa menjawab (tool_choice none) & jawaban tampil', lastB.tool_choice && lastB.tool_choice.type === 'none' && /jawaban-anggaran/.test(await chatText()), { nreq, tc: lastB.tool_choice });
    ck('Anggaran 20.000: total hasil alat yang dikirim <= 20.000 + sisa pesan', sentChars < 20000 + 6000, sentChars);

    // 5. diagnosis di Pengaturan -> AI Asisten (UI nyata, ukuran HP)
    await ev(() => showPage('settings')); await sleep(500);
    await ev(() => { const b = document.querySelector('[data-action="setSettingsTab"][data-args*="profil"]'); if (b) b.click(); }); await sleep(300);
    await ev(() => { const c = document.getElementById('cardStgAi'); const head = c.querySelector('.card-collapse-head'); if (head.getAttribute('aria-expanded') !== 'true') head.click(); }); await sleep(500);
    await ev(() => { const d = document.getElementById('aiDiagBody').closest('details'); d.open = true; aiDiagRefresh(); document.getElementById('aiDiagBody').scrollIntoView({ block: 'center' }); }); await sleep(300);
    const dg = await ev(() => { const el = document.getElementById('aiDiagBody'); const r = el.getBoundingClientRect(); return { txt: el.innerText, vis: r.width > 0 && r.height > 0, overflowX: document.documentElement.scrollWidth > window.innerWidth }; });
    ck('Panel diagnosis terlihat; memuat claude, alat, timeout, (cache)', dg.vis && /claude/.test(dg.txt) && /alat get_account_balances/.test(dg.txt) && /timeout/.test(dg.txt) && /\(cache\)/.test(dg.txt), dg.txt.slice(0, 200));
    ck('Panel diagnosis tanpa isi percakapan/angka & layar HP tanpa scroll horizontal', !/saldo semua akun|jawaban-|Rp/.test(dg.txt) && !dg.overflowX);
    await shot('01-diagnosis-hp');
    await ev(() => { document.querySelector('[data-action="aiDiagClear"]').click(); }); await sleep(200);
    ck('Tombol Kosongkan (data-action) menghapus catatan', await ev(() => AIToolLimits.list().length === 0 && /Belum ada catatan/.test(document.getElementById('aiDiagBody').innerText)));

    // 6. tema gelap
    await ev(() => { document.documentElement.setAttribute('data-theme', 'dark'); AIToolLimits.record({ kind: 'run', provider: 'claude', ok: false, code: 'timeout', ms: 45000 }); aiDiagRefresh(); }); await sleep(300);
    await shot('02-diagnosis-gelap');
    ck('Tema gelap: panel tetap terlihat', await ev(() => { const r = document.getElementById('aiDiagBody').getBoundingClientRect(); return r.width > 0 && r.height > 0; }));
    await ev(() => document.documentElement.removeAttribute('data-theme'));

    // 7. jalur ChatGPT/Groq: timeout juga ramah
    await ev(() => { D.profile.apiProvider = 'groq'; D.profile.apiKey = 'gsk-test'; AIToolLoop.DEFAULTS.callTimeoutMs = 900; D.chatHistory = []; }); await toChat(); await reset();
    script = () => ({ status: 200, delay: 4000, body: { choices: [{ message: { content: 'terlambat' } }] } });
    await ask('halo', 2200);
    ck('Groq: timeout -> pesan ramah', /terlalu lama/.test(await chatText()));

    const real = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada pageerror/console error JS', real.length === 0, real);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
