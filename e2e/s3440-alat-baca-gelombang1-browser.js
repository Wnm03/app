// E2E browser nyata (opt-in) S3440: 4 alat baca gelombang 1 (get_cash_projection, get_investments, get_emergency_fund, get_zakat_pajak)
// di balik saklar aiExtraTools. Pakai bundle PRODUKSI + backup nyata.
//   BACKUP=/path/backup.json node e2e/s3440-alat-baca-gelombang1-browser.js     E2E_SHOTS=/dir untuk tangkapan layar
// Yang dibuktikan: saklar mati = 10 alat (identik S3439); saklar nyala = 14; semua alat READ-ONLY (D identik sebelum/sesudah,
// tanpa D.pajakAsetSettings baru); angka alat = angka SOT yang sama dengan kartu; alur Claude tool_use -> tool_result nyata.
// Jaringan penyedia AI DIMOCK (sandbox tanpa internet). Perilaku API sungguhan tetap [VERIFIKASI] di HP.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const BACKUP = process.env.BACKUP;
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = BACKUP && fs.existsSync(BACKUP) ? JSON.parse(fs.readFileSync(BACKUP, 'utf8')) : null;
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 300) : '')); };
const EXTRA = ['get_cash_projection', 'get_investments', 'get_emergency_fund', 'get_zakat_pajak'];

