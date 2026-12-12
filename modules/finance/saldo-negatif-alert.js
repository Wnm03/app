// S3210 — Peringatan akun kas bersaldo MINUS (Dashboard "Saldo Akun" + Pengaturan > Akun).
// Saldo minus pada akun kas = hampir selalu pemasukan belum dicatat atau pengeluaran salah akun; angka "sisa uang" ikut meleset.
// Murni tampilan (0 mutasi D): memakai recalcAccBalance() yg sama dgn daftar akun. Tombol "Sesuaikan" membuka modal edit akun
// yang sudah ada (mengubah saldo awal = penyesuaian). Akun non-kas (investasi/tertaut aset/tidak dihitung) tidak diperingatkan.
(function(){
'use strict';
var AMBANG=1000;// abaikan selisih pembulatan kecil
function saldoNegatifAkun(){
if(typeof D==='undefined'||!Array.isArray(D.accounts)||typeof recalcAccBalance!=='function')return[];
var linked=(typeof linkedAssetAccountIds==='function')?linkedAssetAccountIds():new Set();
var out=[];
D.accounts.forEach(function(a,i){
if(!a||a.includeInBalance===false||linked.has(String(a.id)))return;
if(a.jenis&&a.jenis!=='kas_bebas')return;
var bal=Number(recalcAccBalance(a.id))||0;
if(bal<-AMBANG)out.push({id:a.id,idx:i,name:a.name||'Akun',emoji:a.emoji||'',bal:bal});
});
return out;
}
function _rupiah(n){return (typeof fmt==='function')?fmt(Math.abs(n)):String(Math.abs(Math.round(n)));}
function saldoNegatifHtml(list){
if(!list||!list.length)return'';
var esc=(typeof escapeHtml==='function')?escapeHtml:function(s){return String(s);};
var rows=list.map(function(x){
return '<div class="u-flex u-jcb u-fs12 u-mb4"><span>'+esc(x.emoji)+' '+esc(x.name)+' <b class="red">-'+_rupiah(x.bal)+'</b></span>'+
'<button class="btn-sm" data-action="openAccModal" data-args="'+esc(JSON.stringify([x.idx]))+'">Sesuaikan</button></div>';
}).join('');
return '<div class="u-fs12 u-fw600 u-mb4">⚠️ '+list.length+' akun kas bersaldo minus</div>'+rows+
'<div class="u-fs11 u-t2">Biasanya ada pemasukan yang belum dicatat atau pengeluaran yang tercatat di akun yang salah. Cek riwayat akun, lalu sesuaikan saldo awal bila perlu.</div>';
}
function renderSaldoNegatifAlert(){
if(typeof document==='undefined')return;
var anchors=['dashAccList','accGrid'];
anchors.forEach(function(aid){
var host=document.getElementById(aid);if(!host||!host.parentNode)return;
var id='saldoNegatifAlert_'+aid;var el=document.getElementById(id);
var html=saldoNegatifHtml(saldoNegatifAkun());
if(!html){if(el)el.style.display='none';return;}
if(!el){el=document.createElement('div');el.id=id;el.className='card u-mb8';el.style.cssText='border-left:3px solid var(--danger)';host.parentNode.insertBefore(el,host);}
el.innerHTML=html;el.style.display='block';
});
}
function renderSaldoNegatifAlertSafe(){try{renderSaldoNegatifAlert();}catch(e){if(typeof console!=='undefined'&&console.warn)console.warn('saldo-negatif-alert',e&&e.message);}}
if(typeof window!=='undefined'){window.saldoNegatifAkun=saldoNegatifAkun;window.saldoNegatifHtml=saldoNegatifHtml;window.renderSaldoNegatifAlert=renderSaldoNegatifAlert;window.renderSaldoNegatifAlertSafe=renderSaldoNegatifAlertSafe;}
})();
