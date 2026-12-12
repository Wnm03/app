'use strict';
const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
const ann=fs.readFileSync(path.join(root,'docs/css-annotated/modern-ui-layer.annotated.css'),'utf8');
const rel=fs.readFileSync(path.join(root,'modern-ui-layer.css'),'utf8');
const i=ann.indexOf('S3212 — Datar minimalis');
const j=ann.indexOf('/* M15 —');
const blok=i>0?ann.slice(i,j>i?j:undefined):'';
test('S3212: blok ada (sebelum blok M15) di berkas beranotasi dan ikut berkas rilis',()=>{
  assert.ok(i>0);
  assert.ok(rel.includes('#mainHeader .header-badge { border-color: transparent; }'));
  assert.ok(/Rollback/.test(blok));
});
test('S3212: blok datar hanya properti visual (tanpa !important dan tanpa geometri); blok ringkas/area ketuk tanpa [data-action]',()=>{
  assert.ok(!/!important/.test(blok));
  assert.ok(!/\[data-action/.test(blok));
  const dataran=blok.slice(0,blok.indexOf('/* S3212 — bar BBM')>0?blok.indexOf('/* S3212 — bar BBM'):undefined);
  const luarNav=dataran.replace(/@media \(max-width: 860px\) \{[\s\S]*?\n\}\n?/,'');
  assert.ok(!/\b(width|height|margin|padding|display|position|top|bottom)\s*:/.test(luarNav.replace(/padding-left: 0;/g,'')),'tanpa geometri');
});
test('S3212: perataan penuh nav hanya di layar sempit (sidebar desktop utuh)',()=>{
  const m=blok.match(/@media \(max-width: 860px\) \{([\s\S]*?)\n\}/);
  assert.ok(m&&/#mainNav\s*\{[^}]*left: 0; right: 0/.test(m[1]));
  const luar=blok.replace(m[0],'');
  assert.ok(!/#mainNav\s*\{[^}]*left:/.test(luar));
});
test('S3212: anggaran berkas CSS terjaga',()=>{assert.ok(Buffer.byteLength(rel)<128000);});
