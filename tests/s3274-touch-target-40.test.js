'use strict';
// S3274: target sentuh >=40px (audit alur ber-data dgn backup nyata).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('S3274: blok CSS 40px untuk Stok, Riwayat Servis, header bulan, baris alur Shop',()=>{
  const css=R('styles.css'); const i=css.indexOf('/* S3274');
  assert.ok(i>0,'blok S3274 ada'); const blk=css.slice(i);
  assert.match(blk,/#stockList \.tx-item > \.tx-del\{width:40px;height:40px;min-width:40px;min-height:40px;\}/);
  assert.match(blk,/#servisList \.servis-history-item > \.servis-history-delete[\s\S]*?min-width:40px;min-height:40px/);
  assert.match(blk,/\.servis-history-month-head\{min-height:40px;\}/);
  assert.match(blk,/#page-shop #businessFlowBody > \.bf-row\{min-height:40px/);
});
test('S3274: baris ringkasan alur Shop yang bisa diklik punya role=button + tabindex',()=>{
  const s=R('modules/shop/business-flow-presenter.js');
  assert.match(s,/bf-row\$\{card\.onClick \? ' u-pointer' : ''\}"\$\{card\.onClick \? ' role="button" tabindex="0"' : ''\}/);
});
