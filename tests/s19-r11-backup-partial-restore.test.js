'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadSource}=require('./helpers/loadSource');

const FILE='modules/shared/backup-restore.js';
const HARDENING='modules/shared/pwa-production-hardening.js';
function scopeCtx(){ return loadSource([HARDENING]); }


test('R11 #71: scope backup kustom selalu ditandai parsial dan merekam filter',()=>{
  const c=scopeCtx();
  const scope=c.PWAProductionHardening.buildCustomBackupScope('2026-11-01','2026-11-29','income',{keuangan:true,shop:false,aset:true},'bulan');
  assert.equal(scope.kind,'custom');
  assert.equal(scope.partial,true);
  assert.deepEqual(Array.from(scope.modules),['aset','keuangan']);
  assert.equal(scope.periode,'bulan');
  assert.equal(scope.transactionType,'income');
  assert.deepEqual({...scope.range},{from:'2026-11-01',to:'2026-11-29'});
});

test('R11 #71: payload custom baru dan legacy dikenali sebagai parsial',()=>{
  const c=scopeCtx();
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload({schemaVersion:1,backupScope:{kind:'custom',partial:true}}),true);
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload({schemaVersion:1,backupCreatedAt:'2026-11-29T00:00:00.000Z',transactions:[]}),true);
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload({schemaVersion:1,backupCreatedAt:'2026-11-29T00:00:00.000Z',transactions:[],accounts:[],products:[],vehicles:[]}),false,'backup lama berbentuk penuh tidak boleh ditolak hanya karena penanda tanggal');
});

test('R11 #71: backup penuh tidak salah dikenali sebagai parsial',()=>{
  const c=scopeCtx();
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload({schemaVersion:1,_integrity:{algorithm:'SHA-256',payloadHash:'a'.repeat(64)},transactions:[],accounts:[],products:[],vehicles:[]}),false);
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload(null),false);
});

test('R20 T10: backup penuh legacy bertanda waktu tetap utuh dan checksum valid',async()=>{
  const c=scopeCtx();
  const payload={schemaVersion:1,backupCreatedAt:'2026-11-29T00:00:00.000Z',transactions:[{id:'t-full',amount:750}],accounts:[{id:'a-full'}],products:[],vehicles:[]};
  const sealed=await c.PWAProductionHardening.sealBackupPayload(payload);
  assert.equal((await c.PWAProductionHardening.verifyBackupPayload(sealed)).ok,true);
  assert.equal(c.PWAProductionHardening.isPartialBackupPayload(sealed),false);
  assert.equal(sealed.transactions[0].amount,750);
});

test('R11 #71: restore menolak backup parsial sebelum snapshot atau mutasi D',async()=>{
  const D={transactions:[{id:'old-1',amount:100},{id:'old-2',amount:200}],accounts:[{id:'a1',baseBalance:1000}],lastBackup:'2026-11-01T00:00:00.000Z'};
  const alerts=[];
  const c=loadSource([HARDENING,FILE],{
    D,SCHEMA_VERSION:1,localStorage:{removeItem(){}},clearS2013RestoreDiagnostic(){},
    FinanceCategorySOT:{takeMergeStats(){return{};}},
    PWAProductionHardening:{verifyBackupPayload:async()=>({ok:true})},
    showAlertModal:async(msg,opts)=>alerts.push({msg,opts}),
  },['applyRestoredData']);
  const before=JSON.stringify(D);
  const ok=await c.applyRestoredData({schemaVersion:1,backupCreatedAt:'2026-11-29T00:00:00.000Z',transactions:[{id:'only-filtered',amount:50}]});
  assert.equal(ok,false);
  assert.equal(JSON.stringify(D),before);
  assert.equal(alerts.length,1);
  assert.match(alerts[0].msg,/backup parsial/i);
  assert.match(alerts[0].msg,/Backup Penuh/);
});

test('R11 #71: custom backup tidak memperbarui lastBackup atau menyembunyikan pengingat backup penuh',()=>{
  const src=fs.readFileSync(FILE,'utf8');
  const start=src.indexOf('function runBackup(){');
  const end=src.indexOf('\n// P23',start);
  assert.ok(start>=0&&end>start,'runBackup harus ditemukan');
  const body=src.slice(start,end);
  assert.match(body,/out\.backupScope=/);
  assert.match(body,/partial:true/);
  assert.match(body,/BackupHistoryAPI\.recordEntry\(\{type:'custom',status:'success',done:\['Backup custom parsial/);
  assert.doesNotMatch(body,/D\.lastBackup\s*=/);
  assert.doesNotMatch(body,/backupBanner[^;]*classList\.add\('hidden'\)/);
  assert.match(body,/Backup penuh tetap perlu dibuat/);
});
