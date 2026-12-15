// E2E S3367 (opt-in): kartu Pasang Aplikasi + notice di Chromium. ROOT=/path/app node e2e/s3367-pasang-aplikasi-browser.js
'use strict';
const path = require('node:path');
process.env.ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const harness = require(path.join(__dirname, 'dana-proyek-browser/harness'));
(async () => {
  const H = await harness.start({ width: 390, height: 844 }, true); const { p, errs } = H; const out = { fails: [] };
  try {
    await p.waitForFunction(() => getComputedStyle(document.getElementById('mainApp')).display !== 'none'); await p.waitForTimeout(800);
    out.sebelum = await p.evaluate(() => ({ status: PwaInstall.status(), teks: document.getElementById('pwaInstallStatus').textContent, btnHidden: document.getElementById('pwaInstallBtn').classList.contains('u-dnone') }));
    out.manifest = await p.evaluate(async () => { const r = await fetch('manifest.json'); const m = await r.json(); return { ok: r.ok, shortcutIcon: m.shortcuts[0].icons[0].src, dispOverride: m.display_override, lh: m.launch_handler }; });
    out.sesudah = await p.evaluate(async () => {
      window.__prompted = false;
      const ev = new Event('beforeinstallprompt', { cancelable: true }); ev.prompt = () => { window.__prompted = true; }; ev.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(ev);
      await new Promise((r) => setTimeout(r, 200));
      const notice = !!document.getElementById('pwaInstallNotice');
      document.querySelector('#pwaInstallNotice [data-pwa-install-go]').click();
      await new Promise((r) => setTimeout(r, 200));
      return { status: PwaInstall.status(), notice, prompted: window.__prompted, noticeGone: !document.getElementById('pwaInstallNotice') };
    });
    out.kartuAda = await p.evaluate(() => !!document.getElementById('cardStgPasangApp'));
    out.errors = errs.slice(0, 8);
    if (!out.kartuAda || !out.sesudah.notice || !out.sesudah.prompted || !out.sesudah.noticeGone || errs.length) out.fails.push('cek gagal');
  } catch (e) { out.fails.push('harness: ' + e.message); }
  console.log(JSON.stringify(out)); await H.close(); process.exit(out.fails.length ? 2 : 0);
})();
