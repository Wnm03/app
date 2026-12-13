'use strict';
// S3286: laporan lengkap satu file HTML. Angka & keamanan isi.
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const {loadSource}=require('./helpers/loadSource');
const baca=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function muat(D,extra={}){
  return loadSource(['laporan-lengkap.js'],Object.assign({D},extra),['kumpulkanLaporanLengkap','buildLaporanLengkapHTML']);
}
const DATA={
  profile:{nama:'W'},
  transactions:[
    {type:'income',amount:1000,category:'Gaji',date:'2026-10-05'},
    {type:'expense',amount:300,category:'<img src=x>',date:'2026-12-01'},
    {type:'transfer_out',amount:999,date:'2026-12-01'},
    {type:'expense',amount:500,date:'2026-12-02',hitungKas:false},
    {type:'income',amount:700,date:'2026-12-03',klien:true},
    {type:'expense',amount:800,date:'2027-01-01'},
  ],
  accounts:[{id:'a',name:'Cash',balance:-50}],
};
test('arus kas: tanpa transfer, catatan saja, aliran klien, dan tanggal depan; bulan kosong tetap ada',()=>{
  const m=muat(DATA,{isAliranKlienSafe:t=>!!t.klien}).kumpulkanLaporanLengkap('2026-12-13');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m.arusKas)),[{ym:'2026-10',masuk:1000,keluar:0},{ym:'2026-11',masuk:0,keluar:0},{ym:'2026-12',masuk:0,keluar:300}]);
  assert.strictEqual(m.jumlahTx,2);
});
test('kontrol negatif: tanpa aturan klien, 700 ikut terhitung',()=>{
  const m=muat(DATA).kumpulkanLaporanLengkap('2026-12-13');
  assert.strictEqual(m.arusKas[2].masuk,700);
});
test('HTML mandiri: nama di-escape, tanpa skrip/URL luar, rumus yang hilang dilaporkan',()=>{
  const app=muat(DATA);
  const m=app.kumpulkanLaporanLengkap('2026-12-13');
  const h=app.buildLaporanLengkapHTML(m);
  assert.ok(h.startsWith('<!DOCTYPE html>'));
  assert.ok(h.includes('&lt;img src=x&gt;'));
  assert.ok(!h.includes('<img'));
  assert.ok(!/<script|https?:\/\//i.test(h));
  assert.ok(m.catatan.length>0&&h.includes('cara cadangan'));
});
test('data kosong tidak membuat laporan gagal',()=>{
  const app=muat({});
  assert.ok(app.buildLaporanLengkapHTML(app.kumpulkanLaporanLengkap('2026-12-13')).includes('Belum ada data'));
});
test('terpasang: tombol, lazy loader, aksi, dan precache offline',()=>{
  for(const f of ['index.html','app_production.html']) assert.ok(baca(f).includes('data-action="unduhLaporanLengkap"'),f);
  assert.ok(baca('modules/shared/feature-lazy-loader.js').includes("'laporan-lengkap.js'"));
  assert.ok(baca('modules/shared/features-helpers-global-security.js').includes('unduhLaporanLengkap: typeof ensureLaporanLengkapScripts'));
  assert.ok(baca('sw.js').includes("'./laporan-lengkap.js'"));
});
