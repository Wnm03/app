'use strict';
// S3349 — (1) proyek absen terbawa ke form bayar, (2) "Pakai ke Item" tidak menulis ke form tersembunyi,
// (3) label "Di Renovasi" membedakan lunas/belum dibayar, (4) hint/tombol alokasi di wrapper (bukan di baris flex jumlah).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadSource}=require('./helpers/loadSource');
const same=(a,b)=>String(a)===String(b);
function mk(D,extra){
  return loadSource(['modules/business/tukang-absensi.js'],Object.assign({D,getWeekRange:()=>({start:new Date()}),sameId:same,fmtFull:n=>'Rp'+n,escapeHtml:String,
    FinanceTxSOT:{patchMetaById(){}}},extra||{}),['Tukang']).Tukang;
}
const base=()=>({
  tukangWorkers:[{id:'w1',name:'Budi'}],
  tukangAbsensi:[
    {id:'a1',workerId:'w1',date:'2026-12-01',upah:100000,projectId:'p1'},
    {id:'a2',workerId:'w1',date:'2026-12-02',upah:40000,projectId:'p1'},
    {id:'a3',workerId:'w1',date:'2026-12-03',upah:10000}],
  transactions:[],
  renovProjects:[{id:'p1',name:'Wallpanel',dana:'klien',items:[]},{id:'p2',name:'Renov',items:[{id:'it1',paid:true},{id:'it2',paid:false}]}]
});

test('S3349 #1: pendingProjectInfo — satu proyek / campuran / tanpa tanda',()=>{
  const D=base();const T=mk(D);
  T._pendingPaymentEntryIds=['a1','a2'];
  assert.deepEqual(JSON.parse(JSON.stringify(T.pendingProjectInfo())),{projectId:'p1'});
  T._pendingPaymentEntryIds=['a1','a3'];            // a3 belum ditandai -> campuran
  assert.equal(T.pendingProjectInfo().mixed,true);
  T._pendingPaymentEntryIds=['a3'];
  assert.equal(T.pendingProjectInfo(),null);
  D.tukangAbsensi[1].projectId='p2';T._pendingPaymentEntryIds=['a1','a2']; // dua proyek berbeda
  assert.equal(T.pendingProjectInfo().mixed,true);
});

test('S3349 #1: _prefillProjectLink mencentang panel & memilih proyek absen (bukan proyek pertama)',()=>{
  const D=base();let toggled=0,repainted=0,items=0;
  const chk={checked:false},ps={value:'p2',_opts:['p1','p2']};
  const els={txAddRenov:chk,txRenovProject:ps};
  const T=mk(D,{document:{getElementById:id=>els[id]||null},toggleTxRenovFields(){toggled++;},updateTxRenovItemOptions(){items++;}});
  T._repaintHint=()=>{repainted++;};
  T._pendingPaymentEntryIds=['a1','a2'];
  T._prefillProjectLink();
  assert.equal(chk.checked,true);assert.equal(ps.value,'p1');
  assert.equal(toggled,1);assert.equal(repainted,1);assert.equal(items,1);
});

test('S3349 #1: campuran -> tidak mencentang, hanya memberi tahu',()=>{
  const D=base();const msgs=[];
  const chk={checked:false},ps={value:'p2'};
  const els={txAddRenov:chk,txRenovProject:ps};
  const T=mk(D,{document:{getElementById:id=>els[id]||null},toast:m=>msgs.push(m)});
  T._pendingPaymentEntryIds=['a1','a3'];
  T._prefillProjectLink();
  assert.equal(chk.checked,false);assert.equal(ps.value,'p2');
  assert.equal(msgs.length,1);assert.match(msgs[0],/per proyek/);
});

test('S3349 #2: applyToItem menolak bila form item tersembunyi (offsetParent null) dan tidak menulis apa pun',()=>{
  const D=base();const msgs=[];
  const harga={value:'',offsetParent:null};let closed=0;
  const T=mk(D,{document:{getElementById:id=>id==='renovItemHarga'?harga:null},toast:m=>msgs.push(m),closeModal(){closed++;},
    RenovCalc:{_pendingDetail:null}});
  T.calcRange=()=>({total:210000,entryIds:['a1'],from:'2026-12-01',to:'2026-12-03',detail:''});
  T.applyToItem();
  assert.equal(harga.value,'');assert.equal(closed,0);
  assert.match(msgs[0],/Tambah Item Biaya/);
});

test('S3349 #3: label Di Renovasi membedakan lunas vs belum dibayar; total tetap = dibayar + renov + sisa',()=>{
  const D=base();
  D.tukangAbsensi=[
    {id:'x1',workerId:'w1',date:'2026-12-01',upah:100000,renovItemLinkId:'it1'},   // item lunas
    {id:'x2',workerId:'w1',date:'2026-12-02',upah:50000,renovItemLinkId:'it2'},    // item belum lunas
    {id:'x3',workerId:'w1',date:'2026-12-03',upah:30000}];
  const T=mk(D);const m=T.workerSummary('w1');
  assert.equal(m.renovLunas,100000);assert.equal(m.renovBelum,50000);assert.equal(m.renov,150000);
  assert.equal(m.total,m.paid+m.renov+m.sisa);
  const line=T.summaryLine('w1');
  assert.match(line,/Di Renovasi \(lunas\) Rp100000/);
  assert.match(line,/Di Renovasi \(<b>belum dibayar<\/b>\) Rp50000/);
});

test('S3349 #4: hint/tombol/panel ditaruh di wrapper SESUDAH baris jumlah, bukan di dalam baris flex',()=>{
  const src=fs.readFileSync(path.resolve(__dirname,'../modules/business/tukang-absensi.js'),'utf8');
  assert.match(src,/id='txTukangWrap'/);
  assert.match(src,/insertAdjacentElement\('afterend',wrap\)/);
  assert.doesNotMatch(src,/amtEl\.parentNode\.appendChild\((el|btn|panel)\)/);
  assert.match(src,/'txTukangWrap'\]\.forEach/);
});

test('S3349b: grup Cara Bayar disembunyikan selama bayar upah dan dipulihkan saat selesai/batal',()=>{
  const D=base();
  const grp={style:{display:''}};const pm={closest:()=>grp};
  const T=mk(D,{document:{getElementById:id=>id==='pmTunai'?pm:null}});
  T._togglePayMethod(false);assert.equal(grp.style.display,'none');
  T.cancelPendingPayment();assert.equal(grp.style.display,'');
});

test('S3349b: kartu proyek hanya punya satu tombol Absensi Tukang (tanpa duplikat "Kalkulator Upah")',()=>{
  for(const f of ['index.html','app_production.html']){
    const h=fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
    assert.equal((h.match(/data-action="Tukang\.openModal"/g)||[]).length,1,f);
    assert.doesNotMatch(h,/Kalkulator Upah/);
  }
});
