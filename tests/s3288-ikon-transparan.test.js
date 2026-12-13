'use strict';
// S3288: ikon PNG transparan (RGBA) dan logo terpusat.
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const tipeWarna=f=>fs.readFileSync(path.join(root,f))[25]; // IHDR: 6 = RGBA, 2 = RGB
test('ikon instal punya alpha; apple-touch-icon tetap berlatar (iOS)',()=>{
  assert.strictEqual(tipeWarna('icon-192.png'),6);
  assert.strictEqual(tipeWarna('icon-512.png'),6);
  assert.strictEqual(tipeWarna('apple-touch-icon.png'),2);
});
test('SVG tanpa latar, viewBox persegi terpusat pada logo',()=>{
  for(const f of ['icon-192.svg','icon-512.svg']){
    const s=fs.readFileSync(path.join(root,f),'utf8');
    const [x,y,w,h]=/viewBox="([^"]+)"/.exec(s)[1].split(' ').map(Number);
    assert.strictEqual(w,h);
    assert.ok(Math.abs(x+w/2-973.5)<=1&&Math.abs(y+h/2-963)<=1,f);
    assert.ok(!/fill="#000"\/><defs>/.test(s),f);
  }
});
