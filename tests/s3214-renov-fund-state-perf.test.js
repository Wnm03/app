'use strict';
const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','modules/home/renovasi.js'),'utf8');
const i=src.indexOf('function renovClientFundState(p)');
const body=src.slice(i,src.indexOf('\n',i));
test('S3214: renovClientFundState tidak lagi memindai semua transaksi per pembayaran',()=>{
  assert.ok(body.includes('const _txById=new Map()'));
  assert.ok(body.includes('_txById.get(String(pay.txId))'));
  assert.ok(!/txs\.find\(t=>t&&sameId\(t\.id,pay\.txId\)\)/.test(body));
  assert.ok(body.includes('_projAcc()'));
  assert.ok(!/_renovClientProjectAccounts\(p\.id\)\.has/.test(body));
  assert.ok(body.includes('const _pids=new Set(D.renovProjects.map'));
});
test('S3214: hasil sama dgn definisi lama pada data sintetis (DP, refund, pembayaran, id ganda, DP yatim)',()=>{
  const vm=require('node:vm');
  const fnSrc=body;
  const mk=(impl)=>{
    const ctx={D:{renovProjects:[{id:1,dana:'klien',items:[{payments:[{txId:10,amount:100,sumberDana:null},{txId:11,amount:50,sumberDana:'proyek'},{txId:99,amount:5,sumberDana:'proyek'}]}]}],
      transactions:[{id:5,type:'income',renovDpProjectId:1,accountId:'a',amount:1000},{id:6,type:'expense',renovRefundProjectId:1,amount:100},{id:10,type:'expense',accountId:'a',amount:100},{id:10,type:'expense',accountId:'z',amount:1},{id:11,type:'expense',accountId:'b',amount:50},{id:7,type:'income',renovDpProjectId:77,accountId:'a',amount:1}]},
      sameId:(a,b)=>String(a)===String(b),renovClientAccountEligible:()=>true,_renovDpOutside:()=>({luarSaldo:false,nonSelf:false}),
      renovAkunTitipan:()=>false,_renovIdSelf:()=>true,renovAlasanPembayaranTitipan:()=>'x',renovPencairanValid:()=>0,renovPencairanLain:()=>0,
      _renovClientProjectAccounts:(pid)=>new Set((ctx.D.transactions).filter(t=>t&&t.type==='income'&&String(t.renovDpProjectId)===String(pid)&&t.accountId).map(t=>String(t.accountId)))};
    vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','modules/shared/cash-effective.js'),'utf8'),ctx);vm.runInContext(impl,ctx);return ctx;
  };
  const lama=fnSrc.replace(/\/\* S3214[^*]*\*\//,'').replace("const _txById=new Map();txs.forEach(t=>{if(t&&!_txById.has(String(t.id)))_txById.set(String(t.id),t);});let _pa=null;const _projAcc=()=>_pa||(_pa=_renovClientProjectAccounts(p.id));","")
    .replace("_txById.get(String(pay.txId))","txs.find(t=>t&&sameId(t.id,pay.txId))").replace("_projAcc().has","_renovClientProjectAccounts(p.id).has")
    .replace("const _pids=new Set(D.renovProjects.map(x=>String(x.id)));","").replace("!_pids.has(String(t.renovDpProjectId))","!D.renovProjects.some(x=>sameId(x.id,t.renovDpProjectId))");
  assert.notEqual(lama,fnSrc);
  const a=mk(fnSrc),b=mk(lama);
  const ra=vm.runInContext('renovClientFundState(D.renovProjects[0])',a),rb=vm.runInContext('renovClientFundState(D.renovProjects[0])',b);
  assert.deepEqual(JSON.parse(JSON.stringify(ra)),JSON.parse(JSON.stringify(rb)));
  assert.ok(ra.issues===undefined);assert.ok(/DP proyek yatim/.test(ra.reason)&&/Pembayaran tanpa transaksi/.test(ra.reason));
});
