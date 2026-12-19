// E2E browser nyata (opt-in) S3443/S3444: baris langkah alat + tombol Stop di balik saklar aiSteps. Bundle PRODUKSI + backup nyata.
//   BACKUP=/path/backup.json node e2e/s3443-s3444-langkah-stop-browser.js     E2E_SHOTS=/dir untuk tangkapan layar
// Jaringan penyedia AI DIMOCK. Perilaku abort fetch sungguhan di HP tetap [VERIFIKASI].
'use strict';
const fs = require('node:fs'), path = require('node:path');
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require('./dana-proyek-browser/harness');
const BK = process.env.BACKUP && fs.existsSync(process.env.BACKUP) ? JSON.parse(fs.readFileSync(process.env.BACKUP, 'utf8')) : null;
const SHOTS = process.env.E2E_SHOTS || '';
const res = [];
const ck = (n, ok, d) => { res.push({ n, ok: !!ok }); console.log((ok ? '✓ ' : '✗ ') + n + (d !== undefined ? '  → ' + JSON.stringify(d).slice(0, 260) : '')); };
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true);
  const { p, errs } = H; const sleep = (ms) => p.waitForTimeout(ms); const ev = (f, a) => p.evaluate(f, a);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 's3443-' + n + '.png') }); };
  let mode = 'tool'; let hits = 0;
  await p.route(/api\.(anthropic|openai|groq)\.com|openrouter\.ai|generativelanguage\.googleapis\.com/, async (route) => {
    hits++;
    let body = {}; try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) { void e; }
    const hasToolMsg = (body.messages || []).some((m) => m.role === 'tool');
    const hdr = { 'access-control-allow-origin': '*' };
    if (mode === 'hang') { await new Promise((r) => setTimeout(r, 8000)); return route.fulfill({ status: 200, contentType: 'application/json', headers: hdr, body: JSON.stringify({ choices: [{ message: { content: 'terlambat' } }] }) }).catch(() => {}); }
    if (!hasToolMsg && mode === 'tool') return route.fulfill({ status: 200, contentType: 'application/json', headers: hdr, body: JSON.stringify({ choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'get_bills', arguments: '{}' } }] } }] }) });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: hdr, body: JSON.stringify({ choices: [{ message: { content: 'jawaban akhir' } }] }) });
  });
  try {
    if (BK) {
      for (let i = 0; i < 3 && !(await ev(() => (D.accounts || []).length > 0)); i++) {
        await ev(async (bk) => { Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, bk); const s = JSON.stringify(D); localStorage.setItem('kw_v4', s); try { await IDBStore.set('kw_v4_mirror', s); } catch (e) { void e; } }, BK);
        await p.reload(); await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await sleep(1200);
      }
      ck('Backup produksi termuat', await ev(() => (D.accounts || []).length > 0));
    }
    await ev(() => { D.profile.apiProvider = 'groq'; D.profile.apiKey = 'gsk-test'; D.profile.aiFailover = false; D.chatHistory = []; const pg = document.getElementById('chatInput').closest('.page'); try { showPage(pg ? pg.id.replace(/^page-/, '') : 'ai'); } catch (e) { void e; } });
    await sleep(500);
    const send = async (txt) => { await p.fill('#chatInput', txt); await ev(() => { sendChat(); }); };

    // A. saklar default mati: perilaku lama (tidak ada baris langkah, tombol Kirim)
    ck('Saklar aiSteps default MATI', await ev(() => D.profile.aiSteps !== true));
    mode = 'tool'; await send('tagihan?'); await sleep(2500);
    const a = await ev(() => ({ steps: document.querySelectorAll('.ai-step').length, lbl: document.getElementById('chatSendBtn').getAttribute('aria-label'), bubbles: document.querySelectorAll('.chat-bubble.ai').length }));
    ck('Saklar mati: tidak ada baris langkah; tombol tetap "Kirim pesan"', a.steps === 0 && a.lbl === 'Kirim pesan', a);

    // B. saklar nyala: baris langkah tampil, bisa dibuka, aria-expanded sinkron, target >=44px
    await ev(() => { D.profile.aiSteps = true; D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    mode = 'tool'; await send('tagihan saya?'); await sleep(2500);
    const b = await ev(() => { const btn = document.querySelector('.ai-step-btn'); if (!btn) return null; const r = btn.getBoundingClientRect(); return { h: Math.round(r.height), txt: btn.textContent, exp: btn.getAttribute('aria-expanded'), cls: btn.closest('.ai-step').className, live: !!document.querySelector('.ai-steps[aria-live="polite"]') }; });
    ck('Saklar nyala: baris langkah "Mengecek tagihan" tampil sukses (✓ + dtk)', b && /Mengecek tagihan/.test(b.txt) && /✓/.test(b.txt) && /dtk/.test(b.txt) && /is-ok/.test(b.cls), b);
    ck('Area ketuk baris >= 44 px + aria-live polite', b && b.h >= 44 && b.live, b && b.h);
    await shot('01-baris-langkah');
    await ev(() => document.querySelector('.ai-step-btn').click()); await sleep(200);
    const b2 = await ev(() => { const btn = document.querySelector('.ai-step-btn'); const d = btn.nextElementSibling; return { exp: btn.getAttribute('aria-expanded'), hidden: d.classList.contains('u-dnone'), txt: d.textContent }; });
    ck('Ketuk baris: terbuka, aria-expanded=true, tampil nama alat & jumlah baris (bukan isi data)', b2.exp === 'true' && !b2.hidden && /get_bills/.test(b2.txt) && /baris kembali|Hasil diterima/.test(b2.txt), b2);
    await shot('02-detail');
    ck('Jawaban akhir tetap tampil', await ev(() => /jawaban akhir/.test(document.getElementById('chatBox').textContent)));

    // C. Stop: panggilan menggantung -> Stop -> "Dihentikan", tombol kembali, tidak ada kartu aksi, riwayat tidak menyimpan pesan batal
    await ev(() => { D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    mode = 'hang'; await send('catat makan 25000'); await sleep(700);
    const c1 = await ev(() => { const b = document.getElementById('chatSendBtn'); return { lbl: b.getAttribute('aria-label'), dis: b.disabled, txt: b.textContent }; });
    ck('Saat proses: tombol berubah jadi Stop (aktif, aria-label "Hentikan")', c1.lbl === 'Hentikan' && c1.dis === false, c1);
    await shot('03-stop-aktif');
    const t0 = Date.now(); await ev(() => { document.getElementById('chatSendBtn').click(); });
    await p.waitForFunction(() => /Dihentikan/.test(document.getElementById('chatBox').textContent), null, { timeout: 3000 });
    const c2 = await ev(() => { const b = document.getElementById('chatSendBtn'); return { lbl: b.getAttribute('aria-label'), dis: b.disabled, cards: document.querySelectorAll('[data-action="confirmChatAction"]').length, hist: D.chatHistory.length, loading: /Menganalisa/.test(document.getElementById('chatBox').textContent) }; });
    ck('Stop: "Dihentikan" muncul < 3 dtk (bukan menunggu 8 dtk mock), tombol kembali "Kirim pesan" & aktif', Date.now() - t0 < 3000 && c2.lbl === 'Kirim pesan' && c2.dis === false, { ms: Date.now() - t0, c2 });
    ck('Stop: tidak ada kartu konfirmasi baru, loading hilang, pesan batal tidak masuk riwayat', c2.cards === 0 && !c2.loading && c2.hist === 0, c2);
    await shot('04-dihentikan');

    // D. setelah Stop bisa kirim lagi; respons terlambat dari panggilan lama tidak muncul
    mode = 'plain'; await send('halo lagi'); await sleep(2000);
    const d = await ev(() => ({ t: document.getElementById('chatBox').textContent, hist: D.chatHistory.length }));
    ck('Kirim ulang setelah Stop berhasil; jawaban lama ("terlambat") tidak muncul', /jawaban akhir/.test(d.t) && !/terlambat/.test(d.t), { hist: d.hist });
    await sleep(6500);
    ck('Respons terlambat panggilan yang dihentikan tidak menyusup ke chat', !/terlambat/.test(await ev(() => document.getElementById('chatBox').textContent)));

    // E. Enter saat proses tidak menghentikan
    await ev(() => { D.chatHistory = []; document.getElementById('chatBox').innerHTML = ''; });
    mode = 'hang'; await send('uji enter'); await sleep(500);
    await p.fill('#chatInput', 'x'); await p.press('#chatInput', 'Enter'); await sleep(600);
    ck('Enter saat proses diabaikan (tidak memicu Stop)', await ev(() => !/Dihentikan/.test(document.getElementById('chatBox').textContent) && document.getElementById('chatSendBtn').getAttribute('aria-label') === 'Hentikan'));
    await ev(() => { document.getElementById('chatSendBtn').click(); }); await sleep(500);

    // F. saklar di Pengaturan
    await ev(() => { showPage('settings'); }); await sleep(400);
    await ev(() => { const b = document.querySelector('[data-action="setSettingsTab"][data-args*="profil"]'); if (b) b.click(); }); await sleep(300);
    await ev(() => { const c = document.getElementById('cardStgAi'); const h = c.querySelector('.card-collapse-head'); if (h.getAttribute('aria-expanded') !== 'true') h.click(); }); await sleep(400);
    const sw = await ev(() => { const el = document.getElementById('sAISteps'); if (!el) return null; el.scrollIntoView({ block: 'center' }); return { checked: el.checked, vis: el.closest('.setting-item').getBoundingClientRect().height > 0 }; });
    ck('Saklar "Baris langkah & tombol Stop" ada di Pengaturan AI dan mencerminkan nilai', sw && sw.vis && sw.checked === true, sw);
    await shot('05-saklar');
    await ev(() => { const t = document.getElementById('sAISteps'); t.checked = false; t.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300);
    ck('Saklar dimatikan -> D.profile.aiSteps = false (rollback)', await ev(() => D.profile.aiSteps === false));
    ck('Tidak ada pageerror/console error JS', errs.length === 0, errs);
  } catch (e) { ck('Skenario tidak crash: ' + (e && e.message), false); }
  await H.close();
  const bad = res.filter((r) => !r.ok);
  console.log('\n' + (res.length - bad.length) + '/' + res.length + ' lulus');
  process.exit(bad.length ? 1 : 0);
})();
