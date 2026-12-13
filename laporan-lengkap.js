// laporan-lengkap.js — S3286: satu tombol -> satu file HTML laporan lengkap bergrafik.
// Lazy (ensureLaporanLengkapScripts). Hasilnya mandiri: CSS + SVG inline, tanpa skrip & tanpa jaringan.
// Tiga lapis: kumpulkanLaporanLengkap() (baca D, angka dari rumus aplikasi) -> buildLaporanLengkapHTML() (murni) -> unduhLaporanLengkap().
// Hanya BACA: tidak pernah mengubah D.

const _LL_BULAN=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
function _llNum(v){const n=Number(v);return Number.isFinite(n)?n:0;}
function _llEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function _llRp(v){const n=Math.round(_llNum(v));return(n<0?'−':'')+'Rp '+Math.abs(n).toLocaleString('id-ID');}
function _llSingkat(v){const a=Math.abs(v),s=v<0?'−':'';if(a>=1e9)return s+(a/1e9).toLocaleString('id-ID',{maximumFractionDigits:1})+' M';if(a>=1e6)return s+(a/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt';if(a>=1e3)return s+Math.round(a/1e3)+' rb';return s+Math.round(a);}
function _llBulanLbl(ym){const m=Number(ym.slice(5,7));return(_LL_BULAN[m-1]||'?')+' '+ym.slice(2,4);}
function _llTgl(d){const s=String(d||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?Number(s.slice(8,10))+' '+_LL_BULAN[Number(s.slice(5,7))-1]+' '+s.slice(0,4):(s||'-');}
// Deret bulan berurutan (bulan kosong tetap ada).
function _llDeretBulan(keys){
if(!keys.length)return[];
const s=[...keys].sort();let y=Number(s[0].slice(0,4)),m=Number(s[0].slice(5,7));const out=[];
for(let i=0;i<600;i++){const k=y+'-'+String(m).padStart(2,'0');out.push(k);if(k>=s[s.length-1])break;m++;if(m>12){m=1;y++;}}
return out;
}
// Panggil fungsi aplikasi; bila tidak ada/gagal -> fallback, dan namanya dicatat agar laporan jujur.
function _llAman(gagal,nama,fn,fallback){try{const v=fn();if(v===undefined)throw new Error('kosong');return v;}catch(_e){gagal.push(nama);return fallback;}}

function kumpulkanLaporanLengkap(hariIni){
const gagal=[];
const today=hariIni||(typeof todayStr==='function'?todayStr():new Date().toISOString().slice(0,10));
const arr=k=>Array.isArray(D[k])?D[k]:[];
const klien=t=>typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t);
// --- arus kas (basis "pribadi", sama dengan dashboard: tanpa transfer, tanpa 'catatan saja', tanpa aliran klien/titipan/pinjaman)
const txs=arr('transactions').filter(t=>t&&(t.type==='income'||t.type==='expense')&&t.hitungKas!==false&&/^\d{4}-\d{2}/.test(String(t.date||''))&&String(t.date).slice(0,10)<=today&&!klien(t));
const perBulan={};
txs.forEach(t=>{const k=String(t.date).slice(0,7);const b=perBulan[k]||(perBulan[k]={masuk:0,keluar:0});if(t.type==='income')b.masuk+=_llNum(t.amount);else b.keluar+=_llNum(t.amount);});
const arusKas=_llDeretBulan(Object.keys(perBulan)).map(k=>({ym:k,masuk:(perBulan[k]||{}).masuk||0,keluar:(perBulan[k]||{}).keluar||0}));
const batas12=(()=>{let y=Number(today.slice(0,4)),m=Number(today.slice(5,7))-11;if(m<1){m+=12;y--;}return y+'-'+String(m).padStart(2,'0')+'-01';})();
const kategori=jenis=>{const o={};txs.filter(t=>t.type===jenis&&String(t.date)>=batas12).forEach(t=>{const k=t.category||'Tanpa kategori';o[k]=(o[k]||0)+_llNum(t.amount);});return Object.entries(o).map(([nama,nilai])=>({nama,nilai})).sort((a,b)=>b.nilai-a.nilai);};
// --- akun
const akun=arr('accounts').map(a=>{
const saldo=_llAman(gagal,'saldo akun',()=>recalcAccBalance(a.id),_llNum(a.balance));
const self=typeof isAccOwnershipSelf==='function'?isAccOwnershipSelf(a):true;
const tertaut=typeof isAccLinkedToAsset==='function'?!!isAccLinkedToAsset(a.id):false;
return{nama:a.name,saldo,dihitung:self&&!tertaut&&a.includeInBalance!==false,ket:!self?'milik pihak lain':tertaut?'tertaut aset':a.includeInBalance===false?'tidak dihitung':''};
}).sort((a,b)=>b.saldo-a.saldo);
// --- utang / piutang / tagihan
const debtDihitung=d=>{try{return isDebtOwnershipSelf(d)&&!d.linkedAssetId&&!d.linkedInvestmentId&&d.renovBagiProjectId==null&&!isDebtAkunLuarSaldo(d);}catch(_e){return true;}};
const utang=arr('debts').filter(d=>d&&!d.lunas).map(d=>({nama:d.name,nilai:_llNum(d.nilai),tanggal:d.tanggal,jatuhTempo:d.jatuhTempo,dihitung:debtDihitung(d)})).sort((a,b)=>b.nilai-a.nilai);
const piutangDihitung=p=>{try{return isPiutangOwnershipSelf(p);}catch(_e){return true;}};
const piutang=arr('piutang').filter(p=>p&&!p.lunas).map(p=>({nama:p.name,nilai:_llNum(p.nilai),tanggal:p.tanggal,jatuhTempo:p.jatuhTempo,dihitung:piutangDihitung(p)})).sort((a,b)=>b.nilai-a.nilai);
const tagihan=arr('bills').map(b=>({nama:b.name,nilai:_llNum(b.amount),jatuhTempo:b.nextDue,sisaTenor:b.kind==='cicilan'?b.sisaTenor:null})).sort((a,b)=>String(a.jatuhTempo).localeCompare(String(b.jatuhTempo)));
// --- aset & investasi
// Kolom "porsi sendiri" memakai saringan yang sama dengan total di aplikasi (Aset.totalValue / Investment.selfOwnedTotalValue).
const asetSendiri=_llAman(gagal,'porsi aset',()=>new Map(Aset.ownAssets().map(a=>[a,Aset.selfOwnedNilai(a,a.nilai||0)])),null);
const aset=arr('assets').map(a=>({nama:a.name,jenis:a.jenis||'-',nilai:_llNum(a.nilai),sendiri:asetSendiri?_llNum(asetSendiri.get(a)):_llNum(a.nilai)})).sort((a,b)=>b.nilai-a.nilai);
const investasi=arr('investments').map(h=>{
const nilai=_llAman(gagal,'nilai investasi',()=>Investment.holdingValue(h),_llNum(h.unit)*_llNum(h.currentPrice));
const sendiri=_llAman(gagal,'porsi investasi',()=>!isHoldingOwnershipSelf(h)?0:typeof MultiOwnerEngine!=='undefined'?MultiOwnerEngine.selfOwnedValue(h,nilai):nilai,nilai);
return{nama:h.name,jenis:h.type||'-',nilai,sendiri};
}).sort((a,b)=>b.nilai-a.nilai);
// --- kekayaan bersih: komponen yang sama dengan Kekayaan.currentNetWorth()
const komponen=[
{nama:'Saldo akun (pribadi)',nilai:_llAman(gagal,'saldo pribadi',()=>typeof saldoPribadiSafe==='function'?saldoPribadiSafe():totalSaldoAkun(),akun.filter(a=>a.dihitung).reduce((s,a)=>s+a.saldo,0))},
{nama:'Aset',nilai:_llAman(gagal,'total aset',()=>totalAssetValue(),aset.reduce((s,a)=>s+a.nilai,0))},
{nama:'Investasi (porsi sendiri)',nilai:_llAman(gagal,'total investasi',()=>Investment.selfOwnedTotalValue(),0)},
{nama:'Stok usaha (modal)',nilai:_llAman(gagal,'stok usaha',()=>totalInventoriBisnisValue(),0)},
{nama:'Piutang',nilai:_llAman(gagal,'total piutang',()=>totalPiutangValue(),piutang.reduce((s,p)=>s+p.nilai,0))},
{nama:'Utang & sisa cicilan',nilai:-_llAman(gagal,'total utang',()=>FI.totalDebt(),utang.reduce((s,p)=>s+p.nilai,0))}
];
const kekayaan=arr('wealthSnapshots').filter(s=>s&&Number.isFinite(Number(s.netWorth))).map(s=>({tanggal:s.date,nilai:Number(s.netWorth)})).sort((a,b)=>String(a.tanggal).localeCompare(String(b.tanggal)));
// --- kendaraan (dari log BBM & servis)
const bbm=arr('bbmLogs'),servis=arr('servisLogs'),km=arr('kmLogs');
const kendaraan=arr('vehicles').map(v=>{
const punya=l=>l.filter(x=>x&&String(x.vehicleId)===String(v.id));
const b=punya(bbm),s=punya(servis);
const kms=[...b,...s,...punya(km)].map(x=>_llNum(x.km)).filter(x=>x>0);
return{nama:v.name,isiBbm:b.length,liter:b.reduce((t,x)=>t+_llNum(x.liter),0),biayaBbm:b.reduce((t,x)=>t+_llNum(x.cost),0),jumlahServis:s.length,biayaServis:s.reduce((t,x)=>t+_llNum(x.cost),0),km:kms.length?kms.reduce((a,c)=>Math.max(a,c),0):0};
});
const bln={};
bbm.forEach(x=>{const k=String(x&&x.date||'').slice(0,7);if(k.length===7)(bln[k]||(bln[k]={bbm:0,servis:0})).bbm+=_llNum(x.cost);});
servis.forEach(x=>{const k=String(x&&x.date||'').slice(0,7);if(k.length===7)(bln[k]||(bln[k]={bbm:0,servis:0})).servis+=_llNum(x.cost);});
const kendaraanBulanan=_llDeretBulan(Object.keys(bln)).map(k=>({ym:k,bbm:(bln[k]||{}).bbm||0,servis:(bln[k]||{}).servis||0}));
// --- usaha (penjualan)
const jual={};
arr('cobek').forEach(o=>{const k=String(o&&o.date||'').slice(0,7);if(k.length!==7)return;const items=Array.isArray(o.items)?o.items:[];const omzet=o.subtotal!=null?_llNum(o.subtotal)-_llNum(o.diskon):items.reduce((s,i)=>s+_llNum(i.lineTotal),0);const laba=o.profit!=null?_llNum(o.profit):omzet-items.reduce((s,i)=>s+_llNum(i.cogs),0);const r=jual[k]||(jual[k]={omzet:0,laba:0,order:0});r.omzet+=omzet;r.laba+=laba;r.order++;});
const usaha=_llDeretBulan(Object.keys(jual)).map(k=>({ym:k,omzet:(jual[k]||{}).omzet||0,laba:(jual[k]||{}).laba||0,order:(jual[k]||{}).order||0}));
// --- renovasi
const renovasi=arr('renovProjects').map(p=>({nama:p.name,rab:_llNum(p.rab),item:(p.items||[]).length,terbayar:(p.items||[]).reduce((s,i)=>s+(Array.isArray(i.payments)&&i.payments.length?i.payments.reduce((t,x)=>t+_llNum(x.amount),0):(i.paid?_llNum(i.harga):0)),0)}));
return{
nama:(D.profile&&D.profile.nama)||'W',tanggal:today,
rentang:txs.length?[txs.reduce((a,t)=>String(t.date)<a?String(t.date):a,'9999'),txs.reduce((a,t)=>String(t.date)>a?String(t.date):a,'')]:null,
jumlahTx:txs.length,arusKas,batas12,katKeluar:kategori('expense'),katMasuk:kategori('income'),
akun,totalSaldo:komponen[0].nilai,utang,piutang,tagihan,aset,investasi,komponen,
kekayaanBersih:komponen.reduce((s,k)=>s+k.nilai,0),kekayaan,kendaraan,kendaraanBulanan,usaha,renovasi,
catatan:[...new Set(gagal)]
};
}

// ---------- grafik (SVG/HTML statis) ----------
// Skala "bulat" agar garis bantu terbaca.
function _llSkala(maks){if(!(maks>0))return 1;const p=Math.pow(10,Math.floor(Math.log10(maks)));const f=maks/p;return(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;}
// Kolom berkelompok. rows:[{label,v:[..]}], seri:[{nama,kelas}]. Nilai negatif digambar ke bawah.
function _llKolom(rows,seri,judul){
if(!rows.length)return'<p class="kosong">Belum ada data.</p>';
const W=720,H=240,L=8,R=54,T=10,B=26;
const semua=rows.reduce((a,r)=>a.concat(r.v),[]);
const atas=_llSkala(semua.reduce((a,v)=>Math.max(a,v),0));
const min=semua.reduce((a,v)=>Math.min(a,v),0),bawah=min<0?-_llSkala(-min):0;
const y=v=>T+(atas-v)/(atas-bawah)*(H-T-B),y0=y(0);
const slot=(W-L-R)/rows.length,bw=Math.max(2,Math.min(18,(slot-6)/seri.length-2));
const tiap=Math.max(1,Math.ceil(rows.length/12));
let s='';
[atas,atas/2,0].concat(bawah<0?[bawah]:[]).forEach(v=>{s+=`<line class="${v===0?'nol':'grid'}" x1="${L}" x2="${W-R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="sb" x="${W-R+6}" y="${(y(v)+3.5).toFixed(1)}">${_llSingkat(v)}</text>`;});
rows.forEach((r,i)=>{
const x0=L+slot*i+(slot-(bw+2)*seri.length+2)/2;
seri.forEach((se,j)=>{
const v=r.v[j];if(!v)return;
const x=x0+j*(bw+2),h=Math.max(1,Math.abs(y(v)-y0)),q=Math.min(4,h,bw/2);
const d=v>0?`M${x.toFixed(1)} ${y0.toFixed(1)}v${-(h-q).toFixed(1)}q0 ${-q} ${q} ${-q}h${(bw-2*q).toFixed(1)}q${q} 0 ${q} ${q}v${(h-q).toFixed(1)}z`:`M${x.toFixed(1)} ${y0.toFixed(1)}v${(h-q).toFixed(1)}q0 ${q} ${q} ${q}h${(bw-2*q).toFixed(1)}q${q} 0 ${q} ${-q}v${-(h-q).toFixed(1)}z`;
s+=`<path class="${se.kelas}" d="${d}"><title>${_llEsc(r.label)} · ${_llEsc(se.nama)}: ${_llRp(v)}</title></path>`;
});
if(i%tiap===0)s+=`<text class="sb" x="${(L+slot*i+slot/2).toFixed(1)}" y="${H-8}" text-anchor="middle">${_llEsc(r.label)}</text>`;
});
const legenda=seri.length>1?'<div class="legenda">'+seri.map(se=>`<span><i class="${se.kelas}"></i>${_llEsc(se.nama)}</span>`).join('')+'</div>':'';
return legenda+`<div class="geser grafik"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${_llEsc(judul)}">${s}</svg></div>`;
}
// Batang mendatar berlabel (HTML, mengikuti lebar layar).
function _llBatang(items,maksBaris){
if(!items.length)return'<p class="kosong">Belum ada data.</p>';
let list=items;
if(maksBaris&&items.length>maksBaris){const sisa=items.slice(maksBaris);list=items.slice(0,maksBaris).concat([{nama:'Lainnya ('+sisa.length+')',nilai:sisa.reduce((s,x)=>s+x.nilai,0)}]);}
const maks=list.reduce((a,x)=>Math.max(a,Math.abs(x.nilai)),0)||1;
return'<div class="batang">'+list.map(x=>`<div class="b"><div class="bk"><span>${_llEsc(x.nama)}</span><b>${_llRp(x.nilai)}</b></div><div class="bt"><i class="${x.nilai<0?'neg':''}" style="width:${(Math.abs(x.nilai)/maks*100).toFixed(1)}%"></i></div></div>`).join('')+'</div>';
}
function _llTabel(kepala,baris,angka){
if(!baris.length)return'<p class="kosong">Belum ada data.</p>';
const k=i=>angka.includes(i)?' class="n"':'';
return`<div class="geser"><table><thead><tr>${kepala.map((h,i)=>`<th${k(i)}>${_llEsc(h)}</th>`).join('')}</tr></thead><tbody>${baris.map(r=>`<tr>${r.map((c,i)=>`<td${k(i)}>${_llEsc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const _LL_CSS=`:root{color-scheme:light;--bg:#f6f6f4;--card:#fff;--ink:#1b1b1a;--ink2:#61605b;--line:#e4e3de;--s1:#257de0;--s2:#f47230;--neg:#c9302c}
@media screen and (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#101010;--card:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#2e2e2c;--s1:#338ced;--s2:#e76624;--neg:#eb6263}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:860px;margin:0 auto;padding:16px}h1{font-size:22px;margin:8px 0 2px}h2{font-size:16px;margin:0 0 10px}h3{font-size:13px;margin:16px 0 6px;color:var(--ink2)}
.sub,.ket,.kosong{color:var(--ink2);font-size:12px}section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-top:14px}
.kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:14px}.kpi div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px}.kpi span{display:block;font-size:12px;color:var(--ink2)}.kpi b{font-size:18px}
.geser{overflow-x:auto}.grafik{direction:rtl}.grafik svg{direction:ltr}svg{width:100%;min-width:540px;height:auto;display:block}.grid{stroke:var(--line)}.nol{stroke:var(--ink2)}.sb{font-size:11px;fill:var(--ink2)}
.s1{fill:var(--s1);background:var(--s1)}.s2{fill:var(--s2);background:var(--s2)}.legenda{display:flex;gap:16px;font-size:12px;margin-bottom:6px}.legenda i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.b{margin-bottom:8px}.bk{display:flex;justify-content:space-between;gap:12px;font-size:13px}.bk b{white-space:nowrap}.bt{height:8px}.bt i{display:block;height:8px;background:var(--s1);border-radius:0 4px 4px 0;min-width:2px}.bt i.neg{background:var(--neg)}
table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{padding:5px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--ink2);font-weight:600}td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
summary{cursor:pointer;font-size:12px;color:var(--ink2);margin-top:8px}
@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{background:#fff}main{max-width:none;padding:0}section,.kpi div{break-inside:avoid-page}tr{break-inside:avoid}svg{min-width:0}.geser{overflow:visible}summary{display:none}}
@page{margin:12mm}`;

function buildLaporanLengkapHTML(m){
const akhir=n=>n.slice(-24);
const masuk12=m.katMasuk.reduce((s,x)=>s+x.nilai,0),keluar12=m.katKeluar.reduce((s,x)=>s+x.nilai,0);
const nilaiKomp=n=>(m.komponen.find(k=>k.nama===n)||{}).nilai||0;
const kpi=[['Kekayaan bersih',m.kekayaanBersih],['Saldo akun (pribadi)',m.totalSaldo],['Pemasukan 12 bulan',masuk12],['Pengeluaran 12 bulan',keluar12],['Surplus / defisit 12 bulan',masuk12-keluar12],['Utang & sisa cicilan',-nilaiKomp('Utang & sisa cicilan')]];
const sec=(j,isi)=>`<section><h2>${_llEsc(j)}</h2>${isi}</section>`;
const lipat=(j,isi)=>`<details><summary>${_llEsc(j)}</summary>${isi}</details>`;
const dua=[{nama:'Pemasukan',kelas:'s1'},{nama:'Pengeluaran',kelas:'s2'}];
let h='';
h+=sec('Arus kas bulanan',`<p class="ket">24 bulan terakhir. Tidak termasuk transfer, "catatan saja", dana klien/titipan, dan pinjam-meminjam.</p>`+
_llKolom(akhir(m.arusKas).map(b=>({label:_llBulanLbl(b.ym),v:[b.masuk,b.keluar]})),dua,'Pemasukan dan pengeluaran per bulan')+
'<h3>Surplus / defisit</h3>'+_llKolom(akhir(m.arusKas).map(b=>({label:_llBulanLbl(b.ym),v:[b.masuk-b.keluar]})),[{nama:'Selisih',kelas:'s1'}],'Selisih per bulan')+
lipat('Tabel semua bulan',_llTabel(['Bulan','Pemasukan','Pengeluaran','Selisih'],[...m.arusKas].reverse().map(b=>[_llBulanLbl(b.ym),_llRp(b.masuk),_llRp(b.keluar),_llRp(b.masuk-b.keluar)]),[1,2,3])));
h+=sec('Kategori, 12 bulan terakhir','<h3>Pengeluaran</h3>'+_llBatang(m.katKeluar,12)+'<h3>Pemasukan</h3>'+_llBatang(m.katMasuk,8));
h+=sec('Saldo akun',_llBatang(m.akun.map(a=>({nama:a.nama+(a.ket?' ('+a.ket+')':''),nilai:a.saldo}))));
h+=sec('Kekayaan bersih',_llTabel(['Komponen','Nilai'],m.komponen.map(k=>[k.nama,_llRp(k.nilai)]).concat([['Total',_llRp(m.kekayaanBersih)]]),[1])+
'<h3>Riwayat (snapshot tersimpan)</h3>'+_llKolom(akhir(m.kekayaan).map(s=>({label:_llTgl(s.tanggal).replace(/ \d{4}$/,''),v:[s.nilai]})),[{nama:'Kekayaan bersih',kelas:'s1'}],'Riwayat kekayaan bersih')+
lipat('Tabel riwayat',_llTabel(['Tanggal','Kekayaan bersih'],m.kekayaan.map(s=>[_llTgl(s.tanggal),_llRp(s.nilai)]),[1])));
const hutangBaris=l=>l.map(x=>[x.nama,_llTgl(x.tanggal),x.jatuhTempo?_llTgl(x.jatuhTempo):'-',x.dihitung?'ya':'tidak',_llRp(x.nilai)]);
h+=sec('Utang, piutang, tagihan','<h3>Utang belum lunas</h3>'+_llTabel(['Nama','Tanggal','Jatuh tempo','Dihitung','Nilai'],hutangBaris(m.utang),[4])+
'<h3>Piutang belum lunas</h3>'+_llTabel(['Nama','Tanggal','Jatuh tempo','Dihitung','Nilai'],hutangBaris(m.piutang),[4])+
'<h3>Tagihan &amp; cicilan</h3>'+_llTabel(['Nama','Jatuh tempo','Sisa tenor','Per bayar'],m.tagihan.map(b=>[b.nama,_llTgl(b.jatuhTempo),b.sisaTenor==null?'-':b.sisaTenor,_llRp(b.nilai)]),[2,3])+
'<p class="ket">"Dihitung: tidak" = milik pihak lain atau tertaut aset/investasi, jadi tidak mengurangi kekayaan bersih.</p>');
h+=sec('Aset dan investasi','<h3>Aset</h3>'+_llBatang(m.aset.filter(a=>a.sendiri>0).map(a=>({nama:a.nama+' · '+a.jenis,nilai:a.sendiri})))+_llTabel(['Nama','Jenis','Nilai','Porsi sendiri'],m.aset.map(a=>[a.nama,a.jenis,_llRp(a.nilai),_llRp(a.sendiri)]),[2,3])+
'<h3>Investasi</h3>'+_llTabel(['Nama','Jenis','Nilai','Porsi sendiri'],m.investasi.map(i=>[i.nama,i.jenis,_llRp(i.nilai),_llRp(i.sendiri)]),[2,3])+
'<p class="ket">Kekayaan bersih hanya menghitung porsi sendiri.</p>');
h+=sec('Kendaraan','<h3>Biaya BBM dan servis per bulan (24 bulan terakhir)</h3>'+_llKolom(akhir(m.kendaraanBulanan).map(b=>({label:_llBulanLbl(b.ym),v:[b.bbm,b.servis]})),[{nama:'BBM',kelas:'s1'},{nama:'Servis',kelas:'s2'}],'Biaya kendaraan per bulan')+
_llTabel(['Kendaraan','KM','Isi BBM','Liter','Biaya BBM','Servis','Biaya servis'],m.kendaraan.map(v=>[v.nama,v.km?v.km.toLocaleString('id-ID'):'-',v.isiBbm,v.liter.toLocaleString('id-ID',{maximumFractionDigits:1}),_llRp(v.biayaBbm),v.jumlahServis,_llRp(v.biayaServis)]),[1,2,3,4,5,6])+
'<p class="ket">Dari log BBM dan servis. Servis tanpa biaya tercatat dihitung Rp 0.</p>');
if(m.usaha.length)h+=sec('Penjualan usaha',_llKolom(akhir(m.usaha).map(b=>({label:_llBulanLbl(b.ym),v:[b.omzet,b.laba]})),[{nama:'Omzet barang',kelas:'s1'},{nama:'Laba kotor',kelas:'s2'}],'Omzet dan laba per bulan')+
_llTabel(['Bulan','Order','Omzet','Laba kotor'],[...m.usaha].reverse().map(b=>[_llBulanLbl(b.ym),b.order,_llRp(b.omzet),_llRp(b.laba)]),[1,2,3]));
if(m.renovasi.length)h+=sec('Proyek renovasi',_llTabel(['Proyek','Item','RAB','Terbayar','Sisa RAB'],m.renovasi.map(r=>[r.nama,r.item,r.rab?_llRp(r.rab):'-',_llRp(r.terbayar),r.rab?_llRp(r.rab-r.terbayar):'-']),[1,2,3,4]));
const peringatan=m.catatan.length?`<section><b>Perhatian:</b> ${_llEsc(m.catatan.join(', '))} dihitung dengan cara cadangan karena rumus aplikasi tidak tersedia.</section>`:'';
return`<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Laporan Keluarga ${_llEsc(m.nama)} ${_llEsc(m.tanggal)}</title><style>${_LL_CSS}</style></head>
<body><main><h1>Laporan Keuangan &amp; Kendaraan — Keluarga ${_llEsc(m.nama)}</h1>
<div class="sub">Per ${_llTgl(m.tanggal)}${m.rentang?` · transaksi ${_llTgl(m.rentang[0])} s.d. ${_llTgl(m.rentang[1])} (${m.jumlahTx})`:''}</div>
<div class="kpi">${kpi.map(([j,v])=>`<div><span>${_llEsc(j)}</span><b>${_llRp(v)}</b></div>`).join('')}</div>
${peringatan}${h}
<p class="ket">Berisi data keuangan pribadi. Simpan ke PDF lewat menu Cetak di browser.</p></main></body></html>`;
}

let _llSibuk=false;
async function unduhLaporanLengkap(){
if(_llSibuk)return false;
_llSibuk=true;
try{
// Aturan dana klien ada di modul lazy; tunggu dulu supaya arus kas sama dengan layar.
if(typeof siapkanMesinKlienSafe==='function')await siapkanMesinKlienSafe(4000);
const model=kumpulkanLaporanLengkap();
const blob=new Blob([buildLaporanLengkapHTML(model)],{type:'text/html;charset=utf-8'});
if(!_downloadBackupBlob(blob,'laporan-keluarga-W-'+model.tanggal+'.html')){toast('❌ Browser tidak dapat memulai unduhan laporan.');return false;}
toast('✅ Laporan lengkap diunduh.');
return true;
}catch(e){
console.error('Laporan lengkap gagal:',e);
toast('❌ Laporan gagal dibuat.');
return false;
}finally{_llSibuk=false;}
}
if(typeof window!=='undefined'){window.kumpulkanLaporanLengkap=kumpulkanLaporanLengkap;window.buildLaporanLengkapHTML=buildLaporanLengkapHTML;window.unduhLaporanLengkap=unduhLaporanLengkap;}
