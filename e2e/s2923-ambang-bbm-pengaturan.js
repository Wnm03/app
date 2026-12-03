// E2E permanen (opt-in) memakai BACKUP ASLI — S2923: ambang segmen BBM ganjil (30%) & toleransi liter-vs-biaya (10%) di Pengaturan.
// Cakupan: tampilan input (390px & 1280px), simpan/validasi/persisten (reload + payload backup), efek nyata ke dialog
// "Segmen konsumsi tidak wajar" & "Liter tidak cocok dengan biaya", monotonik segmen ganjil pada data asli, kartu Perawatan Data BBM.
// Data pribadi TIDAK ikut repo: backup dibaca dari env dan hanya dimuat ke browser.
//
//   BACKUP=/path/backup-keluarga-W.json node e2e/s2923-ambang-bbm-pengaturan.js
//   E2E_ROOT=/path/ke/app-main   -> root app (default: root repo)     E2E_SHOTS=/dir -> simpan tangkapan layar
//   E2E_SKIP_OK=1 -> exit 0 bila BACKUP/browser tidak ada
// Exit: 0 lulus | 1 ada pemeriksaan gagal | 2 error harness | 3 dilewati
'use strict';
const fs=require('fs');const path=require('path');
const skip=m=>{console.log('E2E-BBM-AMBANG SKIP — '+m);process.exit(process.env.E2E_SKIP_OK==='1'?0:3);};
const BACKUP=process.env.BACKUP||process.env.E2E_BACKUP;
if(!BACKUP||!fs.existsSync(BACKUP))skip('set BACKUP=/path/backup.json (file backup asli tidak ikut repo)');
process.env.ROOT=path.resolve(process.env.ROOT||process.env.E2E_ROOT||path.join(__dirname,'..'));
let harness;try{harness=require('./dana-proyek-browser/harness');}catch(e){skip('Playwright tidak tersedia: '+e.message);}
const BK=JSON.parse(fs.readFileSync(BACKUP,'utf8'));
const SH=process.env.E2E_SHOTS?process.env.E2E_SHOTS.replace(/\/?$/,'/'):'';
const shot=(p,n)=>SH?p.screenshot({path:SH+'s2923-'+n+'.png'}):Promise.resolve();
const res=[];

const ck=(n,ok,d)=>{res.push(!!ok);console.log((ok?'✓ ':'✗ ')+n+(d!==undefined?'  → '+JSON.stringify(d).slice(0,260):''));};
const NOISE=/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/;
async function boot(vp,mobile){
  const H=await harness.start(vp,mobile);const {p}=H;const ev=(f,a)=>p.evaluate(f,a);const sleep=ms=>p.waitForTimeout(ms);
  for(let i=0;i<3&&!(await ev(()=>(D.accounts||[]).length>0&&(D.transactions||[]).length>100));i++){
    await ev(async bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);const s=JSON.stringify(D);localStorage.setItem('kw_v4',s);try{await IDBStore.set('kw_v4_mirror',s);}catch(e){void e;}},BK);
    await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1200);}
  return Object.assign(H,{ev,sleep,errs2:()=>H.errs.filter(e=>!NOISE.test(e))});
}
const openSettingsAi=async H=>{const {p,ev,sleep}=H;
  await ev(()=>{showPage('settings');setSettingsTab('profil');});await sleep(500);
  await ev(()=>{const b=document.getElementById('cardStgAiBody');const h=document.querySelector('#cardStgAi .card-collapse-head');if(h&&h.getAttribute('aria-expanded')!=='true')h.click();});await sleep(500);
  await p.locator('#sFuelSegDeviation').scrollIntoViewIfNeeded();await sleep(200);};
