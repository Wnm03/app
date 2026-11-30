'use strict';
// R4b #73/#60: tes kunci kontrak tampilan; jalur dialog browser tidak tersedia di harness ini.
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const read=(p)=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('R4b #73 [baca-sumber]: dialog impor merangkum pemasukan dan pengeluaran terpisah',()=>{
 const s=read('modules/shared/backup-restore.js');
 const i=s.indexOf('let confirmMsg=`Ditemukan ${imported.length} transaksi baru setelah deduplikasi.');
 assert.ok(i>=0);
 const part=s.slice(i,i+900);
 assert.match(part,/Ringkasan nominal/);
 assert.match(part,/t\.type==='income'/);
 assert.match(part,/t\.type==='expense'/);
});
test('R4b #60 [baca-sumber]: kuota live berlabel basis biaya dan tombol isi berlabel basis nilai',()=>{
 const s=read('modules/asset/investasi-view.js');
 assert.match(s,/Kuota sisa \(basis biaya\)/);
 assert.match(s,/Isi dari kuota sisa \(basis nilai\)/);
});
