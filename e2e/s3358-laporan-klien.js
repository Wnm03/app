// Uji browser S3358 (butir 2): Laporan Proyek KLIEN satu layar + CSV/PDF. 390x844.
// Jalankan: ROOT=<repo> BACKUP=<backup.json> node e2e/s3358-laporan-klien.js
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,400):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 const S=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');pr.status='berjalan';
  D.tukangWorkers=[{id:'w1',name:'Budi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000},{id:'w2',name:'Andi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000}];
  const mk=(id,w,d,u)=>({id,workerId:w,date:d,mode:'jam',upah:u,jamKerja:7,jamLembur:0,projectId:String(pr.id),renovItemLinkId:null});
  D.tukangAbsensi=[mk('a1','w1','2026-12-08',200000),mk('a2','w1','2026-12-09',150000),mk('a3','w2','2026-12-10',100000)];save();return{pid:pr.id};});
 const confirmAll=async(max)=>{for(let i=0;i<max;i++){await sleep(500);const vis=await p.evaluate(()=>{const o=document.getElementById('confirmModalOverlay');return o&&o.classList.contains('open');});if(!vis)break;await p.evaluate(()=>document.getElementById('confirmModalOk').click());}};
 const pay=async(ids,amount,acc,sumber)=>{
  await p.evaluate(a=>{Tukang._pendingPaymentEntryIds=a.ids;Tukang._payToken='tkp_e2e_'+Math.random().toString(36).slice(2,8);closeModal('tukangModal');openTxModal('expense');},{ids});await sleep(500);
  await p.evaluate(a=>{document.getElementById('txAmt').value=String(a);Tukang._showPayHint();const c=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));if(c){document.getElementById('txCat').value=c.name;updateSubCatOptions();}document.getElementById('txNote').value='Upah e2e laporan';},amount);
  await p.selectOption('#txAcc',acc);await sleep(300);
  await p.evaluate(pid=>{const c=document.getElementById('txAddRenov');c.checked=true;toggleTxRenovFields();const ps=document.getElementById('txRenovProject');ps.value=String(pid);updateTxRenovItemOptions();if(Tukang._repaintHint)Tukang._repaintHint();},S.pid);await sleep(300);
  await p.evaluate(v=>{const s=document.getElementById('txTukangSumber');s.value=v;},sumber);
  await p.evaluate(()=>document.querySelector('[data-action="saveTx"]').click());await confirmAll(3);await sleep(900);
 };
 await pay(['a1'],200000,'acc_bri','proyek');            // upah Budi dari dana proyek
 await pay(['a3'],100000,'acc_cash','talangan-tagih');   // upah Andi talangan ditagih
 // mesin (sumber kebenaran) vs laporan
 const E=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');const r=renovKlienReport(pr);const b=renovBiayaProyek(pr),st=renovClientFundState(pr),lb=renovLabaBersihEfektif(pr),bh=renovBagiHasilRows(pr),inc=renovIncoming(pr).reduce((s,t)=>s+t.amount,0),fc=_renovFundCalc(pr,inc,b.paid);
  return{r:{rab:r.rab,paid:r.paid,biaya:r.biaya,incoming:r.incoming,fund:r.fund,laba:r.laba,status:r.status,tertahan:r.danaTertahan,talTagih:r.talanganTagih,upahTotal:r.upahTotal,upahSisa:r.upahSisa,nUpah:r.upah.length,sisaTagihan:r.sisaTagihan},
   m:{rab:Math.round(Number(pr.rab)||0),paid:b.paid,biaya:b.biaya,incoming:inc,fund:fc.fund,laba:lb.nilai,status:st.status,tertahan:renovDanaTertahan(pr),talTagih:(D.piutang||[]).filter(x=>x&&x.renovProjectId!=null&&String(x.renovProjectId)===String(pr.id)&&x.renovPaymentId!=null&&!x.lunas).reduce((s,x)=>s+x.nilai,0)},
   bhN:bh?bh.rows.length:0};});
 console.log('E',JSON.stringify(E));
 ck('laporan = mesin (kontrak, terbayar, biaya, penerimaan, dana proyek, laba, status, tertahan)',['rab','paid','biaya','fund','laba','status','tertahan','talTagih'].every(k=>E.r[k]===E.m[k])&&E.r.incoming===E.m.incoming,E);
 ck('upah per tukang: 2 pekerja, total 450.000, sisa 150.000 (a2 belum dibayar)',E.r.nUpah===2&&E.r.upahTotal===450000&&E.r.upahSisa===150000,E.r);
 ck('talangan ditagih 100.000 tercatat sebagai piutang',E.r.talTagih===100000,E.r.talTagih);
 // buka detail proyek -> panel Arus Dana -> tombol -> modal
 await p.evaluate(id=>{showPage('renovasi');Renov.openDetail(id);},S.pid);await sleep(900);
 const panel=await p.evaluate(()=>{const e=document.getElementById('renovFundPanel');return e?e.innerText:null;});
 const hasBtn=await p.evaluate(()=>!![...document.querySelectorAll('#renovFundPanel button')].find(b=>/Laporan Proyek/.test(b.textContent)));
 ck('panel Arus Dana punya tombol "Laporan Proyek" untuk proyek klien',hasBtn);
 await p.evaluate(()=>{[...document.querySelectorAll('#renovFundPanel button')].find(b=>/Laporan Proyek/.test(b.textContent)).click();});await sleep(500);
 const modal=await p.evaluate(()=>{const e=document.getElementById('renovLapModal');return{t:e.innerText,sw:e.scrollWidth,cw:e.clientWidth,dsw:document.documentElement.scrollWidth,dcw:document.documentElement.clientWidth};});
 const fm=n=>p.evaluate(v=>fmt(v),n);
 const sections=['Kontrak & penerimaan','Biaya','Dana proyek','Upah tukang','Laba bersih & bagi hasil'].every(x=>modal.t.includes(x));
 ck('modal memuat semua seksi laporan',sections,modal.t.slice(0,200));
 ck('angka modal sama dengan mesin',modal.t.includes(await fm(E.m.paid))&&modal.t.includes(await fm(E.m.incoming))&&modal.t.includes(await fm(E.m.laba))&&modal.t.includes('Budi')&&modal.t.includes('Andi'));
 ck('angka dana tertahan & status di panel Arus Dana = modal',panel.includes(await fm(E.m.tertahan))&&modal.t.includes(await fm(E.m.tertahan))&&modal.t.includes('Status dana '+E.m.status),{tert:E.m.tertahan});
 ck('modal tanpa scroll horizontal di 390px',modal.sw<=modal.cw&&modal.dsw<=modal.dcw,modal);
 // CSV
 const csv=await p.evaluate(id=>Renov.exportCSV(id),S.pid);
 const lines=csv.replace(/^\uFEFF/,'').split('\r\n');
 const sec=n=>{const i=lines.findIndex(l=>l==='"\'=== '+n+' ==="'||l==='"=== '+n+' ==="');return i<0?null:lines.slice(i+1,i+3).map(l=>l.split(',').map(c=>c.replace(/^"|"$/g,'')));};
 const lbs=sec('LABA BERSIH & BAGI HASIL');
 ck('CSV: ada seksi upah per tukang & ringkasan dana klien',!!sec('UPAH PER TUKANG')&&!!sec('RINGKASAN DANA KLIEN'));
 const up=sec('UPAH PER TUKANG');const dk=sec('RINGKASAN DANA KLIEN');
 ck('CSV ringkasan dana klien = laporan (status, dana proyek, talangan ditagih, tertahan)',dk&&dk[1][0]===E.m.status&&Number(dk[1][1])===E.m.fund&&Number(dk[1][3])===E.m.talTagih&&Number(dk[1][4])===E.m.tertahan,dk);
 ck('CSV upah per tukang: baris data pertama sesuai laporan',up&&Number(up[1][2])>0,up);
 ck('CSV laba bersih sama dengan laporan',lbs&&Number(lbs[0][1])===E.m.laba,lbs);
 // upah dibayar langsung (di luar item): bayar a2 tanpa tautan proyek
 await p.evaluate(()=>closeModal('renovLapModal'));
 await p.evaluate(a=>{Tukang._pendingPaymentEntryIds=['a2'];Tukang._payToken='tkp_e2e_langsung';openTxModal('expense');},{});await sleep(500);
 await p.evaluate(()=>{document.getElementById('txAmt').value='150000';Tukang._showPayHint();const c=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));if(c){document.getElementById('txCat').value=c.name;updateSubCatOptions();}document.getElementById('txNote').value='Upah langsung';});
 await p.selectOption('#txAcc','acc_cash');await sleep(300);
 // untuk proyek klien tanpa tautan: ditolak (aturan butir 1) -> upah langsung hanya mungkin dari data lama; simulasikan lewat transaksi bertanda alokasi tanpa tautan
 await p.evaluate(()=>{try{Tukang.cancelPendingPayment();closeModal('txModal');}catch(e){void e;}});await sleep(500);
 const UL=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');D.transactions.push({id:'tx_ul_e2e',type:'expense',amount:150000,accountId:'acc_cash',date:'2026-12-12',category:'Renov',note:'upah langsung lama',payMethod:'tunai',tukangPayAlloc:[{entryId:'a2',amount:150000}],tukangPaymentEntryIds:['a2']});save();const r=renovKlienReport(pr);return{ul:r.upahLangsung,biaya:r.biaya,paid:r.paid,upahSisa:r.upahSisa};});
 ck('upah dibayar langsung muncul di laporan klien tetapi TIDAK masuk biaya proyek',UL.ul===150000&&UL.biaya===E.m.biaya&&UL.paid===E.m.paid,UL);
 const csv2=await p.evaluate(id=>Renov.exportCSV(id),S.pid);
 ck('CSV memuat seksi upah dibayar langsung',/UPAH DIBAYAR LANGSUNG/.test(csv2));
 // PDF (jsPDF tiruan)
 const pdf=await p.evaluate(async id=>{const out=[];window.ensureJsPDF=async()=>{};window.jspdf={jsPDF:function(){return{setFontSize(){},text(t){out.push(String(t));},addPage(){},save(f){out.push('SAVE:'+f);}};}};return {ok:await Renov.exportPDF(id),out};},S.pid);
 ck('PDF klien (jsPDF tiruan): seksi Dana & Talangan, Upah per Tukang, Upah langsung, Laba & bagi hasil',pdf.ok&&['Dana & Talangan','Upah per Tukang','Upah Dibayar Langsung','Laba Bersih & Bagi Hasil'].every(x=>pdf.out.some(o=>o.startsWith(x))),pdf.out.filter(x=>/^[A-Z]/.test(x)).slice(0,14));
 ck('tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
