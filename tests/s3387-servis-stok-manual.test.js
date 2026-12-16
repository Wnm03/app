'use strict';
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','modules/vehicle/servis.js'),'utf8');
test('S3387: openModal tidak memilih stok otomatis dari nama',()=>{
  assert.ok(!/populatePartSelect\(matchStock/.test(src));
});
test('S3387: stok ditolak memunculkan pesan',()=>{
  assert.strictEqual((src.match(/if\(!ok\)toast\('⚠️ Stok sparepart tidak cukup/g)||[]).length,2);
});
