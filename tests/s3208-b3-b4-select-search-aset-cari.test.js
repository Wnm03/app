'use strict';
// S3208 (B3 pengunci, B4 cari Buku Aset).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const r=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('B3: dropdown Subkategori (filter & form) tidak dikecualikan dari SelectSearch',()=>{
  const html=r('index.html');
  for(const id of ['kfSub','fSub']){
    const m=html.match(new RegExp('<select[^>]*id="'+id+'"[^>]*>'));
    assert.ok(m,id+' ada');
    assert.ok(!/data-native-select|no-select-search|multiple|size=/.test(m[0]),id+' harus eligible');
  }
  assert.ok(r('scripts/build.js').includes("'modules/shared/select-search.js'"));
});
test('B4: kolom cari Buku Aset terpasang (markup + render + handler)',()=>{
  const html=r('index.html'),a=r('modules/asset/aset.js');
  assert.ok(html.includes('id="assetSearch"')&&html.includes('data-oninput="onAsetSearchInput"'));
  assert.ok(a.includes("document.getElementById('assetSearch')"));
  assert.ok(a.includes('function onAsetSearchInput(){return Aset.renderList();}'));
  assert.ok(a.trimEnd().split(/\r?\n/).length<=1600,'aset.js <= 1600 baris');
});
