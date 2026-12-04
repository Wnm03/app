'use strict';
// S3090: rentang custom (Keuangan txListFrom/txListTo, Laporan fFrom/fTo) harus memakai tanggal LOKAL untuk 'dari'.
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','modules/finance/tx-list-cashflow.js'),'utf8');
test('S3090: tidak ada new Date(f) polos (UTC) pada rentang custom',()=>{
  assert.ok(!/from:f\?new Date\(f\):/.test(src));
  assert.strictEqual((src.match(/from:f\?new Date\(f\+'T00:00:00'\):new Date\(0\)/g)||[]).length,2);
});
test('S3090: perilaku di zona waktu depan UTC (Jakarta) — tanggal "dari" ikut',()=>{
  const {execFileSync}=require('child_process');
  const code="const f='2026-12-01';const from=new Date(f+'T00:00:00');const tx=new Date(2026,11,1).getTime();process.stdout.write(String(tx>=from.getTime()))";
  for(const tz of ['Asia/Jakarta','UTC','America/New_York']){
    assert.strictEqual(execFileSync(process.execPath,['-e',code],{env:{...process.env,TZ:tz}}).toString(),'true',tz);
  }
});

test('S3091: custom tanpa "sampai" terbuka ke depan (konsisten dgn chip lain & selamanya)',()=>{
  assert.ok(!/to:t2\?new Date\(t2\+'T23:59:59'\):now\}/.test(src));
  assert.strictEqual((src.match(/to:t2\?new Date\(t2\+'T23:59:59'\):new Date\(8640000000000000\)/g)||[]).length,2);
});
