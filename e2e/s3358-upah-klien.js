// Uji browser S3358 (butir 1): upah absensi -> proyek KLIEN (wallpanel). 390x844.
// Jalankan: ROOT=<repo> BACKUP=<backup.json> node e2e/s3358-upah-klien.js
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,400):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 const M=()=>p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');const st=renovClientFundState(pr);return{biaya:renovBiayaProyek(pr).biaya,laba:renovLabaBersihAuto(pr).nilai,status:st.status,reason:st.reason,cost:st.cost,tertahan:st.danaTertahan,audit:renovMarkerAudit(pr.id).length,items:pr.items.length,piutang:(D.piutang||[]).filter(x=>x&&x.renovPaymentId!=null).length,ntx:D.transactions.length};});
 const S=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');pr.status='berjalan';
  D.tukangWorkers=[{id:'w1',name:'Budi',upahJam:20000,jamKerjaNormal:7,upahLemburJam:30000}];
  const mk=(id,d,u)=>({id,workerId:'w1',date:d,mode:'jam',upah:u,jamKerja:7,jamLembur:0,projectId:String(pr.id),renovItemLinkId:null});
  D.tukangAbsensi=[mk('a1','2026-12-08',200000),mk('a2','2026-12-09',150000),mk('a3','2026-12-10',100000),mk('a4','2026-12-11',50000)];save();return{pid:pr.id};});
 const B=await M();console.log('awal',JSON.stringify(B));
 ck('awal: HIJAU, audit 0',B.status==='HIJAU'&&B.audit===0,B);
 const confirmAll=async(max)=>{const seen=[];for(let i=0;i<max;i++){await sleep(500);const vis=await p.evaluate(()=>{const o=document.getElementById('confirmModalOverlay');return o&&o.classList.contains('open')?{t:document.getElementById('confirmModalTitle').textContent,m:document.getElementById('confirmModalMsg').textContent}:null;});if(!vis)break;seen.push(vis);await p.evaluate(()=>document.getElementById('confirmModalOk').click());}return seen;};
 const openForm=async(ids,amount,acc,opt={})=>{
  await p.evaluate(a=>{Tukang._pendingPaymentEntryIds=a.ids;Tukang._payToken='tkp_e2e_'+Math.random().toString(36).slice(2,8);closeModal('tukangModal');openTxModal('expense');},{ids});await sleep(500);
  await p.evaluate(a=>{document.getElementById('txAmt').value=String(a);Tukang._showPayHint();const c=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));if(c){document.getElementById('txCat').value=c.name;updateSubCatOptions();}document.getElementById('txNote').value='Upah e2e klien';},amount);
  await p.selectOption('#txAcc',acc);await sleep(300);
  if(opt.link!==false)await p.evaluate(pid=>{const c=document.getElementById('txAddRenov');c.checked=true;toggleTxRenovFields();const ps=document.getElementById('txRenovProject');ps.value=String(pid);updateTxRenovItemOptions();if(Tukang._repaintHint)Tukang._repaintHint();c.dispatchEvent(new Event('change'));},S.pid);
  await sleep(300);
  if(opt.sumber!==undefined){await p.evaluate(v=>{const s=document.getElementById('txTukangSumber');if(s){s.value=v;s.dispatchEvent(new Event('change'));}},opt.sumber);}
  await sleep(150);
 };
 const save=async()=>{await p.evaluate(()=>document.querySelector('[data-action="saveTx"]').click());const d=await confirmAll(3);await sleep(900);return d;};
 const closeTx=async()=>{await p.evaluate(()=>{try{closeModal('txModal');}catch(e){void e;}try{Tukang.cancelPendingPayment();}catch(e){void e;}});await sleep(700);};
 // ---- A) bayar a1 dari BRI (akun tempat DP masuk) -> default Dana Proyek
 await openForm(['a1'],200000,'acc_bri');
 const sel=await p.evaluate(()=>{const s=document.getElementById('txTukangSumber');return s?{v:s.value,vis:s.offsetParent!==null,n:s.options.length}:null;});
 ck('selector sumber dana muncul untuk proyek klien, default Dana Proyek (akun DP)',sel&&sel.vis&&sel.v==='proyek',sel);
 await save();
 const A=await M();
 const itA=await p.evaluate(()=>{const pr=D.renovProjects.find(x=>x.name==='wallpanel');const it=pr.items.find(i=>i.upahTukang);return it?{h:it.harga,pays:it.payments.map(x=>x.sumberDana+':'+x.amount),paid:it.paid}:null;});
 ck('item upah klien ber-payments[] + sumberDana proyek',itA&&itA.pays.join()==='proyek:200000'&&itA.paid,itA);
 ck('biaya naik tepat 200.000 sekali',A.biaya-B.biaya===200000&&A.items===B.items+1,{b:B.biaya,a:A.biaya});
 ck('laba bersih turun tepat 200.000',B.laba-A.laba===200000,{b:B.laba,a:A.laba});
 ck('status dana tetap HIJAU, marker audit 0',A.status==='HIJAU'&&A.audit===0,A);
 ck('cost dana proyek +200.000 dan dana tertahan -200.000 (tidak dipotong ganda)',A.cost-B.cost===200000&&B.tertahan-A.tertahan===200000,{cost:[B.cost,A.cost],t:[B.tertahan,A.tertahan]});
 // ---- B) validasi: tanpa tautan proyek ditolak; tautan tanpa sumber dana ditolak
 const n0=(await M()).ntx;
 await openForm(['a2'],150000,'acc_bri',{link:false});await save();
 ck('upah proyek klien tanpa tautan proyek ditolak (tidak ada transaksi baru)',(await M()).ntx===n0);await closeTx();
 await openForm(['a2'],150000,'acc_cash',{sumber:''});await save();
 ck('tautan klien tanpa sumber dana ditolak',(await M()).ntx===n0);await closeTx();
 // ---- C) talangan ditagih dari Cash -> piutang, bukan dana proyek
 const preC=await M();
 await openForm(['a2'],150000,'acc_cash',{sumber:'talangan-tagih'});await save();
 const C=await M();
 ck('talangan-tagih: biaya +150.000, piutang talangan bertambah 1',C.biaya-preC.biaya===150000&&C.piutang===preC.piutang+1,{b:[preC.biaya,C.biaya],pi:[preC.piutang,C.piutang]});
 ck('talangan-tagih: cost dana proyek tidak berubah, HIJAU, audit 0',C.cost===preC.cost&&C.status==='HIJAU'&&C.audit===0,C);
 // ---- D) dibayar sebagian lalu lunas (a3 = 100.000: 40.000 + 60.000)
 const preD=await M();
 await openForm(['a3'],40000,'acc_bri');await save();
 await openForm(['a3'],60000,'acc_bri');await save();
 const D2=await M();
 const rem=await p.evaluate(()=>Tukang.remaining(D.tukangAbsensi.find(x=>x.id==='a3')));
 ck('bayar sebagian lalu lunas: absensi sisa 0',rem===0,rem);
 ck('bayar sebagian lalu lunas: biaya +100.000 tepat sekali',D2.biaya-preD.biaya===100000&&D2.cost-preD.cost===100000,{b:[preD.biaya,D2.biaya],c:[preD.cost,D2.cost]});
 ck('bayar sebagian: HIJAU, audit 0',D2.status==='HIJAU'&&D2.audit===0,D2);
 // ---- E) hapus transaksi upah a1 -> item ikut terhapus, laba kembali
 const preE=await M();
 const delId=await p.evaluate(()=>{const t=D.transactions.find(t=>Array.isArray(t.tukangPayAlloc)&&t.tukangPayAlloc.some(r=>r.entryId==='a1'));return t&&t.id;});
 await p.evaluate(id=>{delTx(id);},delId);await confirmAll(3);await sleep(900);
 const E=await M();
 ck('hapus tx upah: item upah terhapus (bukan tertinggal sebagai rencana)',E.items===preE.items-1,{i:[preE.items,E.items]});
 ck('hapus tx upah: biaya & cost turun 200.000, laba kembali',preE.biaya-E.biaya===200000&&preE.cost-E.cost===200000&&E.laba-preE.laba===200000,{b:[preE.biaya,E.biaya],l:[preE.laba,E.laba]});
 ck('hapus tx upah: HIJAU, audit 0, absensi a1 belum dibayar lagi',E.status==='HIJAU'&&E.audit===0&&await p.evaluate(()=>Tukang.remaining(D.tukangAbsensi.find(x=>x.id==='a1'))===200000),E);
 // ---- F) layout HP: selector tidak membuat scroll horizontal
 await openForm(['a4'],50000,'acc_bri');
 const lay=await p.evaluate(()=>{const m=document.getElementById('txModal')||document.body;return{sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth};});
 ck('form bayar upah klien tanpa scroll horizontal di 390px',lay.sw<=lay.cw,lay);
 await closeTx();
 ck('tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
