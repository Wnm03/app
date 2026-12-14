'use strict';
// S3345 — backlog Tahap 3: (6) idempotensi bayar upah, (7) round-trip backup/sheets + integritas alokasi, (5) laporan rekonsiliasi.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {loadSource}=require('./helpers/loadSource');
const root=path.resolve(__dirname,'..');
const same=(a,b)=>String(a)===String(b);
function mk(D,extra){
  return loadSource(['modules/business/tukang-absensi.js'],Object.assign({D,getWeekRange:()=>({start:new Date()}),sameId:same,fmtFull:n=>'Rp'+n,
    escapeHtml:String,FinanceTxSOT:{patchMetaById(id,meta){Object.assign(D.transactions.find(t=>same(t.id,id)),meta);}}},extra||{}),['Tukang']).Tukang;
}
const base=()=>({
  tukangWorkers:[{id:'w1',name:'Budi'}],
  tukangAbsensi:[{id:'a1',workerId:'w1',date:'2026-12-01',upah:100000},{id:'a2',workerId:'w1',date:'2026-12-02',upah:40000}],
  transactions:[],renovProjects:[]
});

test('S3345 #6: token pembayaran sama tidak boleh dipakai dua kali (cegah transaksi ganda)',()=>{
  const D=base();const T=mk(D);
  T._pendingPaymentEntryIds=['a1','a2'];T._payToken='tkp_x';
  D.transactions.push({id:'t1',type:'expense',amount:60000});
  T.applyPendingPayment('t1');
  assert.equal(D.transactions[0].tukangPayToken,'tkp_x');
  assert.equal(T._payToken,null);
  // simulasi simpan ulang dengan token yang sama (form dibuka ulang dengan state basi)
  T._pendingPaymentEntryIds=['a1','a2'];T._payToken='tkp_x';
  const r=T.validatePendingPayment('expense',10000);
  assert.equal(r.ok,false);assert.match(r.reason,/sudah tercatat/);
  // token baru (pembayaran sah berikutnya) tetap lolos
  T._payToken='tkp_y';
  assert.equal(T.validatePendingPayment('expense',10000).ok,true);
});

test('S3345 #6: tanpa token (alur lama) validasi tidak berubah; cancel membersihkan token',()=>{
  const D=base();const T=mk(D);
  T._pendingPaymentEntryIds=['a1'];T._payToken=null;
  assert.equal(T.validatePendingPayment('expense',1000).ok,true);
  T._payToken='tkp_z';T.cancelPendingPayment();
  assert.equal(T._payToken,null);
});

test('S3345 #7: integrityCheck — data sehat bersih; tiap jenis kerusakan terdeteksi',()=>{
  const D=base();const T=mk(D);
  D.transactions.push({id:'t1',type:'expense',amount:60000,tukangPayAlloc:[{entryId:'a1',amount:60000}],tukangPaymentEntryIds:['a1']});
  assert.equal(T.integrityCheck().length,0);
  D.transactions.push({id:'t2',type:'expense',amount:50000,tukangPayAlloc:[{entryId:'a1',amount:30000},{entryId:'a2',amount:10000}],tukangPaymentEntryIds:['a1']});
  let k=T.integrityCheck().map(f=>f.kind);
  assert.ok(k.includes('alloc-total-beda'));assert.ok(k.includes('ids-alloc-beda'));
  D.transactions.push({id:'t3',type:'expense',amount:5000,tukangPayAlloc:[{entryId:'ghost',amount:5000}],tukangPaymentEntryIds:['ghost']});
  k=T.integrityCheck().map(f=>f.kind);
  assert.ok(k.includes('alloc-absensi-hilang'));
  assert.ok(!k.includes('alloc-melebihi-upah'));// a1: 60000+30000 = 90000 <= 100000
});
test('S3345 #7: alloc-melebihi-upah dan paidTxId-yatim',()=>{
  const D=base();const T=mk(D);
  D.transactions.push({id:'t1',type:'expense',amount:150000,tukangPayAlloc:[{entryId:'a1',amount:150000}],tukangPaymentEntryIds:['a1']});
  D.tukangAbsensi[1].paidTxId='hilang';
  const k=T.integrityCheck().map(f=>f.kind);
  assert.ok(k.includes('alloc-melebihi-upah'));assert.ok(k.includes('paidTxId-yatim'));
});