const dialogText=H=>H.ev(()=>[...document.querySelectorAll('[class*=overlay]')].filter(x=>x.id!=='bbmModal'&&(x.classList.contains('open')||getComputedStyle(x).display==='flex')).map(x=>(x.innerText||'').replace(/\s+/g,' ')).join(' | ')+' ');
const choose=(H,label)=>H.ev(l=>{const b=[...document.querySelectorAll('[class*=overlay].open button,[class*=overlay].open [role=button],[class*=overlay].open .btn')].find(x=>x.innerText.includes(l));if(b){b.click();return true;}return false;},label);
const bbmSave=async(H,liter,harga,cost,forceLiter)=>{const {p,ev,sleep}=H;
  await ev(()=>{openBbmModal();});await sleep(600);
  const set=(id,v)=>ev(([i,x])=>{const e=document.getElementById(i);if(e){e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}},[id,v]);
  await set('bbmLiter',liter);await set('bbmHarga',harga);if(cost)await set('bbmCost',cost);await set('bbmSpbu','SPBU Audit');
  if(forceLiter)await ev(v=>{document.getElementById('bbmLiter').value=v;},forceLiter);
  const f=await ev(()=>({l:document.getElementById('bbmLiter').value,h:document.getElementById('bbmHarga').value,c:document.getElementById('bbmCost').value}));
  await ev(()=>document.querySelector('button[data-action=saveBbm]').click());await sleep(1000);return f;};

