// pajak-aset-ui-wrappers.js — Wrapper UI tipis: parser angka (parsePzNum/parseDecStr/
// normalizeOcrNumber), ganti tab pajak/zakat (setPajakTab/setPjkTab/savePajakSettings), dan
// delegasi tipis ke modul Zakat/PPh21/Aset/Piutang/Debt/DebtStrategy/Kekayaan/PBB (dipanggil
// langsung dari data-action di HTML). Dipisah dari features-sheets-pwa-selftest.js (Sesi 3
// restrukturisasi folder, blok 4 — lihat docs/AUDIT-SESI-1-features-sheets-pwa-selftest.js) murni
// pengelompokan ulang file, BUKAN perubahan perilaku. Isinya lintas domain (finance+asset) tapi
// tipis, sengaja TIDAK dipecah lagi per-domain (lihat AUDIT-STRUKTUR-FOLDER.md).

function parsePzNum(v){
if(v===null||v===undefined||String(v).trim()==='')return 0;
const n=typeof parseIdNumber==='function'?parseIdNumber(v):parseMoneyID(v);
return Number.isFinite(n)?Math.round(n):0;
}
// Wrapper kompatibilitas untuk pemanggil lama: nominal rupiah memakai parser
// kanonis (koma = desimal; titik kelompok-3 = ribuan). Gagal -> null.
function parseMoneyID(v){
if(v===null||v===undefined||String(v).trim()==='')return null;
if(typeof parseIdNumber==='function'){const n=parseIdNumber(v);return Number.isFinite(n)?n:null;}
// Fallback mandiri untuk harness yang mengekstrak fungsi ini tanpa parser bersama.
let s=String(v).trim().replace(/^(?:rp|idr)\.?\s*/i,'');let neg=false,m;
if((m=s.match(/^\(\s*([^()]*?)\s*\)$/))){neg=true;s=m[1];}
if(s[0]==='-'||s[0]==='+'){neg=s[0]==='-'?!neg:neg;s=s.slice(1);}
let mult=1;if((m=s.match(/\s*(rb|ribu|k|jt|juta)\.?$/i))){mult=/^(?:jt|juta)$/i.test(m[1])?1e6:1e3;s=s.slice(0,m.index);}
if(!/^\d[\d.,]*$/.test(s))return null;
const comma=s.lastIndexOf(','),dot=s.lastIndexOf('.');
if(comma>=0&&dot>=0){if(comma>dot)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');}
else if(comma>=0){if(/^(?:0|[1-9]\d{0,2})(?:,\d{3}){2,}$/.test(s))s=s.replace(/,/g,'');else s=s.replace(',','.');}
else if(dot>=0){if(/^(?:0|[1-9]\d{0,2})(?:\.\d{3}){2,}$/.test(s)||/^[1-9]\d{0,2}(?:\.\d{3})+$/.test(s))s=s.replace(/\./g,'');else if(s.split('.').length!==2)return null;}
const n=Number(s)*mult;return Number.isFinite(n)?(neg?-n:n):null;
}
// Wrapper kuantitas/tarif: separator tunggal adalah desimal, bukan ribuan.
function parseDecimalID(v){
if(v===null||v===undefined||String(v).trim()==='')return 0;
if(typeof parseQuantityID==='function'){const n=parseQuantityID(v);return Number.isFinite(n)?n:0;}
// Self-contained fallback: this wrapper is also extracted by legacy calc harnesses.
let s=String(v).trim().replace(/\s*(?:kg|gram|gr|g|m²|m2|cm|mm|tahun|th|unit|pcs|lembar|%)\s*$/i,'');
if(!/^\s*[+-]?\s*\d[\d.,]*\s*$/.test(s))return 0;
const comma=s.lastIndexOf(','),dot=s.lastIndexOf('.');
if(comma>=0&&dot>=0){const i=Math.max(comma,dot);s=s.slice(0,i).replace(/[.,]/g,'')+'.'+s.slice(i+1).replace(/[.,]/g,'');}
else if(comma>=0){if(s.split(',').length!==2)s=s.replace(/,/g,'');else s=s.replace(',','.');}
else if(dot>=0&&s.split('.').length>2)s=s.replace(/\./g,'');
const n=Number(s);return Number.isFinite(n)?n:0;
}
function parseDecStr(v){
if(v===null||v===undefined||String(v).trim()==='')return null;
const n=typeof parseQuantityID==='function'?parseQuantityID(v):_parseQuantityFallback(v);
return Number.isFinite(n)?n:null;
}
function normalizeOcrNumber(raw){
if(raw===null||raw===undefined||String(raw).trim()==='')return NaN;
return typeof parseIdNumber==='function'?parseIdNumber(String(raw).trim()):_parseMoneyFallback(String(raw).trim());
}
// Fallback kompatibilitas untuk harness/halaman lama yang memuat wrapper tanpa
// kalkulator-input.js. Bundle produksi selalu memakai parseIdNumber/parseQuantityID.
function _parseMoneyFallback(v){
if(v===null||v===undefined||String(v).trim()==='')return NaN;
let s=String(v).trim().replace(/^(?:rp|idr)\.?\s*/i,'');let neg=false,m;
if((m=s.match(/^\(\s*([^()]*?)\s*\)$/))){neg=true;s=m[1];}
if(s[0]==='-'||s[0]==='+'){neg=s[0]==='-'?!neg:neg;s=s.slice(1);}
let mult=1;if((m=s.match(/\s*(rb|ribu|k|jt|juta)\.?$/i))){mult=/^(?:jt|juta)$/i.test(m[1])?1e6:1e3;s=s.slice(0,m.index);}
if(!/^\d[\d.,]*$/.test(s))return NaN;
const comma=s.lastIndexOf(','),dot=s.lastIndexOf('.');
if(comma>=0&&dot>=0){if(comma>dot)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');}
else if(comma>=0){const tail=s.length-comma-1;s=tail>0&&tail<=2?s.replace(',','.'):s.replace(/,/g,'');}
else if(dot>=0){const tail=s.length-dot-1;if(s.split('.').length>2||(/^[1-9]\d{0,2}\.\d{3}$/.test(s)))s=s.replace(/\./g,'');else if(tail>2&&s[0]!=='0')s=s.replace(/\./g,'');}
const n=Number(s)*mult;return Number.isFinite(n)?(neg?-n:n):NaN;
}
function _parseQuantityFallback(v){
if(v===null||v===undefined||String(v).trim()==='')return NaN;
let s=String(v).trim().replace(/\s*(?:kg|gram|gr|g|m²|m2|cm|mm|tahun|th|unit|pcs|lembar|%)\s*$/i,'');
if(!/^\s*[+-]?\s*\d[\d.,]*\s*$/.test(s))return NaN;
const comma=s.lastIndexOf(','),dot=s.lastIndexOf('.');
if(comma>=0&&dot>=0){const i=Math.max(comma,dot);s=s.slice(0,i).replace(/[.,]/g,'')+'.'+s.slice(i+1).replace(/[.,]/g,'');}
else if(comma>=0){if(s.split(',').length!==2)s=s.replace(/,/g,'');else s=s.replace(',','.');}
else if(dot>=0){if(s.split('.').length>2)s=s.replace(/\./g,'');}
const n=Number(s);return Number.isFinite(n)?n:NaN;
}
// S679: label breadcrumb tab utama, dipakai setPajakTab().
const PAJAK_TAB_LABEL={zakat:'Zakat',pajak:'Pajak (PPh 21)'};
function setPajakTab(tab,el){
if(!Object.prototype.hasOwnProperty.call(PAJAK_TAB_LABEL,tab))tab='zakat';
// BUGFIX (audit bug serupa S619 -- lihat dismissAllToasts() di
// modules/shared/format-tema.js): toast basi bisa nyangkut menutupi tombol
// di tab Pajak/Zakat lain begitu user ganti tab. Pola sama persis dgn
// setAsetTab(), lihat CHANGELOG-S620.md.
if(typeof dismissAllToasts==='function')dismissAllToasts();
document.querySelectorAll('#page-pajak .cn-tab').forEach(b=>b.classList.remove('active'));
if(el)el.classList.add('active');
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(el);
const pajakBc=document.getElementById('pajakBreadcrumbSub');
if(pajakBc)pajakBc.textContent=PAJAK_TAB_LABEL[tab]||tab;
document.getElementById('pajakTab-zakat').classList.toggle('u-dnone', tab!=='zakat');
document.getElementById('pajakTab-zakat').style.display='';
document.getElementById('pajakTab-pajak').classList.toggle('u-dnone', tab!=='pajak');
document.getElementById('pajakTab-pajak').style.display='';
if(typeof PWAUX!=='undefined'&&PWAUX.markRendered)PWAUX.markRendered(document.getElementById('pajakTab-'+tab));
}
// 2026-07-17 (bagian ke-4): split tab 🧾 Pajak (PPh 21) (dalam page-pajak)
// jadi 2 sub-tab (PPh 21 / PBB & UMKM) — pola SAMA PERSIS dgn
// setLaporanTab/setKelolaTab (tx-list-cashflow.js) & setAsetTab (aset.js),
// murni toggle DOM, tidak ada logic baru. renderPajakZakat()/
// renderPajakRekomendasi() (modules-render.js) tetap mengisi kartu di kedua
// sub-tab sekaligus saat masuk tab Pajak, terlepas dari sub-tab mana yang
// aktif.
const PJK_SUBTAB_ORDER=['pph21','pbb'];
const PJK_SUBTAB_LABEL={pph21:'PPh 21',pbb:'PBB & UMKM'};
function setPjkTab(t,el){
if(!PJK_SUBTAB_ORDER.includes(t))t='pph21';
// BUGFIX (audit bug serupa S619): lihat komentar dismissAllToasts() di
// setPajakTab() di atas / modules/shared/format-tema.js.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const pjkSubtabBtns=document.querySelectorAll('#pajakTab-pajak .pjk-subtab');
pjkSubtabBtns.forEach(b=>b.classList.remove('active'));
let _activeBtn=el;
if(el) el.classList.add('active');
else { const idx=PJK_SUBTAB_ORDER.indexOf(t); const btn=pjkSubtabBtns[idx>=0?idx:0]; if(btn){btn.classList.add('active');_activeBtn=btn;} }
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
document.getElementById('pjkTab-pph21').classList.toggle('u-dnone', t!=='pph21');
document.getElementById('pjkTab-pph21').style.display='';
document.getElementById('pjkTab-pbb').classList.toggle('u-dnone', t!=='pbb');
document.getElementById('pjkTab-pbb').style.display='';
const pjkBc=document.getElementById('pjkBreadcrumbSub');
if(pjkBc)pjkBc.textContent=PJK_SUBTAB_LABEL[t]||t;
}
let _pajakZakatRenderedOnce=false;
/* moved to modules-render.js: renderPajakZakat */
function savePajakSettings(){
const pz=D.pajakZakat;
pz.hargaEmasPerGram=parsePzNum(document.getElementById('pzHargaEmas').value)||pz.hargaEmasPerGram;
pz.nisabPenghasilanBulan=parsePzNum(document.getElementById('pzNisabBulan').value)||pz.nisabPenghasilanBulan;
pz.nisabPenghasilanTahun=pz.nisabPenghasilanBulan*12;
pz.zakatFitrahPerJiwa=parsePzNum(document.getElementById('pzFitrahJiwa').value)||pz.zakatFitrahPerJiwa;
save();
hitungZakatPenghasilan();hitungZakatMaal();hitungZakatFitrah();
}
/* moved to modules-render.js: renderRefCheckReminder */
function hitungZakatPenghasilan(){return Zakat.hitungPenghasilan();}
function hitungZakatMaal(){return Zakat.hitungMaal();}
function hitungZakatFitrah(){return Zakat.hitungFitrah();}
function catatZakatDibayar(jenis){return Zakat.catatDibayar(jenis);}
/* moved to modules-render.js: renderZakatLog */
function delZakatLog(id){return Zakat.delLog(id);}
function getPTKP(status){return PPh21.getPTKP(status);}
function hitungPPh21Progresif(pkp){return PPh21.hitungProgresif(pkp);}
function isiPPhDariTransaksi(){return PPh21.isiDariTransaksi();}
function hitungPPh21(){return PPh21.hitung();}
/* moved to modules-render.js: renderUMKMPajak */
function openAssetModal(id){return Aset.openModal(id);}
function toggleAssetZakatable(){return Aset.toggleZakatable();}
// saveAsset() -- §H/§I AUDIT-UNIFIED-ASSET-INVESTMENT-FORM.md: dialihkan dari Aset.save()
// ke Aset.saveUnified() (aset.js) supaya tombol "Simpan Aset" di assetModal ikut orkestrasi
// tipis toggle "📈 Buat Holding Investasi Otomatis" -- untuk aset non-tradable/section
// tersembunyi, saveUnified() SUDAH delegasi balik 100% ke Aset.save() lama (0 regresi).
function saveAsset(){return Aset.saveUnified();}
async function delAsset(id){return Aset.delete(id);}
/* moved to modules-render.js: renderAssetList */
function totalAssetValue(){return Aset.totalValue();}
// totalInventoriBisnisValue — modal (HPP) yg tertanam di stok produk Shop/Etalase (D.products),
// ikut dihitung sbg bagian Kekayaan Bersih (lihat Kekayaan.currentNetWorth/renderBersih di
// modules-calc.js) krn ini uang riil milik user yg lagi berbentuk barang, bukan tunai. Selalu
// live dari Etalase.totalModalStok() (bukan salinan/snapshot terpisah) supaya otomatis ikut
// ter-update tiap kali produk ditambah/diedit/dihapus di Etalase — tidak perlu CRUD terpisah.
function totalInventoriBisnisValue(){return Etalase.totalModalStok();}
function isNoSpendDay(dateStr){
return !(D.transactions||[]).some(t=>t&&t.type==='expense'&&t.hitungKas!==false&&!(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))&&String(t.date||'').slice(0,10)===dateStr);
}
function computeNoSpendLast30(){
let count=0;
const now=new Date();
let earliest=null;
(D.transactions||[]).forEach(t=>{const d=new Date(t.date);if(!earliest||d<earliest)earliest=d;});
const daysSinceEarliest=earliest?Math.floor((now-earliest)/86400000)+1:0;
const daysWithData=Math.max(0,Math.min(30,daysSinceEarliest));
for(let i=0;i<30;i++){
const d=new Date(now); d.setDate(d.getDate()-i);
if(isNoSpendDay(dateToISO(d)))count++;
}
return {count,total:30,daysWithData};
}
function autoSnapshotLifeBalanceIfNeeded(){return LifeBalance.autoSnapshotIfNeeded();}
function openPiutangModal(id){return Piutang.openModal(id);}
function togglePiutangLunas(){return Piutang.toggleLunas();}
function savePiutang(){return Piutang.save();}
async function delPiutang(id){return Piutang.delete(id);}
function totalPiutangValue(){return Piutang.totalValue();}
/* moved to modules-render.js: renderPiutangList */
function openDebtModal(id){return Debt.openModal(id);}
function toggleDebtLunas(){return Debt.toggleLunas();}
function saveDebt(){return Debt.save();}
async function delDebt(id){return Debt.delete(id);}
function totalDebtValue(){return Debt.totalValue();}
function totalDebtCicilanBulanan(){return Debt.totalCicilanBulanan();}
// Sisa kewajiban cicilan/paylater (kind:'cicilan' di D.bills) yg belum lunas — TERPISAH dari Buku Utang (D.debts).
// Dipakai bareng totalDebtValue() di semua tempat yg hitung "total utang" (Kekayaan Bersih, Zakat Maal, AI widget,
// FI.totalDebt()) supaya konsisten, krn cicilan/paylater juga kewajiban riil yg harus ikut dikurangi dari kekayaan.
function totalCicilanOutstanding(){return(typeof getBillStats==='function'?getBillStats().outstanding:0)||0;}
/* moved to modules-render.js: renderDebtList */
function setDebtStrategyMethod(m){return DebtStrategy.setMethod(m);}
function onDsExtraInput(){return DebtStrategy.onExtraInput();}
function currentNetWorthValue(){return Kekayaan.currentNetWorth();}
function saveWealthSnapshot(manual){return Kekayaan.saveSnapshot(manual);}
function autoSnapshotWealthIfNeeded(){return Kekayaan.autoSnapshotIfNeeded();}
async function delWealthSnapshot(id){return Kekayaan.deleteSnapshot(id);}
function actualWealthCAGR(){return Kekayaan.actualCAGR();}
/* moved to modules-render.js: renderWealthSnapshots */
/* moved to modules-render.js: renderKekayaanBersih */
/* moved to modules-render.js: renderPBB */
/* moved to modules-render.js: renderPBBBillStatus */
function pilihAsetPBB(){return PBB.pilihAset();}
function hitungPBB(){return PBB.hitung();}
function ikatPBBTagihan(){return PBB.ikatTagihan();}
