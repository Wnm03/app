'use strict';
// S3209: pembayaran tagihan proyek dana==='klien' adalah DANA PROYEK -> tidak boleh jadi talangan owner titipan (tagihan ganda).
const test=require('node:test');
const assert=require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function ctx(dana){
  const calls=[];
  const D={
    renovProjects:[{id:'P1',name:'wallpanel',dana}],
    accounts:[{id:'bri',owners:[{ownerId:'SELF',isSelf:true,porsi:100}]}],
    transactions:[],piutang:[],
  };
  const tx={id:'T1',type:'expense',amount:212000,accountId:'bri',billLinkId:'B1',renovProjectLinkId:'P1',deductionOwnerId:'HOMEIN',titipanLinkId:'HOMEIN',titipanTalangan:true};
  D.transactions.push(tx);
  const c=loadSource(['modules/finance/tx-renov.js'],{
    D,sameId:(a,b)=>String(a)===String(b),toast:()=>{},uid:()=>'u',save:()=>{},
    FinanceTxSOT:{findById:id=>D.transactions.find(t=>t.id===id),patchMetaById:(id,m)=>{calls.push(['patch',id,m]);return true;}},
    maybeCreateTitipanTalanganPiutang:t=>{calls.push(['piutang',t.id]);},
    resolveTxTitipanOwner:()=>({ownerId:'HOMEIN'}),
  },['renovKlienFundTx','billEnsureTalanganPiutang','talanganSyncOnAccountChange']);
  return {c,calls,tx,D};
}
test('S3209: renovKlienFundTx true hanya utk proyek dana klien',()=>{
  assert.equal(ctx('klien').c.renovKlienFundTx(ctx('klien').tx),true);
  assert.equal(ctx('sendiri').c.renovKlienFundTx(ctx('sendiri').tx),false);
  assert.equal(ctx('klien').c.renovKlienFundTx({id:'x'}),false);
});
test('S3209: billEnsureTalanganPiutang tidak membuat piutang utk dana klien',()=>{
  const {c,calls}=ctx('klien');
  assert.equal(c.billEnsureTalanganPiutang('T1'),null);
  assert.deepEqual(calls.filter(x=>x[0]==='piutang'),[]);
});
test('S3209: proyek non-klien tetap membuat piutang talangan (perilaku lama)',()=>{
  const {c,calls}=ctx('sendiri');
  c.billEnsureTalanganPiutang('T1');
  assert.deepEqual(calls.filter(x=>x[0]==='piutang'),[['piutang','T1']]);
});
test('S3209: pindah akun pembayaran dana klien tidak berubah jadi talangan',()=>{
  const {c,calls,tx}=ctx('klien');
  tx.titipanTalangan=undefined;tx.titipanLinkId=undefined;
  assert.equal(c.talanganSyncOnAccountChange(tx,'cash','HOMEIN'),null);
  assert.deepEqual(calls,[]);
  const k2=ctx('sendiri');k2.tx.titipanTalangan=undefined;k2.tx.titipanLinkId=undefined;
  assert.equal(k2.c.talanganSyncOnAccountChange(k2.tx,'cash','HOMEIN'),'toTalangan');
});