(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3440-' + n + '.png') }); };
  const hits = [];
  let script = null;
  await p.route(/api\.(anthropic|openai|groq)\.com|openrouter\.ai|generativelanguage\.googleapis\.com/, async (route) => {
    const u = route.request().url(); const host = new URL(u).host;
    let body = null; try { body = JSON.parse(route.request().postData() || ''); } catch (e) { void e; }
    hits.push({ host, url: u, body });
    const r = script ? script(host, body, hits.length) : { status: 200, body: {} };
    return route.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body) });
  });
  try {
    if (BK) {
      const loaded = () => ev(() => (D.accounts || []).length > 0 && (D.transactions || []).length > 100);
      for (let i = 0; i < 3 && !(await loaded()); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup produksi termuat (akun + >100 transaksi)', await loaded());
    } else { console.log('(tanpa BACKUP: uji angka vs data produksi dilewati)'); }

    // 1. modul ada; saklar default MATI => 10 alat, alat baru tidak dikenal
    const off = await ev(() => ({
      mod: typeof AIExtraTools === 'object' && typeof AIExtraTools.enabled === 'function',
      flag: D.profile.aiExtraTools, n: AIReadTools.neutralSpecs().length,
      names: AIReadTools.neutralSpecs().map((s) => s.name),
      exec: AIReadTools.execute('get_investments', {}),
    }));
    ck('AIExtraTools ada di bundle produksi; saklar default MATI', off.mod && off.flag !== true, { flag: off.flag });
    ck('Saklar mati: 10 alat baca (identik S3439), alat baru TIDAK ditawarkan', off.n === 10 && !EXTRA.some((x) => off.names.includes(x)), off.n);
    ck('Saklar mati: eksekusi alat baru ditolak "alat tidak dikenal"', off.exec && /tidak dikenal/.test(String(off.exec.error || JSON.stringify(off.exec))), off.exec);

    // 2. saklar di UI Pengaturan -> AI Asisten
    await ev(() => { showPage('settings'); }); await sleep(500);
    await ev(() => { const b = document.querySelector('[data-action="setSettingsTab"][data-args*="profil"]'); if (b) b.click(); }); await sleep(300);
    await ev(() => { const c = document.getElementById('cardStgAi'); const head = c.querySelector('.card-collapse-head'); if (head.getAttribute('aria-expanded') !== 'true') head.click(); }); await sleep(500);
    const sw = await ev(() => { const el = document.getElementById('sAIExtraTools'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.closest('.setting-item').getBoundingClientRect(); return { checked: el.checked, vis: r.width > 0 && r.height > 0 }; });
    ck('Saklar "Alat baca tambahan" ada, terlihat, awalnya mati', sw && sw.vis && sw.checked === false, sw);
    await shot('01-saklar');
    const before = await ev(() => JSON.stringify(D));
    await ev(() => { const t = document.getElementById('sAIExtraTools'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(400);
    ck('Saklar menyimpan D.profile.aiExtraTools = true', await ev(() => D.profile.aiExtraTools === true));

    // 3. saklar nyala => 14 alat, semua valid untuk 3 provider
    const on = await ev(() => { const n = AIReadTools.neutralSpecs(); return { n: n.length, names: n.map((s) => s.name), valid: AIToolAdapters.validate(n).length === 0, o: AIToolAdapters.toOpenAI(n).length, c: AIToolAdapters.toClaude(n).length, g: AIToolAdapters.toGemini(n)[0].functionDeclarations.length }; });
    ck('Saklar nyala: 14 alat, 4 alat baru tersedia', on.n === 14 && EXTRA.every((x) => on.names.includes(x)), on.names);
    ck('14 alat valid & terkonversi untuk OpenAI/Claude/Gemini', on.valid && on.o === 14 && on.c === 14 && on.g === 14, on);

    // 4. READ-ONLY: jalankan semua alat dengan data produksi; D identik; tak ada D.pajakAsetSettings baru
    const hadPajak = await ev(() => Object.prototype.hasOwnProperty.call(D, 'pajakAsetSettings'));
    const run = await ev(() => {
      const snap = JSON.stringify(D); const out = {};
      ['get_cash_projection', 'get_investments', 'get_emergency_fund', 'get_zakat_pajak'].forEach((n) => { try { out[n] = AIReadTools.execute(n, {}); } catch (e) { out[n] = { threw: String(e && e.message) }; } });
      out.__ownerSendiri = AIReadTools.execute('get_investments', { owner: 'sendiri', limit: 3 });
      return { out, same: JSON.stringify(D) === snap, pajak: Object.prototype.hasOwnProperty.call(D, 'pajakAsetSettings') };
    });
    ck('Semua alat READ-ONLY: D identik sebelum/sesudah dijalankan', run.same);
    ck('Alat zakat/pajak tidak membuat D.pajakAsetSettings baru', hadPajak === run.pajak, { hadPajak, after: run.pajak });
    const noThrow = EXTRA.every((n) => run.out[n] && !run.out[n].threw && !run.out[n].error);
    ck('Tiap alat mengembalikan data (tanpa error/exception) pada data produksi', noThrow, EXTRA.map((n) => [n, Object.keys(run.out[n] || {}).slice(0, 4)]));
    const sizes = EXTRA.map((n) => JSON.stringify(run.out[n]).length);
    ck('Ukuran hasil tiap alat <= 6.000 karakter (anggaran per hasil)', sizes.every((s) => s <= 6000), sizes);

    // 5. ANGKA = SOT/kartu yang sama (dibaca ulang langsung dari fungsi aplikasi, bukan dari alat)
    const cmp = await ev(() => {
      const cfg = (typeof CashflowProjSettings !== 'undefined' && CashflowProjSettings.get && CashflowProjSettings.get()) || {};
      const r = getMonthlyCashProjection(undefined, undefined, { billWindowMode: cfg.billWindowMode, cycleStartDay: cfg.cycleStartDay, includeKiriman: cfg.includeKiriman, includePendingGaji: cfg.includePendingGaji });
      const ps = Investment.portfolioSummary();
      const dd = typeof getDanaDaruratStatus === 'function' ? getDanaDaruratStatus() : null;
      return { r: { proyeksiKas: Math.round(r.proyeksiKas), sisaKewajiban: Math.round(r.sisaKewajiban), proyeksiGaji: Math.round(r.proyeksiGaji) }, ps: { nilai: Math.round(ps.totalValue), modal: Math.round(ps.totalCost), n: ps.holdingsCount }, dd: dd && dd.ada ? { saved: Math.round(dd.saved), target: Math.round(dd.target) } : null };
    });
    const cp = run.out.get_cash_projection.bulanIni || {}, inv = run.out.get_investments.portofolioMilikSendiri || {}, ef = run.out.get_emergency_fund;
    ck('Proyeksi kas: proyeksiKas, sisaKewajiban, proyeksiGaji = SOT kartu', cp.proyeksiKas === cmp.r.proyeksiKas && cp.sisaKewajiban === cmp.r.sisaKewajiban && cp.proyeksiGaji === cmp.r.proyeksiGaji, { alat: [cp.proyeksiKas, cp.sisaKewajiban, cp.proyeksiGaji], sot: cmp.r });
    ck('Investasi: nilai kini, modal, jumlah holding = Investment.portfolioSummary', inv.nilaiKini === cmp.ps.nilai && inv.modal === cmp.ps.modal && inv.jumlahHolding === cmp.ps.n, { alat: inv, sot: cmp.ps });
    ck('Dana darurat: terkumpul & target = getDanaDaruratStatus', cmp.dd ? (ef.terkumpul === cmp.dd.saved && ef.target === cmp.dd.target) : ef.ada === false, { alat: [ef.terkumpul, ef.target, ef.ada], sot: cmp.dd });
    ck('Investasi memuat dasarHitung + larangan saran beli/jual', !!(run.out.get_investments.dasarHitung && /JANGAN memberi rekomendasi beli\/jual/.test(run.out.get_investments.petunjuk || '')));

    // 5b. angka alat tampil di LAYAR. Kartu Proyeksi Kas dirender oleh fungsi aplikasi sendiri (_renderCashProjectionCard) ke
    //     #dashCashProjBody (kontainer kosong sampai dirender) — SETELAH pemeriksaan read-only di atas, karena kartu itu sendiri
    //     menyimpan snapshot kalibrasi (itu perilaku kartu lama, bukan alat).
    const onScreen = await ev(async (v) => {
      const fmt = (n) => Math.abs(Math.round(n)).toLocaleString('id-ID');
      const o = {};
      showPage('dashboard-hub'); await new Promise((r) => setTimeout(r, 1200));
      try { _renderCashProjectionCard(); } catch (e) { o.cardErr = String(e && e.message); }
      const el = document.getElementById('dashCashProjBody');
      const card = el ? el.textContent.replace(/\s+/g, ' ') : '';
      o.cardLen = card.length;
      o.kas = { n: v.cp, ada: card.includes(fmt(v.cp)) }; o.sisa = { n: v.sk, ada: card.includes(fmt(v.sk)) }; o.gaji = { n: v.pg, ada: card.includes(fmt(v.pg)) };
      const hub = document.body.innerText;
      o.inv = { n: v.nv, ada: hub.includes(fmt(v.nv)) }; o.dd = { n: v.dd, ada: hub.includes(fmt(v.dd)) };
      o.cuplikan = card.slice(0, 220);
      return o;
    }, { cp: cp.proyeksiKas, sk: cp.sisaKewajiban, pg: cp.proyeksiGaji, nv: inv.nilaiKini, dd: ef.terkumpul });
    ck('Kartu Proyeksi Kas (render aplikasi): memuat angka proyeksiKas & sisaKewajiban yang sama dengan alat', onScreen.kas.ada && onScreen.sisa.ada, onScreen);
    ck('Kartu Proyeksi Kas: proyeksiGaji sama dengan alat', onScreen.gaji.ada, onScreen.gaji);
    ck('Beranda menampilkan nilai kini investasi yang sama dengan alat', onScreen.inv.ada, onScreen.inv);
    ck('Beranda menampilkan dana darurat terkumpul yang sama dengan alat', onScreen.dd.ada, onScreen.dd);
    await shot('02-layar');

    // 6. Provider OpenAI-compat (Groq) menerima 14 alat bila saklar nyala
    await ev(() => { D.profile.apiProvider = 'groq'; D.profile.apiKey = 'gsk-test'; D.profile.aiFailover = false; D.chatHistory = []; });
    script = () => ({ status: 200, body: { choices: [{ message: { content: 'jawaban-groq' } }] } });
    hits.length = 0;
    await ev(async () => { await callOpenAIWithTools('sistem', [{ role: 'user', content: 'kas?' }], { provider: 'groq', apiKey: 'gsk-test' }); });
    const gNames = (hits[0] && hits[0].body && hits[0].body.tools || []).map((t) => t.function && t.function.name);
    ck('Groq: body memuat 4 alat baru + 10 alat lama + propose_action (15)', EXTRA.every((x) => gNames.includes(x)) && gNames.includes('propose_action') && gNames.length === 15, gNames.length);

    // 7. Claude agen: tool_use get_investments -> tool_result nyata -> jawaban
    await ev(() => { D.profile.apiProvider = 'claude'; D.profile.apiKey = 'sk-ant-test'; D.profile.aiFailover = false; D.profile.aiAgentV2 = true; D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    script = (host, body) => {
      const hasResult = JSON.stringify(body.messages || []).includes('tool_result');
      return hasResult
        ? { status: 200, body: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Kinerja investasi: lihat dasar hitung.' }] } }
        : { status: 200, body: { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'toolu_1', name: 'get_investments', input: {} }] } };
    };
    await ev(() => { const pg = document.getElementById('chatInput').closest('.page'); const id = pg ? pg.id.replace(/^page-/, '') : 'ai'; try { showPage(id); } catch (e) { void e; } }); await sleep(400);
    hits.length = 0;
    await p.fill('#chatInput', 'bagaimana kinerja investasi saya?');
    await ev(() => { sendChat(); }); await sleep(3000);
    const claudeTools = (hits[0] && hits[0].body && hits[0].body.tools || []).map((t) => t.name);
    ck('Claude agen: putaran 1 menawarkan 4 alat baru', EXTRA.every((x) => claudeTools.includes(x)), claudeTools.length);
    const resultStr = JSON.stringify(hits[1] && hits[1].body && hits[1].body.messages || []);
    ck('Claude agen: putaran 2 membawa tool_result get_investments dengan dasarHitung dari data nyata', hits.length === 2 && /tool_result/.test(resultStr) && /dasarHitung/.test(resultStr));
    const chat = await ev(() => (document.getElementById('chatBox') || document.body).innerText);
    ck('Jawaban akhir tampil di chat', /Kinerja investasi: lihat dasar hitung/.test(chat));
    await shot('03-chat-investasi');

    // 8. saklar dimatikan lagi => kembali 10 alat (rollback)
    await ev(() => { D.profile.aiExtraTools = false; });
    ck('Rollback: saklar mati lagi => 10 alat', await ev(() => AIReadTools.neutralSpecs().length === 10));

    const realErrs = errs.filter((e) => !/favicon|ERR_FAILED|Failed to load resource/.test(e));
    ck('Tidak ada pageerror/console error JS', realErrs.length === 0, realErrs);
    void before;
  } catch (e) { console.log('ERROR harness:', e.stack || e); res.push({ n: 'harness', ok: false }); }
  const bad = res.filter((x) => !x.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' lulus' + (bad.length ? ' — ' + bad.length + ' GAGAL' : ''));
  await H.close().catch(() => {});
  process.exit(bad.length ? 1 : 0);
})();
