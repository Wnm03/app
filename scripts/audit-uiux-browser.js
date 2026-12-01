#!/usr/bin/env node
// Audit UI/UX di browser (opsional, BUKAN bagian dari `npm test`): ukur teks tampil < 12px dan
// jarak konten terakhir ke atas navigasi bawah di tiap halaman x tema, dgn data backup nyata.
// Butuh Playwright + Chromium terpasang (tidak jadi dependensi repo) dan server statis di folder repo:
//   python3 -m http.server 8765 --bind 127.0.0.1   (di folder repo)
//   node scripts/audit-uiux-browser.js <backup.json> [--pages=keuangan,shop] [--themes=dark,light] [--shots=dir]
// Jarak (gap) = atas navigasi - bawah elemen terlihat terakhir, setelah elemen dipotong oleh
// wadah overflow leluhurnya; elemen fixed/tersembunyi/berukuran nol diabaikan. gap >= 0 = aman.
'use strict';
const fs = require('fs');
const args = process.argv.slice(2);
const backup = args.find(a => !a.startsWith('--'));
const opt = (k, d) => { const a = args.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
if (!backup || !fs.existsSync(backup)) { console.error('Pakai: node scripts/audit-uiux-browser.js <backup.json> [--pages=..] [--themes=..] [--shots=dir] [--url=http://127.0.0.1:8765/index.html]'); process.exit(2); }
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { void e; console.error('Playwright tidak terpasang: audit browser dilewati.'); process.exit(2); }
const pages = opt('pages', 'dashboard-hub,keuangan,shop,carnotes,pajak,aset,ai,settings').split(',');
const themes = opt('themes', 'dark,light,modern,graphite').split(',');
const shots = opt('shots', '');
const url = opt('url', 'http://127.0.0.1:8765/index.html');
if (shots) fs.mkdirSync(shots, { recursive: true });

function measure() {
  const sr = document.getElementById('scrollRoot');
  sr.scrollTop = sr.scrollHeight; window.scrollTo(0, document.body.scrollHeight);
  const nav = document.getElementById('mainNav');
  const navTop = nav && nav.getBoundingClientRect().height ? nav.getBoundingClientRect().top : window.innerHeight;
  const root = document.querySelector('.page.active') || document.body;
  const clipBottom = (el) => {
    let b = el.getBoundingClientRect().bottom;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(hidden|auto|scroll|clip)/.test(cs.overflowY) && p !== sr && p !== root) b = Math.min(b, p.getBoundingClientRect().bottom);
    }
    return b;
  };
  const visible = (el) => {
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed' || +cs.opacity === 0) return false;
    }
    const r = el.getBoundingClientRect(); return r.width >= 2 && r.height >= 2;
  };
  let maxB = 0, last = '';
  root.querySelectorAll('*').forEach(el => {
    if (!visible(el)) return;
    const leaf = !el.children.length || el.matches('button,input,select,textarea,img,svg');
    if (!leaf || (!el.textContent.trim() && !el.matches('input,select,textarea,img,svg'))) return;
    const b = clipBottom(el);
    if (b > maxB) { maxB = b; last = (el.id ? '#' + el.id : '') + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0]; }
  });
  const small = [];
  root.querySelectorAll('*').forEach(el => {
    if (!visible(el)) return;
    if (!Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim())) return;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs > 0 && fs < 12) small.push(fs + 'px ' + (el.className || el.tagName));
  });
  return { gap: Math.round(navTop - maxB), last, small };
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', bypassCSP: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 160)));
  page.on('dialog', d => d.accept().catch(() => {}));
  await page.addInitScript(() => { try { localStorage.setItem('kw_setup', '1'); } catch (e) { void e; } });
  await page.goto(url); await page.waitForTimeout(2500);
  await page.setInputFiles('#restoreFileInput', backup); await page.waitForTimeout(5000);
  await page.reload(); await page.waitForTimeout(3000);
  console.log('DATA', JSON.stringify(await page.evaluate(() => ({ tx: D.transactions.length, akun: D.accounts.length, kendaraan: (D.vehicles || []).length }))));
  let bad = 0;
  for (const t of themes) {
    await page.evaluate(x => setTheme(x), t); await page.waitForTimeout(400);
    for (const p of pages) {
      await page.evaluate(x => showPage(x), p); await page.waitForTimeout(1200);
      await page.evaluate(() => { document.getElementById('scrollRoot').scrollTop = 0; });
      const r = await page.evaluate(measure); await page.waitForTimeout(500);
      if (shots) await page.screenshot({ path: `${shots}/${p}-${t}-bottom.png` });
      const ok = r.gap >= 0 && r.small.length === 0; if (!ok) bad++;
      console.log(`${ok ? 'OK  ' : 'CEK '} ${t.padEnd(8)} ${p.padEnd(14)} gap=${r.gap}px kecil<12px=${r.small.length}${r.small.length ? ' ' + JSON.stringify(r.small.slice(0, 3)) : ''} akhir=${r.last}`);
    }
  }
  console.log('PAGEERROR', errs.length, errs.slice(0, 3).join(' | '));
  await browser.close(); process.exit(bad || errs.length ? 1 : 0);
})();
