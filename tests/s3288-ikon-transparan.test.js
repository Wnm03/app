'use strict';
// S3321 (mengganti kontrak S3288): ikon instal berlatar hitam; logo dalam aplikasi transparan dan mengikuti tema.
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const baca=f=>fs.readFileSync(path.join(root,f),'utf8');
test('ikon instal berlatar (tanpa alpha)',()=>{
  for(const f of ['icon-192.png','icon-512.png','apple-touch-icon.png'])
    assert.strictEqual(fs.readFileSync(path.join(root,f))[25],2,f);
  for(const f of ['icon-192.svg','icon-512.svg']) assert.match(baca(f),/<rect[^>]+fill="#000"/,f);
});
test('logo dalam aplikasi transparan, di-precache, dibalik di tema terang',()=>{
  assert.ok(!/<rect/.test(baca('logo-app.svg')));
  for(const f of ['index.html','app_production.html']) assert.strictEqual(baca(f).split('<img src="logo-app.svg"').length,3,f);
  assert.ok(baca('sw.js').includes("'./logo-app.svg'"));
  assert.match(baca('modern-ui-layer.css'),/data-theme="light"\] img\[src="logo-app\.svg"\][^{]*\{filter:invert\(1\)\}/);
});
