// E2E browser nyata (opt-in) S3435: panel Pengaturan failover, tukar key, penyimpanan key cadangan, CSP, failover chat.
//   BACKUP=/path/backup.json node e2e/s3435-failover-browser.js      E2E_SHOTS=/dir untuk tangkapan layar
// Jaringan ke penyedia AI DIMOCK lewat route Playwright (sandbox tanpa internet); yang diuji = kode app asli di Chromium.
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
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3435-' + n + '.png') }); };
  const hits = [];
  // mock semua penyedia AI; hasil diatur lewat variabel mode
  let mode = {};
  await p.route(/api\.(anthropic|openai|groq)\.com|openrouter\.ai|generativelanguage\.googleapis\.com/, async (route) => {
    const u = route.request().url(); const host = new URL(u).host;
    hits.push({ host, auth: route.request().headers()['authorization'] || route.request().headers()['x-api-key'] || route.request().headers()['x-goog-api-key'] || '', body: route.request().postData() });
    const m = mode[host] || { status: 200 };
    if (m.status !== 200) return route.fulfill({ status: m.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: 'mock ' + m.status } }) });
    const body = host.includes('anthropic') ? { content: [{ type: 'text', text: 'jawaban-claude' }] }
      : host.includes('generativelanguage') ? { candidates: [{ content: { parts: [{ text: 'jawaban-gemini' }] } }] }
      : { choices: [{ message: { content: 'jawaban-' + host.split('.')[host.startsWith('api.') ? 1 : 0] } }] };
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  try {
    if (BK) {
      const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      for (let i = 0; i < 3 && !(await loaded()); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup 14 Des termuat (akun + >100 transaksi)', await loaded());
    }
    // 1. modul & CSP aktif di halaman nyata
    ck('AIFailover termuat di bundle & provider Groq/OpenRouter terdaftar', await ev(() => typeof AIFailover === 'object' && !!AIFailover.PROVIDERS.groq && !!AIFailover.PROVIDERS.openrouter));
    const csp = await ev(() => (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || '');
    ck('CSP connect-src memuat api.groq.com & openrouter.ai', /connect-src[^;]*api\.groq\.com/.test(csp) && /connect-src[^;]*openrouter\.ai/.test(csp));

    // 2. buka Pengaturan -> Profil -> kartu AI Asisten (yang tertutup)
    await ev(() => { showPage('settings'); });
    await sleep(500);
    const hasTab = await ev(() => !!document.getElementById('cardStgAi'));
    ck('Kartu AI Asisten ada di DOM Pengaturan', hasTab);
    await ev(() => { const b = document.querySelector('[data-action="setSettingsTab"][data-args*="profil"]'); if (b) b.click(); });
    await sleep(300);
    await ev(() => { const c = document.getElementById('cardStgAi'); const head = c.querySelector('.card-collapse-head'); if (head.getAttribute('aria-expanded') !== 'true') head.click(); });
    await sleep(500);
    const vis = await ev(() => { const el = document.getElementById('sApiProvider'); const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    ck('Kartu AI Asisten terbuka & dropdown provider terlihat', vis);
    await ev(() => document.getElementById('sApiProvider').scrollIntoView({ block: 'start' }));
    const opts = await ev(() => Array.from(document.getElementById('sApiProvider').options).map((o) => o.value));
    ck('Dropdown berisi claude, gemini, openai, groq, openrouter', ['claude', 'gemini', 'openai', 'groq', 'openrouter'].every((x) => opts.includes(x)), opts);
    await shot('01-kartu-ai');

    // 3. isi key utama Gemini lewat UI nyata
    await ev(() => { const s = document.getElementById('sApiProvider'); s.value = 'gemini'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(300);
    await p.fill('#sApiKey', 'AIza-primary'); await sleep(300);
    ck('Provider utama = gemini & key utama tersimpan di memori', await ev(() => D.profile.apiProvider === 'gemini' && D.profile.apiKey === 'AIza-primary'));
    ck('Panel cadangan tersembunyi saat saklar mati', await ev(() => document.getElementById('aiFailoverPanel').classList.contains('u-dnone')));

    // 4. nyalakan saklar failover lewat klik nyata
    await ev(() => { const t = document.getElementById('sAIFailover'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); });
    await sleep(400);
    ck('Saklar failover menyimpan D.profile.aiFailover=true', await ev(() => D.profile.aiFailover === true));
    ck('Panel cadangan tampil setelah saklar menyala', await ev(() => { const el = document.getElementById('aiFailoverPanel'); return !el.classList.contains('u-dnone') && el.getBoundingClientRect().height > 0; }));
    const rows = await ev(() => Array.from(document.querySelectorAll('#aiFailoverList input')).map((i) => i.id));
    ck('Daftar cadangan = 4 provider selain Gemini', rows.length === 4 && !rows.includes('sBkKey_gemini'), rows);
    await ev(() => document.getElementById('aiFailoverPanel').scrollIntoView({ block: 'start' }));
    await shot('02-panel-cadangan');

    // 5. isi key cadangan Groq & OpenRouter lewat input nyata
    await p.fill('#sBkKey_groq', 'gsk-backup'); await p.dispatchEvent('#sBkKey_groq', 'change');
    await p.fill('#sBkKey_openrouter', 'sk-or-backup'); await p.dispatchEvent('#sBkKey_openrouter', 'change');
    await sleep(900);
    ck('Key cadangan tersimpan di AIFailover & storage tanpa-PIN', await ev(() => AIFailover.backupKey('groq') === 'gsk-backup' && JSON.parse(localStorage.getItem('kw_aibk_nopin') || '{}').openrouter === 'sk-or-backup'));
    const leak = await ev(() => { const bad = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === 'kw_aibk_nopin') continue; if (/gsk-backup|sk-or-backup/.test(localStorage.getItem(k) || '')) bad.push(k); } return { bad, inD: /gsk-backup|sk-or-backup/.test(JSON.stringify(D)) }; });
    ck('Key cadangan TIDAK bocor ke data utama / kw_v4 / backup', leak.bad.length === 0 && !leak.inD, leak);
    const exported = await ev(() => { try { const s = (typeof _buildSaveJson === 'function') ? _buildSaveJson() : JSON.stringify(D); return /gsk-backup|sk-or-backup|AIza-primary/.test(s); } catch (e) { return 'err ' + e.message; } });
    ck('Serialisasi data utama tidak memuat key apa pun', exported === false, exported);

    // 6. urutan: naikkan OpenRouter di atas Groq
    const before = await ev(() => Array.from(document.querySelectorAll('#aiFailoverList label')).map((l) => l.textContent.trim().split(' ')[1]));
    await ev(() => { document.querySelector('[data-action="moveAIFailoverProvider"][data-args*="openrouter"][data-args*="-1"]').click(); });
    await sleep(300);
    const after = await ev(() => Array.from(document.querySelectorAll('#aiFailoverList label')).map((l) => l.textContent.trim().split(' ')[1]));
    ck('Tombol ↑ menukar urutan OpenRouter vs sebelumnya', before.join() !== after.join() && after.indexOf('OpenRouter') === before.indexOf('OpenRouter') - 1, { before, after });

    // 7. tukar provider utama: gemini -> groq
    await ev(() => { const s = document.getElementById('sApiProvider'); s.value = 'groq'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(500);
    const sw = await ev(() => ({ field: document.getElementById('sApiKey').value, prov: D.profile.apiProvider, key: D.profile.apiKey, gemBk: AIFailover.backupKey('gemini'), groqBk: AIFailover.backupKey('groq'), hint: document.getElementById('apiKeyHint').textContent.slice(0, 60), rows: Array.from(document.querySelectorAll('#aiFailoverList input')).map((i) => i.id) }));
    ck('Tukar utama ke Groq: key Groq dimuat ke kolom utama', sw.prov === 'groq' && sw.field === 'gsk-backup' && sw.key === 'gsk-backup', sw);
    ck('Key Gemini lama diamankan sebagai cadangan, Groq keluar dari daftar cadangan', sw.gemBk === 'AIza-primary' && sw.groqBk === '' && sw.rows.includes('sBkKey_gemini') && !sw.rows.includes('sBkKey_groq'));
    ck('Petunjuk key berganti ke Groq', /Groq|groq/.test(await ev(() => document.getElementById('apiKeyHint').textContent)));
    await shot('03-setelah-tukar');
    // balik ke gemini supaya skenario chat memakai Gemini sebagai utama
    await ev(() => { const s = document.getElementById('sApiProvider'); s.value = 'gemini'; s.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(500);
    ck('Tukar balik ke Gemini: key Gemini kembali ke kolom utama', await ev(() => document.getElementById('sApiKey').value === 'AIza-primary' && AIFailover.backupKey('groq') === 'gsk-backup'));

    // 8. failover nyata lewat chat (Gemini 429 -> cadangan)
    await ev(() => { AIFailover.resetCooldown(); AIFailover.moveInOrder('groq', -2); D.profile.aiFailoverOrder = ['groq', 'openrouter']; });
    mode = { 'generativelanguage.googleapis.com': { status: 429 } };
    hits.length = 0;
    const r1 = await ev(async () => { const r = await callAIProviderRaw('sistem', [{ role: 'user', content: 'tes' }]); return { ok: r.ok, text: r.text, via: r.via, fell: r.fellBack }; });
    ck('Gemini 429 -> dijawab Groq (fellBack, via groq)', r1.ok && r1.via === 'groq' && /jawaban-groq/.test(r1.text), r1);
    ck('Header Authorization Groq memakai key cadangan; Gemini dicoba lebih dulu', hits.some((h) => h.host === 'api.groq.com' && h.auth === 'Bearer gsk-backup') && hits[0].host.includes('generativelanguage'), hits.map((h) => h.host));
    const hitsBefore = hits.length;
    await ev(async () => { await callAIProviderRaw('sistem', [{ role: 'user', content: 'tes2' }]); });
    ck('Cooldown: panggilan kedua melewati Gemini', !hits.slice(hitsBefore).some((h) => h.host.includes('generativelanguage')), hits.slice(hitsBefore).map((h) => h.host));
    // 400 tidak pindah
    await ev(() => AIFailover.resetCooldown());
    mode = { 'generativelanguage.googleapis.com': { status: 400 } }; hits.length = 0;
    const r2 = await ev(async () => { const r = await callAIProviderRaw('s', [{ role: 'user', content: 'x' }]); return { ok: r.ok, status: r.status }; });
    ck('Gemini 400 -> berhenti, TIDAK dikirim ke Groq/OpenRouter', !r2.ok && r2.status === 400 && !hits.some((h) => /groq|openrouter/.test(h.host)), hits.map((h) => h.host));
    // fitur web hanya Claude/Gemini
    await ev(() => { AIFailover.resetCooldown(); AIFailover.setBackupKey('claude', 'sk-ant-bk'); });
    mode = { 'generativelanguage.googleapis.com': { status: 503 } }; hits.length = 0;
    const r3 = await ev(async () => { const r = await callAIProviderRaw('s', [{ role: 'user', content: 'harga emas' }], { webSearch: true }); return { ok: r.ok, via: r.via }; });
    ck('Fitur web: Gemini 503 -> Claude (Groq/OpenRouter dilewati)', r3.ok && r3.via === 'claude' && !hits.some((h) => /groq|openrouter/.test(h.host)), hits.map((h) => h.host));

    // 9. chat nyata di UI: catatan "Dijawab oleh"
    await ev(() => { AIFailover.resetCooldown(); AIFailover.setBackupKey('claude', ''); });
    mode = { 'generativelanguage.googleapis.com': { status: 429 } }; hits.length = 0;
    await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } });
    await sleep(400);
    const hasInput = await ev(() => !!document.getElementById('chatInput'));
    if (hasInput) {
      await p.fill('#chatInput', 'saldo semua akun?');
      await ev(() => { if (typeof sendChat === 'function') sendChat(); });
      await sleep(2500);
      const chatTxt = await ev(() => (document.getElementById('chatBox') || document.body).innerText);
      ck('Chat UI: jawaban + catatan "↪️ Dijawab oleh Groq (Gemini sedang tidak bisa dipakai)"', /Dijawab oleh Groq \(Gemini sedang tidak bisa dipakai\)/.test(chatTxt), chatTxt.slice(-200));
      ck('Chat lewat Groq memakai jalur alat/prompt hemat (body berisi tools)', hits.some((h) => h.host === 'api.groq.com' && /"tools"/.test(h.body || '')));
      await shot('04-chat-failover');
    } else { ck('Elemen chat (#chatInput) ditemukan', false); }

    // 10. reload: key cadangan bertahan (tanpa PIN)
    await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
    ck('Setelah reload: key cadangan & saklar dimuat kembali', await ev(() => AIFailover.backupKey('groq') === 'gsk-backup' && AIFailover.backupKey('openrouter') === 'sk-or-backup' && D.profile.aiFailover === true));
    ck('Setelah reload: key utama Gemini dimuat kembali', await ev(() => D.profile.apiKey === 'AIza-primary' && D.profile.apiProvider === 'gemini'));

    const real = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada pageerror/console error JS', real.length === 0, real);
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  await H.close();
  const bad = res.filter((x) => !x.ok).length;
  console.log('\n' + (res.length - bad) + '/' + res.length + ' lulus' + (bad ? ' — ' + bad + ' GAGAL' : ''));
  process.exit(bad ? 1 : 0);
})();
