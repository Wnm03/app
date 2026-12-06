'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(process.cwd(),f),'utf8');
test('S3184: satu pemilih Perlakuan dana, dua opsi eksplisit, draft laba kontrol sekunder default mati',()=>{
 const ui=read('modules/finance/renov-modal-ui.js');
 assert.match(ui,/<label class="fl" for="billRenovModalMode">Perlakuan dana<\/label>/);
 assert.match(ui,/<option value="talangan">Ditalangi<\/option>/);
 assert.match(ui,/<option value="invest">Investasi saya<\/option>/);
 assert.match(ui,/id="billRenovModalSync" type="checkbox"/);
 assert.match(ui,/Samakan porsi laba dengan porsi modal/);
 assert.match(ui,/Hanya mengisi draft Bagi Hasil, tidak tersimpan sampai Anda menekan Simpan\./);
 assert.match(ui,/renovModalSyncProfitDraft:!!\(inv&&w\.querySelector\('#billRenovModalSync'\)/);
});
test('S3184: detail pembayaran punya pemilih Perlakuan dana + tombol samakan laba hanya saat investasi',()=>{
 const renov=read('modules/home/renovasi.js');
 assert.match(renov,/RenovModalFlow\.paymentTreatment\(p\.id,it\.id,pay\.id\)/);
 assert.match(renov,/data-onchange="RenovModalUI\.changePaymentTreatment"/);
 assert.match(renov,/treatment==='invest'&&\(Number\(p\.rab\)>0\|\|p\.bagiHasil\)/);
 assert.match(renov,/bhFromModal\(projectId\)/);
});
test('S3184: txModal tidak ditambah jalur investasi modal; form tagihan tetap jalur utama',()=>{
 const tx=read('modules/finance/transaksi-b.js');const txRenov=read('modules/finance/tx-renov.js');
 assert.doesNotMatch(tx,/renovModalInvest|renovModalOffsetOwnerId/);
 const linkedForm=txRenov.slice(txRenov.indexOf('function applyTxRenovFromTx'),txRenov.indexOf('function ',txRenov.indexOf('function applyTxRenovFromTx')+10));assert.doesNotMatch(linkedForm,/renovModalInvest|renovModalOffsetOwnerId|renovModalContribution/);
 const tagihan=read('modules/finance/tagihan-kalender.js');
 assert.ok(tagihan.split('\n').length<=1600);
 assert.match(tagihan,/RenovModalFlow\.txMeta\(b\.renovModalSyncProfitDraft===true\)/);
 assert.equal((tagihan.match(/RenovModalFlow\.afterPaymentSaved\(_payTxId\)/g)||[]).length,4);
 assert.equal((tagihan.match(/_billSaved===false\)\{_paymentAtomic\.rollbackAfterCommit\(\);_paymentAtomicCommitted=false;throw new Error\('SAVE_FAILED'\);\}/g)||[]).length,4);
});
test('S3184: tidak menambah inline event handler pada UI dinamis',()=>{
 const ui=read('modules/finance/renov-modal-ui.js');const renov=read('modules/home/renovasi.js');
 assert.doesNotMatch(ui,/\son(click|change|input)=/i);assert.doesNotMatch(renov,/\son(click|change|input)=/i);
});