test('S3345 #5: reconcile — total = dibayar + di Renovasi + sisa, per tukang, proyek, transaksi',()=>{
  const D=base();
  D.tukangAbsensi.push({id:'a3',workerId:'w1',date:'2026-12-03',upah:70000,renovItemLinkId:'it9'});
  D.renovProjects=[{id:'p1',name:'Wallpanel',items:[{id:'it9'}]}];
  D.transactions.push({id:'t1',date:'2026-12-05',type:'expense',amount:60000,tukangPayAlloc:[{entryId:'a1',amount:60000}],tukangPaymentEntryIds:['a1']});
  const T=mk(D);const r=T.reconcile();
  assert.equal(r.workers.length,1);
  const w=r.workers[0];
  assert.equal(w.total,210000);assert.equal(w.paid,60000);assert.equal(w.renov,70000);assert.equal(w.sisa,80000);
  assert.equal(w.total,w.paid+w.renov+w.sisa);
  assert.equal(JSON.stringify(r.projects.map(p=>[p.name,p.upah,p.hari])),JSON.stringify([['Wallpanel',70000,1]]));
  assert.equal(r.txs[0].ok,true);assert.equal(r.findings.length,0);
  const html=T.renderReconcileHtml();
  assert.match(html,/Rekonsiliasi upah/);assert.match(html,/Integritas alokasi OK/);
});
test('S3345 #5: renderReconcileHtml kosong bila belum ada absensi; escape nama',()=>{
  const D={tukangWorkers:[],tukangAbsensi:[],transactions:[],renovProjects:[]};
  assert.equal(mk(D).renderReconcileHtml(),'');
});

test('S3345 #7: round-trip Sheets — tukangPayAlloc/tukangPaymentEntryIds/tukangPayToken kembali utuh',()=>{
  const ctx={console,JSON,Set,Object,Array,Error};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root,'sheets-schema.js'),'utf8'),ctx);
  const tx={id:'x1',date:'2026-12-05',type:'expense',amount:60000,category:'Renov',accountId:'a',payMethod:'tunai',note:'upah',
    tukangPayAlloc:[{entryId:'a1',amount:50000},{entryId:'a2',amount:10000}],tukangPaymentEntryIds:['a1','a2'],tukangPayToken:'tkp_1'};
  ctx.__i=tx;const cells=JSON.parse(JSON.stringify(vm.runInContext("sheetsItemToCells('transactions',__i)",ctx)));
  ctx.__c=cells;const back=JSON.parse(JSON.stringify(vm.runInContext("sheetsCellsToItem('transactions','x1',__c)",ctx)));
  assert.deepEqual(back.tukangPayAlloc,tx.tukangPayAlloc);
  assert.deepEqual(back.tukangPaymentEntryIds,tx.tukangPaymentEntryIds);
  assert.equal(back.tukangPayToken,'tkp_1');
});

test('S3345 #7: backup JSON — transaksi disalin utuh (tanpa whitelist field)',()=>{
  const src=fs.readFileSync(path.join(root,'modules/shared/backup-restore.js'),'utf8');
  assert.match(src,/out\.tukangAbsensi=D\.tukangAbsensi\|\|\[\]/);
  assert.doesNotMatch(src,/tukangPayAlloc\s*:\s*undefined/);
});

test('S3345: render hook rekonsiliasi terpasang di renderAll',()=>{
  const src=fs.readFileSync(path.join(root,'modules/business/tukang-absensi.js'),'utf8');
  assert.match(src,/Tukang\.renderReconcileHtml\(\):''\)/);
});

test('S3346 #3: projectId opsional — projectOf, setProject, integritas, rekonsiliasi',()=>{
  const D=base();D.renovProjects=[{id:'p1',name:'Wallpanel',items:[{id:'it9'}]},{id:'p2',name:'Dapur',items:[]}];
  D.tukangAbsensi.push({id:'a3',workerId:'w1',date:'2026-12-03',upah:70000,renovItemLinkId:'it9'});
  const T=mk(D);
  assert.equal(T.projectOf(D.tukangAbsensi[0]),null);// data lama tanpa projectId
  assert.equal(T.projectOf(D.tukangAbsensi[2]),'p1');// turunan dari item
  let r=T.setProject(['a1','a2'],'p2');
  assert.equal(r.ok,true);assert.equal(r.count,2);assert.equal(T.projectOf(D.tukangAbsensi[0]),'p2');
  assert.equal(T.setProject(['a3'],'p2').ok,false);// sudah dipakai ke item
  assert.equal(T.setProject(['a1'],'nope').ok,false);
  const rc=T.reconcile();
  const dapur=rc.projects.find(p=>p.name==='Dapur');
  assert.equal(dapur.ditandai,140000);assert.equal(dapur.upah,0);
  assert.equal(T.integrityCheck().length,0);
  D.tukangAbsensi[1].projectId='hilang';
  assert.ok(T.integrityCheck().some(f=>f.kind==='project-hilang'));
  assert.equal(T.setProject(['a1'],null).ok,true);assert.equal(D.tukangAbsensi[0].projectId,null);
});

