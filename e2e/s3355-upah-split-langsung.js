// Uji browser S3355: pecah bayar upah (titipan+Cash) dan laporan pribadi menghitung upah dibayar langsung. 390x844.
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,500):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 const S=await p.evaluate(()=>{
  const pr=D.renovProjects.find(x=>x.name==='Renov');renovClassifyProject(pr,'pribadi','e2e');
  const tit=D.accounts.find(a=>/Saldo tagihan/i.test(a.name));
  D.tukangWorkers=[{id:'w1',name:'Budi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000}];
  const mk=(id,d,u)=>({id,workerId:'w1',date:d,mode:'jam',upah:u,jamKerja:7,jamLembur:0,projectId:pr.id,renovItemLinkId:null});
  D.tukangAbsensi=[mk('a1','2026-12-08',4000000),mk('a2','2026-12-09',4000000),mk('a3','2026-12-10',4000000),mk('a4','2026-12-11',100000)];save();
  const avail=renovTitipanShortfall(tit.id,'1786280552108',12000000);
  return{avail:avail&&avail.avail,projId:pr.id,titId:tit.id,cashId:'acc_cash',balT:recalcAccBalance(tit.id),balC:recalcAccBalance('acc_cash'),nTx:D.transactions.length,nItems:pr.items.length};});
 console.log('setup',JSON.stringify(S));
 const openForm=async(ids,amount,accId,owner,link)=>{
  await p.evaluate(a=>{Tukang._pendingPaymentEntryIds=a.ids;Tukang._payToken='tkp_e2e_'+Math.random().toString(36).slice(2,7);closeModal('tukangModal');openTxModal('expense');},{ids});await sleep(500);
  await p.evaluate(a=>{document.getElementById('txAmt').value=String(a);Tukang._showPayHint();const c=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));if(c){document.getElementById('txCat').value=c.name;updateSubCatOptions();}document.getElementById('txNote').value='Upah e2e';},amount);
  await p.selectOption('#txAcc',accId);await sleep(300);
  if(owner){const o=await p.$('#txDeductionOwner');if(o)await p.selectOption('#txDeductionOwner',owner);}
  if(link)await p.evaluate(pid=>{const c=document.getElementById('txAddRenov');c.checked=true;toggleTxRenovFields();const ps=document.getElementById('txRenovProject');ps.value=String(pid);updateTxRenovItemOptions();},link);
  await sleep(200);
 };
 const confirmAll=async(max)=>{const seen=[];for(let i=0;i<max;i++){await sleep(500);const vis=await p.evaluate(()=>{const o=document.getElementById('confirmModalOverlay');return o&&o.classList.contains('open')?{t:document.getElementById('confirmModalTitle').textContent,m:document.getElementById('confirmModalMsg').textContent}:null;});if(!vis)break;seen.push(vis);await p.evaluate(()=>document.getElementById('confirmModalOk').click());}return seen;};
 // ---- 1) pecah bayar upah 12jt: titipan + Cash, tertaut proyek
 await openForm(['a1','a2','a3'],12000000,S.titId,'1786280552108',S.projId);
 await p.evaluate(()=>document.querySelector('[data-action="saveTx"]').click());
 const dl=await confirmAll(3);console.log('dialogs',JSON.stringify(dl));await sleep(800);
 ck('dialog Pecah 2 transaksi muncul',dl.some(d=>/Pecah/.test(d.t)),dl[0]);
 const R=await p.evaluate(a=>{const txs=D.transactions.filter(t=>Array.isArray(t.tukangPayAlloc)&&String(t.tukangPayToken||'').startsWith('tkp_'));
  return{txs:txs.map(t=>({amt:t.amount,acc:t.accountId,ded:t.deductionOwnerId||null,alloc:t.tukangPayAlloc.map(r=>r.entryId+':'+r.amount),tok:t.tukangPayToken,renov:t.renovProjectLinkId||null})),
  rem:['a1','a2','a3'].map(id=>Tukang.remaining(D.tukangAbsensi.find(x=>x.id===id))),balT:recalcAccBalance(a.titId),balC:recalcAccBalance(a.cashId),
  items:D.renovProjects.find(x=>String(x.id)===String(a.projId)).items.length,integ:(typeof Tukang.integrityIssues==='function')?Tukang.integrityIssues():null};},S);
 console.log('R',JSON.stringify(R));
 ck('dua transaksi upah, token berbeda',R.txs.length===2&&R.txs[0].tok!==R.txs[1].tok,R.txs.map(t=>t.tok));
 const av=Math.floor(S.avail);
 const t1=R.txs.find(t=>t.acc===S.titId),t2=R.txs.find(t=>t.acc===S.cashId);
 ck('bagian 1 = saldo titipan dari akun titipan (penanggung renov)',t1&&t1.amt===av&&t1.ded==='1786280552108',t1);
 ck('bagian 2 = sisa dari Cash (penanggung SELF)',t2&&t2.amt===12000000-av&&t2.ded==='SELF',t2);
 ck('alokasi terpotong urut tanggal (a1 terbagi dua)',t1&&t2&&t1.alloc.join()==='a1:'+av&&t2.alloc.join()==='a1:'+(4000000-av)+',a2:4000000,a3:4000000',{a:t1&&t1.alloc,b:t2&&t2.alloc});
 ck('semua absensi lunas (sisa 0)',R.rem.every(x=>x===0),R.rem);
 ck('saldo titipan turun tepat bagian 1 (tidak minus)',Math.round(S.balT-R.balT)===av&&R.balT>=0,{b:S.balT,a:R.balT,av});
 ck('saldo Cash turun tepat bagian 2',Math.round(S.balC-R.balC)===12000000-av,{b:S.balC,a:R.balC});
 ck('kedua transaksi tertaut proyek (item bertambah 2)',R.items===S.nItems+2&&R.txs.every(t=>t.renov!==null),{items:R.items,was:S.nItems});
 // ---- 2) upah dibayar langsung (tanpa tautan proyek) dari Cash
 await openForm(['a4'],100000,S.cashId,null,null);
 await p.evaluate(()=>document.querySelector('[data-action="saveTx"]').click());
 const dl2=await confirmAll(2);console.log('dialogs2',JSON.stringify(dl2));await sleep(800);
 const rep=await p.evaluate(a=>{const r=renovPersonalReport(D.renovProjects.find(x=>String(x.id)===String(a.projId)));return{ul:r.upahLangsung,tk:r.totalKeluar,paid:r.paid,tit:r.titipan,pri:r.pribadi};},S);
 console.log('rep',JSON.stringify(rep));
 ck('laporan: upah dibayar langsung 100.000',rep.ul===100000,rep);
 ck('laporan: total keluar = item + upah langsung; sumber dana ikut',rep.tk===rep.paid+100000&&rep.tit+rep.pri===rep.tk,rep);
 await p.evaluate(a=>Renov.openLaporanPribadi(a.projId),S);await sleep(400);
 const txt=await p.evaluate(()=>document.getElementById('renovLapModal').innerText);
 ck('modal menampilkan baris upah langsung & total pengeluaran',/Upah dibayar langsung/.test(txt)&&/Total pengeluaran proyek/.test(txt),txt.slice(0,260));
 ck('tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
