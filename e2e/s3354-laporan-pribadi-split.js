// Uji browser S3354: laporan proyek pribadi, pecah bayar titipan+Cash, label sumber, peringatan Cash minus, CSV pribadi. 390x844.
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,400):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 const setup=await p.evaluate(()=>{
  const pr=D.renovProjects.find(x=>x.name==='Renov');const r=renovClassifyProject(pr,'pribadi','e2e');
  const tit=D.accounts.find(a=>/Saldo tagihan/i.test(a.name)),cash=D.accounts.find(a=>a.id==='acc_cash');
  const balT=recalcAccBalance(tit.id),balC=recalcAccBalance(cash.id);
  D.tukangWorkers=[{id:'w1',name:'Budi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000}];
  D.tukangAbsensi=[{id:'a1',workerId:'w1',date:'2026-12-10',mode:'jam',upah:150000,jamKerja:7,jamLembur:0,projectId:pr.id,renovItemLinkId:null},{id:'a2',workerId:'w1',date:'2026-12-11',mode:'jam',upah:200000,jamKerja:7,jamLembur:2,projectId:pr.id,renovItemLinkId:null}];
  const sf0=renovTitipanShortfall(tit.id,'1786280552108',Math.round(Math.max(0,balT))+300000);const harga=Math.round(Math.max(0,balT))+300000;
  const it={id:'it_e2e',name:'Semen tes',harga,grup:'Material',payments:[]};pr.items.push(it);save();
  return{avail:sf0&&Math.floor(sf0.avail),cls:r,projId:pr.id,titId:tit.id,cashId:cash.id,balT,balC,harga,owners:renovAccountOwners(tit.id).map(o=>o.ownerId)};
 });
 console.log('setup',JSON.stringify(setup));
 ck('klasifikasi pribadi',setup.cls&&setup.cls.ok!==false,setup.cls);
 // --- Pecah bayar
 await p.evaluate(a=>{showPage('renovasi');Renov.curId=a.projId;Renov.openPayModal(a.projId,'it_e2e');Renov._payMode='installment';Renov._renderPayModal();},setup);await sleep(400);
 await p.selectOption('#renovPayAccount',setup.titId);await sleep(200);
 const ownerSel=await p.$('#renovPayOwner');if(ownerSel){await p.selectOption('#renovPayOwner','1786280552108');}
 await p.fill('#renovPayAmount',String(setup.harga));
 await p.evaluate(()=>document.querySelector('[data-action="Renov.submitItemPayment"]').click());await sleep(500);
 const dlg1=await p.evaluate(()=>({t:document.getElementById('confirmModalTitle').textContent,m:document.getElementById('confirmModalMsg').textContent,ok:document.getElementById('confirmModalOk').textContent}));
 console.log('dialog',JSON.stringify(dlg1));
 ck('dialog tawarkan pecah bayar',/Pecah/.test(dlg1.t)&&/Cash/.test(dlg1.m),dlg1);
 await p.evaluate(()=>document.getElementById('confirmModalOk').click());await sleep(900);
 const st=await p.evaluate(a=>{const pr=D.renovProjects.find(x=>String(x.id)===String(a.projId)),it=pr.items.find(x=>x.id==='it_e2e');
  const txs=it.payments.map(y=>{const t=D.transactions.find(z=>String(z.id)===String(y.txId));return{amt:y.amount,acc:t.accountId,ded:t.deductionOwnerId||null};});
  return{n:it.payments.length,txs,paid:_renovItemPaidAmount(it),balT:recalcAccBalance(a.titId),balC:recalcAccBalance(a.cashId),label:renovItemSourceLabel(it)};},setup);
 console.log('after',JSON.stringify(st));
 ck('2 pembayaran tercatat & item lunas',st.n===2&&st.paid===setup.harga,st);
 ck('bagian titipan = batas min(saldo akun, sisa pemilik), saldo tidak minus',st.txs[0].amt===setup.avail&&Math.round(setup.balT-st.balT)===setup.avail&&st.balT>=0,{avail:st.txs[0].amt,balT:st.balT});
 ck('sisa dari Cash',st.txs[1].acc===setup.cashId&&st.txs[1].amt===setup.harga-setup.avail,st.txs[1]);
 ck('saldo Cash berkurang tepat bagian 2',Math.round(setup.balC-st.balC)===setup.harga-setup.avail,{before:setup.balC,after:st.balC});
 const row=await p.evaluate(()=>{const e=document.querySelector('[data-renov-item-id="it_e2e"] .tx-meta');return e?e.textContent:null;});
 ck('baris item tampil sumber titipan + Cash (bukan hanya Cash)',row&&/titipan/.test(row)&&/Cash/.test(row)&&/Lunas/.test(row),row);
 // --- Laporan pribadi
 await p.evaluate(a=>Renov.openLaporanPribadi(a.projId),setup);await sleep(400);
 const rep=await p.evaluate(()=>document.getElementById('renovLapModal').innerText);
 console.log(rep.replace(/\n+/g,' | '));
 await p.screenshot({path:'/home/claude/work/s3354-laporan.png'});
 ck('laporan memuat Budi & sisa upah 350.000',/Budi/.test(rep)&&/350\.000/.test(rep),null);
 ck('laporan memuat Dana Titipan dan Uang pribadi',/Dana Titipan/.test(rep)&&/Uang pribadi/.test(rep),null);
 const csv=await p.evaluate(a=>Renov.exportCSV(a.projId),setup);
 ck('CSV pribadi tanpa Sisa Tagihan Klien/Dana Proyek/DP+Termin',!/Sisa Tagihan Klien|Dana Proyek|DP\+Termin|Klien/.test(csv.split('=== DAFTAR ITEM')[0]),csv.split('=== DAFTAR ITEM')[0].slice(0,300));
 ck('CSV memuat UPAH PER TUKANG dan SUMBER DANA PER PEMILIK',/UPAH PER TUKANG/.test(csv)&&/SUMBER DANA PER PEMILIK/.test(csv),null);
 // --- Cash minus
 await p.evaluate(a=>{closeModal('renovLapModal');const pr=D.renovProjects.find(x=>String(x.id)===String(a.projId));pr.items.push({id:'it_big',name:'Besar',harga:1000000,grup:'Material',payments:[]});save();Renov.openPayModal(a.projId,'it_big');Renov._payMode='installment';Renov._renderPayModal();},setup);await sleep(300);
 await p.selectOption('#renovPayAccount',setup.cashId);await sleep(200);
 await p.fill('#renovPayAmount','1000000');
 await p.evaluate(()=>document.querySelector('[data-action="Renov.submitItemPayment"]').click());await sleep(500);
 const dlg2=await p.evaluate(()=>document.getElementById('confirmModalMsg').textContent);
 ck('peringatan saldo Cash minus',/Saldo Cash hanya/.test(dlg2)&&/minus/.test(dlg2),dlg2);
 await p.evaluate(()=>document.getElementById('confirmModalCancel').click());await sleep(300);
 const n=await p.evaluate(()=>D.renovProjects.find(x=>x.name==='Renov').items.find(i=>i.id==='it_big').payments.length);
 ck('batal = tidak ada pembayaran',n===0,n);
 ck('tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
