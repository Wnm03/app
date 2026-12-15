// Uji browser S3354: total Laporan (periode Selamanya) per filter Penanggung = jumlah transaksi ber-penanggung itu. 390x844.
// Jalankan: ROOT=<repo> BACKUP=<backup.json> node e2e/s3354-laporan-penanggung.js
const h=require('./dana-proyek-browser/harness');const fs=require('fs');
const BK=JSON.parse(fs.readFileSync(process.env.BACKUP,'utf8'));
let fail=0;const ck=(n,ok,d)=>{if(!ok)fail++;console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,300):''));};
(async()=>{
 const H=await h.start({width:390,height:844},true);const {p,errs}=H;const sleep=ms=>p.waitForTimeout(ms);
 await p.evaluate(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1500);
 await p.evaluate(()=>{showPage('keuangan');if(typeof setKeuanganTab==='function')setKeuanganTab('laporan');});await sleep(600);
 await p.evaluate(()=>{const b=[...document.querySelectorAll('#periodeChips .chip-btn')].find(x=>/Selamanya/.test(x.textContent));b.click();});await sleep(500);
 const read=async()=>p.evaluate(()=>({out:document.getElementById('lapOut').textContent,visible:document.getElementById('lapOut').offsetParent!==null}));
 const num=s=>+String(s).replace(/[^\d]/g,'');
 const all=await read();console.log('semua',all);
 const opts=await p.evaluate(()=>[...document.getElementById('fPenanggung').options].map(o=>[o.value,o.textContent]));console.log(opts);
 const exp=await p.evaluate(()=>{const r={};const f=(k,fn)=>r[k]=D.transactions.filter(t=>t.type==='expense'&&fn(t)).reduce((s,t)=>s+t.amount,0);
  const oids=new Set(D.transactions.filter(t=>t.deductionOwnerId).map(t=>String(t.deductionOwnerId)));
  oids.forEach(o=>{r['o:'+o]={explicit:D.transactions.filter(t=>t.type==='expense'&&String(t.deductionOwnerId)===o).reduce((s,t)=>s+t.amount,0),viaFn:D.transactions.filter(t=>t.type==='expense'&&txPenanggungOwnerId(t)===o).reduce((s,t)=>s+t.amount,0)};});
  r.totalExp=D.transactions.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);return r;});
 console.log('expected',JSON.stringify(exp));
 await p.evaluate(()=>document.querySelector('[data-lap-basis="fisik"]').click());await sleep(400);const fis=await read();ck('Semua Penanggung + Arus fisik = total pengeluaran',num(fis.out)===exp.totalExp,{ui:fis.out,exp:exp.totalExp,pribadi:all.out});await p.evaluate(()=>document.querySelector('[data-lap-basis="pribadi"]').click());await sleep(300);
 for(const [v] of opts){ if(v==='semua')continue;
  await p.selectOption('#fPenanggung',v);await sleep(500);
  const got=num((await read()).out);
  const e=exp[v];
  const want=e?e.viaFn:await p.evaluate(k=>D.transactions.filter(t=>t.type==='expense'&&(k==='o:SELF'?txPenanggungOwnerId(t)==='SELF':k==='self'?txPenanggungKind(t)==='self':k==='titipan'?txPenanggungKind(t)==='titipan':k==='milik_lain'?txPenanggungKind(t)==='milik_lain':false)).reduce((s,t)=>s+t.amount,0),v);
  ck('Filter '+v+' (UI) = jumlah per penanggung',got===want,{got,want,explicit:e&&e.explicit});
 }
 await p.screenshot({path:'/home/claude/work/s3354-lap.png'});
 ck('Tanpa error JS',errs.filter(e=>!/ERR_NAME_NOT_RESOLVED/.test(e)).length===0,errs);
 await H.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(2);});
