'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { koreksi, segel, integritasOk } = require('../scripts/koreksi-backup-talangan-ganda-s3209.js');
const mk=(dana,lunas)=>({
  renovProjects:[{id:1,dana}],
  transactions:[{id:10,type:'expense',amount:212000,renovProjectLinkId:1,billLinkId:5,titipanTalangan:true,titipanLinkId:'H',deductionOwnerId:'H'},
                {id:11,type:'expense',amount:52078,renovProjectLinkId:1,billLinkId:6,deductionOwnerId:'SELF'}],
  piutang:[{id:99,autoTxId:10,nilai:212000,lunas:!!lunas}],
  billsArchive:[{id:5,renovProjectLinkId:1,deductionOwnerId:'H'},{id:6,renovProjectLinkId:1,deductionOwnerId:'H'}],bills:[],
});
test('koreksi: dana klien -> penanda talangan lepas, piutang hapus, pemilik SELF',()=>{
  const d=mk('klien');const r=koreksi(d);
  assert.deepEqual(r.tx,[10]);assert.equal(d.piutang.length,0);
  assert.equal(d.transactions[0].titipanTalangan,undefined);assert.equal(d.transactions[0].deductionOwnerId,'SELF');
  assert.deepEqual(d.billsArchive.map(b=>b.deductionOwnerId),['SELF','SELF']);
});
test('koreksi: proyek bukan klien / piutang sudah lunas -> tidak disentuh',()=>{
  const a=mk('sendiri');assert.deepEqual(koreksi(a).tx,[]);assert.equal(a.piutang.length,1);
  const b=mk('klien',true);const r=koreksi(b);assert.deepEqual(r.piutangDilewati,[99]);assert.equal(b.piutang.length,1);assert.equal(b.transactions[0].titipanTalangan,true);
});
test('koreksi: idempoten',()=>{
  const d=mk('klien');koreksi(d);const r2=koreksi(d);assert.deepEqual(r2.tx,[]);
});
test('segel: checksum hasil koreksi lolos verifikasi & berubah bila data diubah',()=>{
  const d=segel(mk('klien'));assert.equal(integritasOk(d),true);
  d.transactions[0].amount=1;assert.equal(integritasOk(d),false);
});
