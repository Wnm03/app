// S3224 — Salinan Lokal Otomatis: 3 salinan bergulir (backup lengkap bersegel, format sama dengan file backup)
// disimpan di IndexedDB perangkat. Melindungi dari salah hapus/salah restore tanpa perlu ingat backup manual.
// Pemulihan memakai applyRestoredData() yang sudah ada (validasi checksum/bentuk tetap berlaku).
const LocalSnapshots=(function(){
const KEYS=['kw_v4_autosnap_0','kw_v4_autosnap_1','kw_v4_autosnap_2'];
const META_KEY='kw_v4_autosnap_meta';
const MIN_GAP_MS=20*60*60*1000;
let _busy=false;
function _store(){return(typeof IDBStore!=='undefined'&&IDBStore&&typeof IDBStore.get==='function'&&typeof IDBStore.set==='function')?IDBStore:null;}
async function _meta(){
const st=_store();if(!st)return[];
try{const raw=await st.get(META_KEY);const a=typeof raw==='string'?JSON.parse(raw):raw;return Array.isArray(a)?a.filter(m=>m&&Number.isInteger(m.slot)&&m.slot>=0&&m.slot<KEYS.length&&Number.isFinite(m.t)):[];}
catch(_e){void _e;return[];}
}
function _txCount(){try{return(D&&Array.isArray(D.transactions))?D.transactions.length:0;}catch(_e){void _e;return 0;}}
function _hasData(){try{return _txCount()>0||(D&&Array.isArray(D.accounts)&&D.accounts.length>0);}catch(_e){void _e;return false;}}
async function list(){return(await _meta()).sort((a,b)=>b.t-a.t);}
async function take(reason,force){
const st=_store();
if(!st)return{ok:false,skipped:'no-idb'};
if(_busy)return{ok:false,skipped:'busy'};
if(typeof window!=='undefined'&&window.__kwRestoreActive===true)return{ok:false,skipped:'restore-active'};
if(typeof buildBackupPayload!=='function')return{ok:false,skipped:'no-builder'};
if(!_hasData())return{ok:false,skipped:'empty'};
_busy=true;
try{
const meta=await _meta();
const newest=meta.slice().sort((a,b)=>b.t-a.t)[0];
if(!force&&newest&&Date.now()-newest.t<MIN_GAP_MS)return{ok:false,skipped:'recent'};
const tx=_txCount();
const maxTx=meta.reduce((m,x)=>Math.max(m,Number(x.tx)||0),0);
// Pengaman: data tiba-tiba jauh lebih sedikit (mis. terhapus/ter-reset) tidak boleh menggulirkan salinan yang masih baik.
if(!force&&maxTx>=20&&tx<maxTx*0.5)return{ok:false,skipped:'shrunk'};
const payload=await buildBackupPayload();
const json=JSON.stringify(payload);
const used=new Set(meta.map(m=>m.slot));
let slot=KEYS.findIndex((_k,i)=>!used.has(i));
if(slot<0)slot=meta.slice().sort((a,b)=>a.t-b.t)[0].slot;
await st.set(KEYS[slot],json);
const next=meta.filter(m=>m.slot!==slot);
next.push({slot,t:Date.now(),reason:String(reason||'otomatis').slice(0,24),tx,bytes:json.length});
await st.set(META_KEY,JSON.stringify(next));
return{ok:true,slot,tx,bytes:json.length};
}catch(e){console.error('Salinan lokal gagal:',e);return{ok:false,error:String(e&&e.message||e).slice(0,120)};}
finally{_busy=false;}
}
async function _read(slot){
const st=_store();if(!st||!Number.isInteger(slot)||slot<0||slot>=KEYS.length)return null;
try{const raw=await st.get(KEYS[slot]);return typeof raw==='string'&&raw?raw:null;}catch(_e){void _e;return null;}
}
function _fmtDate(t){try{return new Date(t).toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(_e){void _e;return String(t);}}
function _fmtSize(b){return b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';}
async function download(slot){
const json=await _read(Number(slot));
if(!json){if(typeof toast==='function')toast('⚠️ Salinan tidak ditemukan');return false;}
const m=(await _meta()).find(x=>x.slot===Number(slot));
const d=new Date(m?m.t:Date.now());const p=n=>String(n).padStart(2,'0');
const name='backup-keluarga-W-salinan-lokal-'+d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'.json';
const ok=typeof _downloadBackupBlob==='function'&&_downloadBackupBlob(new Blob([json],{type:'application/json'}),name);
if(typeof toast==='function')toast(ok?'✅ Salinan diunduh':'❌ Browser tidak dapat memulai unduhan');
return !!ok;
}
async function restore(slot){
slot=Number(slot);
const m=(await _meta()).find(x=>x.slot===slot);
const json=await _read(slot);
if(!m||!json){if(typeof toast==='function')toast('⚠️ Salinan tidak ditemukan');return false;}
const yes=typeof askConfirm==='function'?await askConfirm('Pulihkan salinan lokal tanggal '+_fmtDate(m.t)+' ('+m.tx+' transaksi)?\n\nData saat ini akan diganti (app menyimpan salinan pengaman sebelum memulihkan).'):false;
if(!yes)return false;
let imp;
try{imp=JSON.parse(json);}catch(_e){void _e;if(typeof toast==='function')toast('❌ Salinan rusak, tidak bisa dipulihkan');return false;}
try{
// Pengaman data saat ini sudah dibuat applyRestoredData() (kw_v4_prerestore); tidak menggulirkan salinan baik di sini.
const ok=await applyRestoredData(imp);
if(ok&&typeof toast==='function')toast('✅ Salinan lokal dipulihkan');
return !!ok;
}catch(e){console.error('Pulihkan salinan gagal:',e);if(typeof toast==='function')toast('❌ Pemulihan gagal: '+String(e&&e.message||e).slice(0,100));return false;}
}
async function makeNow(){
const r=await take('manual',true);
if(typeof toast==='function')toast(r.ok?'✅ Salinan lokal dibuat ('+r.tx+' transaksi, '+_fmtSize(r.bytes)+')':'⚠️ Salinan tidak dibuat'+(r.skipped?' ('+r.skipped+')':''));
await render();
return r;
}
async function render(){
const box=typeof document!=='undefined'?document.getElementById('localSnapList'):null;
if(!box)return;
const items=await list();
if(!items.length){box.innerHTML='<div class="u-fs12 u-ctext3">Belum ada salinan. Dibuat otomatis sekitar sehari sekali saat app dibuka.</div>';return;}
const esc=typeof escapeHtml==='function'?escapeHtml:(s=>String(s));
box.innerHTML=items.map(m=>'<div class="local-snap-row"><div class="local-snap-info"><div class="u-fw700 u-fs12">'+esc(_fmtDate(m.t))+'</div><div class="u-fs11 u-ctext3">'+esc(String(m.tx))+' transaksi · '+esc(_fmtSize(m.bytes||0))+' · '+esc(m.reason||'')+'</div></div><button class="btn btn-ghost btn-sm" data-action="LocalSnapshots.download" data-args=\''+JSON.stringify([m.slot])+'\'>Unduh</button><button class="btn btn-ghost btn-sm" data-action="LocalSnapshots.restore" data-args=\''+JSON.stringify([m.slot])+'\'>Pulihkan</button></div>').join('');
}
function schedule(){
if(typeof window==='undefined'||window.__kwLocalSnapScheduled)return;
window.__kwLocalSnapScheduled=true;
setTimeout(function(){
const run=function(){take('harian',false).catch(function(e){console.error(e);});};
if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:20000});else run();
},12000);
}
if(typeof window!=='undefined'){window.LocalSnapshots={take,list,download,restore,makeNow,render,schedule,KEYS,MIN_GAP_MS};schedule();}
return{take,list,download,restore,makeNow,render,schedule};
})();
