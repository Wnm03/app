'use strict';
const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'modules/shared/a11y-enhancer.js'),'utf8');
test('S3216: modul terdaftar di GROUP_B setelah features-helpers-global-security.js',()=>{
  const b=fs.readFileSync(path.join(root,'scripts/build.js'),'utf8');
  const a=b.indexOf("'modules/shared/features-helpers-global-security.js'"),c=b.indexOf("'modules/shared/a11y-enhancer.js'");
  assert.ok(a>0&&c>a);
});
test('S3216: aman dimuat tanpa DOM (VM kosong) dan tidak melempar',()=>{
  const ctx={console};vm.createContext(ctx);assert.doesNotThrow(()=>vm.runInContext(src,ctx));
});
test('S3216: enhanceClickable memberi role/tabindex hanya pada elemen non-native tanpa kontrol bersarang; h1 pada .page-title',()=>{
  const mk=(o)=>{const attrs=Object.assign({},o.attrs||{});return {attrs,setAttribute(k,v){attrs[k]=v;},getAttribute:k=>attrs[k]==null?null:attrs[k],closest:()=>o.closest||null,querySelector:()=>o.inner||null};};
  const a=mk({}),b=mk({inner:{}}),c=mk({closest:{}}),t=mk({});
  const root={querySelectorAll:(s)=>s.indexOf('.page-title')===0?[t]:[a,b,c]};
  const ctx={console,window:{},document:{readyState:'complete',getElementById:()=>null,body:null}};vm.createContext(ctx);
  vm.runInContext(src,ctx);ctx.window.A11yEnhancer.enhanceClickable(root);
  assert.equal(a.attrs.role,'button');assert.equal(a.attrs.tabindex,'0');
  assert.equal(b.attrs.role,undefined,'memuat kontrol lain -> dilewati');
  assert.equal(c.attrs.role,undefined,'di dalam kontrol -> dilewati');
  assert.equal(t.attrs.role,'heading');assert.equal(t.attrs['aria-level'],'1');
});
test('S3216: index.html punya meta description dan color-scheme',()=>{
  const h=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(/<meta name="description" content="[^"]{20,}"/.test(h));assert.ok(/<meta name="color-scheme"/.test(h));
});

test('S3225: baris dengan kontrol di dalam jadi grup fokus (bukan role=button) dan Enter/Space pada baris menjalankan aksinya', () => {
  const s = require('fs').readFileSync(require('path').join(__dirname, '..', 'modules/shared/a11y-enhancer.js'), 'utf8');
  assert.match(s, /data-a11y-row/);
  assert.match(s, /setAttribute\('role','group'\)/);
  assert.match(s, /addEventListener\('keydown',_rowKey\)/);
  const m = s.match(/function _rowKey\(e\)\{[\s\S]*?\n\}\n/);
  assert.ok(m);
  const fn = new Function(m[0] + '; return _rowKey;')();
  let clicked = 0, prevented = 0;
  const attrs = { 'data-a11y-row': '1', 'data-action': 'x' };
  const row = { hasAttribute: (k) => k in attrs, click: () => { clicked++; } };
  const ev = (key, target, extra) => Object.assign({ key, target, preventDefault: () => { prevented++; } }, extra || {});
  fn(ev('Enter', row)); fn(ev(' ', row));
  assert.strictEqual(clicked, 2);
  fn(ev('Enter', { hasAttribute: () => false, click: () => { clicked += 10; } })); // tombol di dalam / elemen biasa
  fn(ev('a', row)); fn(ev('Enter', row, { ctrlKey: true })); fn(ev('Enter', row, { repeat: true }));
  assert.strictEqual(clicked, 2);
});