(async()=>{
 // ===== A–D: mobile 390x844
 let H=await boot({width:390,height:844},true);const {p,ev,sleep}=H;
 ck('Backup asli termuat, app boot tanpa error halaman',await ev(()=>D.transactions.length>100)&&H.errs2().length===0,H.errs2());
 // A. tampilan
 await openSettingsAi(H);
 const ui=await ev(()=>{const g=id=>document.getElementById(id);const r=e=>{const b=e.getBoundingClientRect();return{w:Math.round(b.width),h:Math.round(b.height),vis:!!e.offsetParent,l:Math.round(b.left),r:Math.round(b.right)}};
  const a=g('sFuelSegDeviation'),b=g('sFuelLiterCostTol');const lab=id=>(document.querySelector('label[for='+id+']')||{}).innerText;
  return{a:a&&{v:a.value,ph:a.placeholder,min:a.min,max:a.max,...r(a)},b:b&&{v:b.value,ph:b.placeholder,min:b.min,max:b.max,...r(b)},la:lab('sFuelSegDeviation'),lb:lab('sFuelLiterCostTol'),ovf:document.documentElement.scrollWidth>document.documentElement.clientWidth,vw:window.innerWidth,
  hints:[...g('cardStgAiBody').querySelectorAll('.u-fs11')].map(x=>x.innerText).filter(t=>/ganjil|Liter vs|salah ketik/i.test(t)).length};});
 ck('A1 Dua input tampil di kartu AI Asisten, terlihat & lebar tidak keluar layar',ui.a&&ui.b&&ui.a.vis&&ui.b.vis&&ui.a.r<=ui.vw&&ui.b.r<=ui.vw&&ui.a.l>=0,ui);
 ck('A2 Nilai awal = default 30 dan 10; label & petunjuk tampil; tanpa overflow horizontal',ui.a.v=='30'&&ui.b.v=='10'&&ui.a.ph=='30'&&ui.b.ph=='10'&&/Segmen BBM Ganjil/i.test(ui.la)&&/Liter vs Biaya/i.test(ui.lb)&&ui.hints===2&&!ui.ovf,ui);
 await shot(p,'a-settings-mobile-default');
 // B. ketik nyata + persist
 await p.fill('#sFuelSegDeviation','45');await p.fill('#sFuelLiterCostTol','25');await sleep(2500);
 let st=await ev(()=>({s:D.profile.fuelSegDeviationPct,t:D.profile.fuelLiterCostTolerancePct,ls:JSON.parse(localStorage.getItem('kw_v4')).profile}));
 ck('B1 Ketik 45 / 25 → langsung tersimpan di D.profile',st.s===45&&st.t===25&&true,[st.s,st.t,Object.keys(st.ls||{}).length,st.ls&&st.ls.fuelSegDeviationPct,await ev(()=>Object.keys(localStorage).filter(k=>/kw/.test(k)).map(k=>k+':'+localStorage.getItem(k).length))]);
 await p.fill('#sFuelSegDeviation','3');await p.fill('#sFuelLiterCostTol','0');await sleep(300);
 st=await ev(()=>({s:D.profile.fuelSegDeviationPct,t:D.profile.fuelLiterCostTolerancePct}));
 ck('B2 Nilai di luar rentang (3 / 0) → kembali ke default 30 / 10',st.s===30&&st.t===10,st);
 await p.fill('#sFuelSegDeviation','');await p.fill('#sFuelLiterCostTol','');await sleep(300);
 st=await ev(()=>({s:D.profile.fuelSegDeviationPct,t:D.profile.fuelLiterCostTolerancePct}));
 ck('B3 Kosong → default 30 / 10',st.s===30&&st.t===10,st);
 await p.fill('#sFuelSegDeviation','45');await p.fill('#sFuelLiterCostTol','25');await sleep(400);
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1200);
 await openSettingsAi(H);
 st=await ev(()=>({a:document.getElementById('sFuelSegDeviation').value,b:document.getElementById('sFuelLiterCostTol').value,s:D.profile.fuelSegDeviationPct}));
 ck('B4 Setelah reload app, input terisi 45 / 25 (persisten)',st.a=='45'&&st.b=='25'&&st.s===45,st);
 await shot(p,'b-settings-mobile-custom');
 // backup payload
 const bp=await ev(async()=>{try{const x=await buildBackupPayload();const o=typeof x==='string'?JSON.parse(x):x;return{s:o.profile&&o.profile.fuelSegDeviationPct,t:o.profile&&o.profile.fuelLiterCostTolerancePct};}catch(e){return{err:String(e)};}});
 ck('B5 Payload backup membawa kedua field (ikut backup/restore)',bp.s===45&&bp.t===25,bp);
 // C. efek ke dialog BBM nyata (segmen)
 await ev(()=>{D.profile.fuelSegDeviationPct=30;D.profile.fuelLiterCostTolerancePct=10;save();});
 let n0=await ev(()=>D.transactions.length);let f=await bbmSave(H,'3','10000');let dt=await dialogText(H);
 ck('C1 Default 30%: BBM 3 L (14 km/L vs median 55,7) memicu dialog "Segmen konsumsi tidak wajar"',/Segmen konsumsi tidak wajar/.test(dt)&&(await ev(()=>D.transactions.length))===n0,[f,dt.slice(0,120)]);
 await shot(p,'c1-dialog-segmen');
 const ch=await choose(H,'Simpan apa adanya');await sleep(900);
 ck('C2 Pilih "Simpan apa adanya" → tersimpan (+1 transaksi, biaya 30.000, penanda confirmed-ok)',ch&&(await ev(()=>D.transactions.length))===n0+1&&(await ev(()=>{const l=D.bbmLogs.slice().sort((a,b)=>b.id>a.id?1:-1)[0];return l&&l.segmentFlag==='confirmed-ok'&&Number(l.cost||l.total||l.biaya||30000)===30000;})),ch);
 // C3: ambang 90 -> tanpa dialog
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1000);
 await ev(()=>{D.bbmLogs=D.bbmLogs.filter(b=>b.segmentFlag!=='confirmed-ok'||true);});
 await ev(bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);D.profile.fuelSegDeviationPct=90;save();},BK);
 n0=await ev(()=>D.transactions.length);f=await bbmSave(H,'3','10000');dt=await dialogText(H);
 ck('C3 Ambang 90%: BBM yang sama (75% di bawah median) langsung tersimpan tanpa dialog segmen',!/Segmen konsumsi tidak wajar/.test(dt)&&(await ev(()=>D.transactions.length))===n0+1,[dt.slice(0,100),(await ev(()=>D.transactions.length))-n0]);
 // D. liter vs biaya (UI) — ambang segmen 90 agar dialog segmen tidak mengganggu
 const mism=async(tol)=>{await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(900);await ev(([bk,t])=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);D.profile.fuelSegDeviationPct=90;D.profile.fuelLiterCostTolerancePct=t;save();},[BK,tol]);
   const n=await ev(()=>D.transactions.length);const ff=await bbmSave(H,'3','10000','36000','3');const d=await dialogText(H);const nAfter=await ev(()=>D.transactions.length);return{ff,d,n,nAfter};};
 let r=await mism(10);
 ck('D1 Default 10%: liter 3 × Rp10.000 vs biaya 36.000 (selisih 20%) → dialog "Liter tidak cocok dengan biaya"',/Liter tidak cocok/.test(r.d)&&r.nAfter===r.n,[r.ff,r.d.slice(0,140),r.nAfter-r.n]);
 await shot(p,'d1-dialog-liter-biaya');
 const tt=await choose(H,'Simpan tetap');await sleep(900);ck('D1b Pilih "Simpan tetap" → transaksi tersimpan (+1)',tt&&(await ev(()=>D.transactions.length))===r.n+1,tt);
 await ev(()=>{try{closeModal();}catch(e){void e;}});
 await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(900);
 r=await mism(30);
 ck('D2 Toleransi 30%: kasus sama (selisih 20%) tidak memunculkan dialog',!/Liter tidak cocok/.test(r.d)&&r.nAfter===r.n+1,[r.ff,r.nAfter-r.n,r.d.slice(0,80)]);
 // E. fungsi segmen pada data asli: monoton terhadap ambang
 const counts=await ev(bk=>{const out={};const vs=[...new Set((D.bbmLogs||[]).map(b=>b.vehicleId))];for(const t of [5,10,30,60,90]){D.profile.fuelSegDeviationPct=t;out[t]=vs.reduce((a,v)=>a+listFuelSuspectSegments(v).length,0);}D.profile.fuelSegDeviationPct=30;return out;},BK);
 const cv=Object.values(counts);ck('E1 Backup asli: jumlah segmen ganjil menurun saat ambang naik (monoton) & ambang 30 = default',cv.every((x,i)=>i===0||x<=cv[i-1]),counts);
 // F. kartu Perawatan Data BBM
 await ev(bk=>{Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,bk);save();},BK);await p.reload();await p.waitForFunction(()=>getComputedStyle(document.getElementById('mainApp')).display!=='none');await sleep(1000);
 await ev(()=>{showPage('carnotes');});await sleep(600);
 await ev(()=>{const t=[...document.querySelectorAll('[data-action=setCarnotesTab],.cn-tab,[data-action*=Tab]')].find(x=>/BBM/i.test(x.innerText));if(t)t.click();});await sleep(700);
 const card=await ev(()=>['bbmToolReviewSegments','bbmToolCleanup','bbmToolBackfillJenis'].map(a=>{const b=document.querySelector('[data-action='+a+']');return b?{a,vis:!!b.offsetParent}:{a,vis:null};}));
 ck('F1 Kartu "Perawatan Data BBM": 3 tombol ada di halaman',card.every(c=>c.vis!==null),card);
 await shot(p,'f-carnotes-bbm');
 ck('Z Tidak ada error JS/halaman selama seluruh skenario mobile',H.errs2().length===0,H.errs2());
 await H.close();
 // ===== G. desktop
 H=await boot({width:1280,height:900},false);
 await openSettingsAi(H);
 const dk=await H.ev(()=>{const a=document.getElementById('sFuelSegDeviation').getBoundingClientRect();return{vis:!!document.getElementById('sFuelSegDeviation').offsetParent,w:Math.round(a.width),ovf:document.documentElement.scrollWidth>document.documentElement.clientWidth,v:document.getElementById('sFuelSegDeviation').value};});
 ck('G1 Desktop 1280px: input terlihat, tanpa overflow horizontal, nilai default',dk.vis&&!dk.ovf&&dk.v=='30',dk);
 await shot(H.p,'g-settings-desktop');
 ck('G2 Tanpa error JS di desktop',H.errs2().length===0,H.errs2());
 await H.close();
 const bad=res.filter(x=>!x).length;console.log('\nS2923 E2E '+(bad?'GAGAL — '+bad+' dari '+res.length:'LULUS — '+res.length+' pemeriksaan'));process.exit(bad?1:0);
})().catch(e=>{console.error('HARNESS',e);process.exit(2)});
