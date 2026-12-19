'use strict';
// S3419: CSS hasil audit tampilan ditaruh di minimal-ui-theme.css; text-polish.css tetap di bawah budget S3401.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const mini = (s) => s.replace(/\s+/g, '');

test('minimal-ui-theme.css tetap memuat penanda stub lama dan blok S3419', () => {
  const src = rd('minimal-ui-theme.css');
  assert.match(src, /retired duplicate theme|zero-CSS compatibility stub/);
  assert.match(src, /S3419/);
});

test('aturan target sentuh, header servis, PIN, Perlu Perhatian, hero desktop ada di sumber', () => {
  const m = mini(rd('minimal-ui-theme.css'));
  [
    'htmlbody.shop-edit-btn,htmlbody.row-menu-btn{min-width:36px;min-height:36px}',
    'htmlbody#poCfgAktif,htmlbody#stockShowArchived{width:22px;height:22px',
    'htmlbody#servisReminderCard>.card-title{flex-wrap:wrap',
    'htmlbody#servisReminderCard>.card-title>.red{white-space:nowrap}',
    'htmlbody#pinScreen>img{margin-bottom:14px}',
    'htmlbody#dashHubAttentionWrap.dhb-ov-att-ico{width:24px;height:24px',
    '@media(min-width:900px){htmlbody[data-theme]#page-dashboard-hub#dashHubHeroCard{grid-template-columns:1frauto',
  ].forEach((frag) => assert.ok(m.includes(frag), frag));
});

test('app.css hasil build memuat aturan S3419', () => {
  const out = mini(rd('app.css'));
  assert.ok(out.includes('#pinScreen>img{margin-bottom:14px}'));
  assert.ok(out.includes('#dashHubAttentionWrap.dhb-ov-att-ico{'));
});

test('text-polish.css tidak ditambah (budget S3401 dikunci) dan budget minimal-ui-theme utuh', () => {
  assert.ok(fs.statSync(path.join(root, 'text-polish.css')).size <= 3800);
  const b = rd('scripts/performance-budget.js');
  assert.ok(/'text-polish\.css': 3_800, \/\/ S3401/.test(b));
  assert.ok(/'minimal-ui-theme\.css': 8_000/.test(b));
  assert.ok(fs.statSync(path.join(root, 'minimal-ui-theme.css')).size <= 8000);
});
