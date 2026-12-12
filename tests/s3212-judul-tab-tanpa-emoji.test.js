'use strict';
const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const emo=/[\u{1F300}-\u{1FAFF}☀-➿⭐⬆]/u;
const pat=/<(?:div|button)[^>]*class="(?:page-title|cn-tab|kel-subtab|lap-subtab|pjk-subtab|dhb-subtab|cni-subtab|cnb-subtab|budget-tab-btn)[^"]*"[^>]*>([^<]*)</g;
test('S3212: judul halaman dan label tab utama tanpa emoji (lebih minimalis)',()=>{
  let n=0;const bad=[];
  for(const m of html.matchAll(pat)){n++;if(emo.test(m[1]))bad.push(m[1].trim());}
  assert.ok(n>=45,'elemen judul/tab ditemukan: '+n);
  assert.deepEqual(bad,[]);
});
test('S3212: teks label tab tetap ada (hanya emoji dihapus)',()=>{
  for(const t of ['>Ringkasan<','>Transaksi<','>Kasir<','>Beli/Kulak<','>Buku Aset<','>Zakat<','>Keamanan<'])assert.ok(html.includes(t),t);
});
