'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('S3206-A1: Riwayat BBM membedakan "belum ada catatan" dari "tidak cocok dengan filter/pencarian"',()=>{
 const src=read('car-notes.js');
 assert.match(src,/_bbmFiltered=logs\.length>0&&\(_jenisFilter!=='all'\|\|!!_searchFilter\)/);
 assert.match(src,/Tidak ada catatan BBM yang cocok dengan filter\/pencarian/);
 assert.match(src,/Belum ada catatan BBM/);
});

test('S3206-A2: Riwayat Servis menampilkan pesan khusus saat pencarian tanpa hasil',()=>{
 const src=read('modules/vehicle/servis-b.js');
 assert.match(src,/_historySearch\?'Tidak ada catatan servis yang cocok dengan pencarian'/);
 assert.match(src,/Belum ada catatan servis/);
});

test('S3206-A3: grid Akun dengan filter pemilik tanpa hasil menampilkan pesan, bukan kosong',()=>{
 const src=read('modules/shared/modules-render.js');
 assert.match(src,/!accGridList\.length&&D\.accounts\.length>0\)\?'<div class="empty"[^']*Tidak ada akun dengan kepemilikan ini/);
});

test('S3207-K1: Kelola Kategori punya kolom cari yang memfilter kategori dan subkategori',()=>{
 const html=read('index.html'),src=read('modules/shared/modules-render.js');
 const tag=(html.match(/<input[^>]*id="catSearchInput"[^>]*>/)||[''])[0];
 assert.ok(tag);assert.match(tag,/data-oninput="onCatSearchInput"/);assert.doesNotMatch(tag,/data-oninput="[^"]*\(/);
 assert.match(src,/function onCatSearchInput\(\)/);
 assert.match(src,/_catQ=String\(\(document\.getElementById\('catSearchInput'\)/);
 assert.match(src,/Tidak ada kategori\/subkategori yang cocok/);
 assert.match(src,/cat-sub-list\$\{_catQ\?' open':''\}/);
});
