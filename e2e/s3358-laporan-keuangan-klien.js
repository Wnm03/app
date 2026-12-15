// Uji browser S3358 (butir 3): Laporan Keuangan konsisten untuk upah proyek KLIEN (basis Pribadi vs Arus fisik, filter Proyek / Sumber Dana, periode Selamanya). 390x844.
// Jalankan: ROOT=<repo> BACKUP=<backup.json> node e2e/s3358-laporan-keuangan-klien.js
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,400):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 const S=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');pr.status='berjalan';
  D.tukangWorkers=[{id:'w1',name:'Budi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000}];
  const mk=(id,d,u)=>({id,workerId:'w1',date:d,mode:'jam',upah:u,jamKerja:7,jamLembur:0,projectId:String(pr.id),renovItemLinkId:null});
  D.tukangAbsensi=[mk('a1','2026-12-08',150000),mk('a2','2026-12-09',100000),mk('a3','2026-12-10',80000)];save();return{pid:pr.id};});
 const num=s=>+String(s).replace(/[^\d-]/g,'');
 const confirmAll=async(max)=>{for(let i=0;i<max;i++){await sleep(500);const vis=await p.evaluate(()=>{const o=document.getElementById('confirmModalOverlay');return o&&o.classList.contains('open');});if(!vis)break;await p.evaluate(()=>document.getElementById('confirmModalOk').click());}};
 const goLaporan=async()=>{await p.evaluate(()=>{showPage('keuangan');if(typeof setKeuanganTab==='function')setKeuanganTab('laporan');});await sleep(600);await p.evaluate(()=>{const b=[...document.querySelectorAll('#periodeChips .chip-btn')].find(x=>/Selamanya/.test(x.textContent));b.click();});await sleep(500);await p.evaluate(()=>{const f=document.getElementById('lapFilterFold');if(f&&!f.open){const sm=f.querySelector('summary');if(sm)sm.click();else f.open=true;}});await sleep(300);};
 const read=()=>p.evaluate(()=>({out:document.getElementById('lapOut').textContent,inc:document.getElementById('lapIn').textContent,note:(document.getElementById('lapBasisNote')||{}).textContent||''}));
 const basis=async b=>{await p.evaluate(x=>{const e=document.querySelector('[data-lap-basis="'+x+'"]');if(e)e.click();},b);await sleep(400);};
 const filt=async(id,v)=>{await p.selectOption('#'+id,v);await sleep(500);};
 await goLaporan();
 const B={pribadi:num((await read()).out)};await basis('fisik');B.fisik=num((await read()).out);await basis('pribadi');
 console.log('baseline',JSON.stringify(B));
 const pay=async(ids,amount,acc,sumber)=>{
  await p.evaluate(a=>{Tukang._pendingPaymentEntryIds=a.ids;Tukang._payToken='tkp_e2e_'+Math.random().toString(36).slice(2,8);closeModal('tukangModal');openTxModal('expense');},{ids});await sleep(500);
  await p.evaluate(a=>{document.getElementById('txAmt').value=String(a);Tukang._showPayHint();const c=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));if(c){document.getElementById('txCat').value=c.name;updateSubCatOptions();}document.getElementById('txNote').value='Upah e2e laporan keuangan';},amount);
  await p.selectOption('#txAcc',acc);await sleep(300);
  await p.evaluate(pid=>{const c=document.getElementById('txAddRenov');c.checked=true;toggleTxRenovFields();const ps=document.getElementById('txRenovProject');ps.value=String(pid);updateTxRenovItemOptions();if(Tukang._repaintHint)Tukang._repaintHint();},S.pid);await sleep(300);
  await p.evaluate(v=>{document.getElementById('txTukangSumber').value=v;},sumber);
  await p.evaluate(()=>document.querySelector('[data-action="saveTx"]').click());await confirmAll(3);await sleep(900);
 };
 await pay(['a1'],150000,'acc_bri','proyek');
 await pay(['a2'],100000,'acc_cash','talangan-pribadi');
 await pay(['a3'],80000,'acc_cash','talangan-tagih');
 const X=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');const nt=D.transactions.filter(t=>String(t.tukangPayToken||'').startsWith('tkp_e2e_'));
  return{n:nt.length,tot:nt.reduce((s,t)=>s+t.amount,0),klien:nt.map(t=>({amt:t.amount,k:!!isAliranKlienSafe(t),pay:(pr.items.flatMap(i=>i.payments||[]).find(y=>String(y.txId)===String(t.id))||{}).sumberDana})),
   pribadiDelta:nt.filter(t=>!isAliranKlienSafe(t)).reduce((s,t)=>s+t.amount,0),
   linkedExp:D.transactions.filter(t=>t.type==='expense'&&t.renovProjectLinkId!=null&&String(t.renovProjectLinkId)===String(pr.id)).reduce((s,t)=>s+t.amount,0)};});
 console.log('X',JSON.stringify(X));
 ck('3 transaksi upah tercatat (330.000)',X.n===3&&X.tot===330000,X);
 const kProy=X.klien.find(x=>x.pay==='proyek'),kPrib=X.klien.find(x=>x.pay==='talangan-pribadi');
 ck('upah dari rekening proyek = aliran klien; talangan pribadi = pengeluaran pribadi',kProy&&kProy.k===true&&kPrib&&kPrib.k===false,X.klien);
 await goLaporan();
 const A={pribadi:num((await read()).out)};await basis('fisik');const lf=await read();A.fisik=num(lf.out);
 ck('Arus fisik: total naik tepat 330.000 (semua pergerakan uang)',A.fisik-B.fisik===330000,{b:B.fisik,a:A.fisik});
 await basis('pribadi');
 ck('basis Pribadi: naik hanya bagian pengeluaran pribadi (talangan pribadi), bukan dana proyek/aliran klien',A.pribadi-B.pribadi===X.pribadiDelta&&X.pribadiDelta<330000,{delta:A.pribadi-B.pribadi,exp:X.pribadiDelta});
 // filter Proyek: otomatis arus fisik
 await filt('fProyek',String(S.pid));
 const fp=await read();
 const expProj=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');return D.transactions.filter(t=>t.type==='expense'&&isCashEffective(t)&&t.renovProjectLinkId!=null&&String(t.renovProjectLinkId)===String(pr.id)).reduce((s,t)=>s+t.amount,0);});
 ck('filter Proyek wallpanel: total = jumlah transaksi expense tertaut proyek, catatan basis menyebut filter Proyek',num(fp.out)===expProj&&/filter Proyek/.test(fp.note),{ui:fp.out,exp:expProj,note:fp.note.slice(0,80)});
 // filter Sumber Dana (proyek / talangan) vs mesin Arus Dana (renovFundBreakdown)
 const bd=await p.evaluate(()=>{const b=renovFundBreakdown(D.renovProjects.find(x=>x.name==='wallpanel'));return{proyek:b.proyek,talangan:b.talangan};});
 await filt('fSumber','proyek');const sp=num((await read()).out);
 await filt('fSumber','talangan');const st=num((await read()).out);
 ck('filter Sumber "Rekening proyek" (UI) = Arus Dana proyek (mesin)',sp===bd.proyek,{ui:sp,mesin:bd.proyek});
 ck('filter Sumber "Talangan pribadi" (UI) = Arus Dana talangan (mesin)',st===bd.talangan,{ui:st,mesin:bd.talangan});
 await filt('fSumber','semua');await filt('fProyek','semua');
 // kembali ke semula
 const R=await read();ck('filter dikembalikan: total basis Pribadi kembali = nilai setelah pembayaran',num(R.out)===A.pribadi,{ui:R.out,exp:A.pribadi});
 ck('tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