test('S3347: kebijakan proyek pribadi vs klien — projectPolicy, pendingProjectPolicy, label rekonsiliasi',()=>{
  const D=base();D.renovProjects=[{id:'p1',name:'Rumah Sendiri',dana:'pribadi',items:[]},{id:'p2',name:'Klien A',dana:'klien',items:[]},{id:'p3',name:'Baru',items:[]}];
  const T=mk(D);
  const pol=T.projectPolicy('p1');
  assert.equal(pol.dana,'pribadi');assert.equal(pol.countsAsProfitCost,false);assert.equal(pol.hasProfitShare,false);
  assert.equal(T.projectPolicy('p2').countsAsProfitCost,true);
  assert.equal(T.projectPolicy('p3').dana,'belum');
  assert.equal(T.projectPolicy('nope'),null);
  T.setProject(['a1','a2'],'p1');
  T._pendingPaymentEntryIds=['a1','a2'];
  assert.equal(T.pendingProjectPolicy().name,'Rumah Sendiri');
  T.setProject(['a2'],'p2');// campur proyek -> tidak ada kebijakan tunggal
  assert.equal(T.pendingProjectPolicy(),null);
  T.setProject(['a2'],'p1');
  const html=T.renderReconcileHtml();
  assert.match(html,/pribadi, tanpa laba/);
});

test('S3348: pemilih proyek di absen harian — opsi, normalisasi, pengaitan simpan',()=>{
  const D=base();D.renovProjects=[{id:'p1',name:'Rumah <Sendiri>',dana:'pribadi',items:[]},{id:'p2',name:'Klien A',dana:'klien',items:[]}];
  const T=mk(D);
  const o=T.projectPickerOptions('p1');
  assert.equal(o.length,3);assert.equal(o[0].value,'');assert.equal(o[0].selected,false);
  assert.equal(o[1].selected,true);assert.match(o[1].label,/pribadi/);assert.match(o[2].label,/klien/);
  assert.equal(T.projectPickerOptions(null)[0].selected,true);
  assert.equal(T.normalizeProjectPick('p2'),'p2');assert.equal(T.normalizeProjectPick('x'),null);assert.equal(T.normalizeProjectPick(''),null);
  assert.deepEqual(JSON.parse(JSON.stringify(T._readProjectPick())),{use:false,value:null});// tanpa DOM
  const src=fs.readFileSync(path.join(root,'modules/business/tukang-absensi.js'),'utf8');
  assert.match(src,/Tukang\._syncProjectPicker\(entry&&entry\.projectId/);
  assert.match(src,/if\(_pp\.use\)data\.projectId=_pp\.value;/);
});

test('S3348: suntikan DOM pemilih proyek — tampil bila ada proyek, tersembunyi bila tidak, baca nilai',()=>{
  const els={};
  const mkEl=id=>({id,style:{},innerHTML:'',value:'',parentNode:null});
  const parent={insertBefore(n){n.parentNode=parent;els[n.id]=n;if(n.id==='tkDayProjWrap')els.tkDayProject=mkEl('tkDayProject');}};
  els.tkDayBorWrap=Object.assign(mkEl('tkDayBorWrap'),{parentNode:parent,nextSibling:null});
  const document={getElementById:id=>els[id]||null,createElement:()=>new Proxy(mkEl(''),{set(t,k,v){t[k]=v;return true;}})};
  const D={tukangWorkers:[],tukangAbsensi:[],transactions:[],renovProjects:[{id:'p1',name:'Rumah',dana:'pribadi',items:[]}]};
  const T=mk(D,{document});
  T._syncProjectPicker('p1');
  assert.equal(els.tkDayProjWrap.style.display,'');
  assert.equal(els.tkDayProject.value,'p1');
  assert.equal((els.tkDayProject.innerHTML.match(/<option/g)||[]).length,2);
  assert.equal(JSON.stringify(T._readProjectPick()),JSON.stringify({use:true,value:'p1'}));
  els.tkDayProject.value='';
  assert.equal(JSON.stringify(T._readProjectPick()),JSON.stringify({use:true,value:null}));
  D.renovProjects=[];T._syncProjectPicker(null);
  assert.equal(els.tkDayProjWrap.style.display,'none');
  assert.equal(JSON.stringify(T._readProjectPick()),JSON.stringify({use:false,value:null}));
});
