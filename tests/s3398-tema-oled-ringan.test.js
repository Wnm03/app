const {test}=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const registered=src=>['oled','ringan'].every(t=>new RegExp("CANONICAL_THEMES=new Set\\([^)]*'"+t+"'").test(src));
test('S3398: tema oled dan ringan terdaftar dan punya kartu pilihan',()=>{
assert.ok(registered(read('modules/shared/format-tema.js')));
for(const t of ['oled','ringan'])assert.ok(read('index.html').includes('data-t="'+t+'"'));
});
test('S3398: kontrol negatif, daftar tanpa ringan ditolak',()=>{
assert.equal(registered("CANONICAL_THEMES=new Set(['dark','oled'])"),false);
});
