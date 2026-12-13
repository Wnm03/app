// sheets-schema.js — Skema kolom Google Sheets per modul (SHEETS_SCHEMAS/SHEETS_MODULES) &
// helper konversi item<->baris (sheetsHeaderFor/sheetsItemToCells/sheetsCellsToItem dst),
// dipakai oleh sheets-sync.js. Dipisah dari features-aiwidget-reminder-gdrive-search.js
// (Sesi 5 restrukturisasi folder, blok 4 — lihat AUDIT-STRUKTUR-FOLDER.md) murni pengelompokan
// ulang file, BUKAN perubahan perilaku.

const SHEETS_SCHEMAS={
bbmLogs:[
{key:'vehicleId',type:'string'},
{key:'date',type:'string'},
{key:'km',type:'number'},
{key:'liter',type:'number'},
{key:'harga',type:'number'},
{key:'cost',type:'number'},
{key:'spbu',type:'string'},
{key:'fullTank',type:'boolean'},
{key:'note',type:'string'},
{key:'accountId',type:'string'},
{key:'txLinkId',type:'string'},
],
servisLogs:[
{key:'vehicleId',type:'string'},
{key:'date',type:'string'},
{key:'item',type:'string'},
{key:'categoryId',type:'string'},
{key:'km',type:'number'},
{key:'cost',type:'number'},
{key:'note',type:'string'},
{key:'accountId',type:'string'},
{key:'txLinkId',type:'string'},
{key:'usedPartId',type:'string'},
{key:'usedPartQty',type:'number'},
],
kmLogs:[
{key:'vehicleId',type:'string'},
{key:'date',type:'string'},
{key:'km',type:'number'},
{key:'note',type:'string'},
],
partsStock:[
{key:'name',type:'string'},
{key:'catId',type:'string'},
{key:'code',type:'string'},
{key:'qty',type:'number'},
{key:'unit',type:'string'},
{key:'minStock',type:'number'},
{key:'price',type:'number'},
{key:'note',type:'string'},
],
products:[
{key:'name',type:'string'},
{key:'stock',type:'number'},
{key:'kategoriId',type:'string'},
{key:'produsenId',type:'string'},
{key:'hargaBeli',type:'number'},
{key:'hargaJual',type:'number'},
{key:'hargaReseller',type:'number'},
{key:'diskonPersen',type:'number'},
{key:'hargaByProdusen',type:'json'},
],
cobek:[
{key:'date',type:'string'},
{key:'items',type:'json'},
{key:'priceType',type:'string'},
{key:'customer',type:'json'},
{key:'subtotal',type:'number'},
{key:'diskon',type:'number'},
{key:'ongkir',type:'number'},
{key:'total',type:'number'},
{key:'profit',type:'number'},
{key:'accountId',type:'string'},
{key:'txLinkId',type:'string'},
{key:'delivered',type:'boolean'},
{key:'note',type:'string'},
],
transactions:[
{key:'type',type:'string'},
{key:'amount',type:'number'},
{key:'category',type:'string'},
{key:'subcategory',type:'string'},
{key:'accountId',type:'string'},
{key:'payMethod',type:'string'},
{key:'note',type:'string'},
{key:'date',type:'string'},
{key:'billLinkId',type:'string'},
{key:'stockProductId',type:'string'},
{key:'stockQty',type:'number'},
{key:'stockItems',type:'json'},
{key:'produsenId',type:'string'},
{key:'kategoriId',type:'string'},
{key:'cobekLinkId',type:'string'},
{key:'bbmLinkId',type:'string'},
{key:'servisLinkId',type:'string'},
],
bills:[
{key:'name',type:'string'},
{key:'amount',type:'number'},
{key:'nextDue',type:'string'},
{key:'freq',type:'string'},
{key:'sisaTenor',type:'number'},
{key:'category',type:'string'},
{key:'subcategory',type:'string'},
{key:'accountId',type:'string'},
{key:'note',type:'string'},
{key:'kind',type:'string'},
{key:'totalHarga',type:'number'},
{key:'tenor',type:'number'},
{key:'bunga',type:'number'},
{key:'shared',type:'boolean'},
{key:'sharedPct',type:'number'},
{key:'totalAmount',type:'number'},
{key:'taxLink',type:'json'},
],
targets:[
{key:'name',type:'string'},
{key:'amount',type:'number'},
{key:'saved',type:'number'},
{key:'accountId',type:'string'},
{key:'emoji',type:'string'},
{key:'isDanaDarurat',type:'boolean'},
],
eduFunds:[
{key:'name',type:'string'},
{key:'biayaHariIni',type:'number'},
{key:'tahunTarget',type:'number'},
{key:'inflasi',type:'number'},
{key:'returnAsumsi',type:'number'},
{key:'accountId',type:'string'},
{key:'terkumpul',type:'number'},
],
workDays:[
{key:'date',type:'string'},
{key:'masuk',type:'string'},
{key:'pulang',type:'string'},
{key:'istMulai',type:'string'},
{key:'istSelesai',type:'string'},
{key:'istirahatMin',type:'number'},
{key:'totalJam',type:'number'},
{key:'jamLembur',type:'number'},
{key:'jenis',type:'string'},
{key:'pokok',type:'number'},
{key:'lembur',type:'number'},
{key:'total',type:'number'},
{key:'gajiHariInput',type:'number'},
],
simList:[
{key:'nama',type:'string'},
{key:'jenis',type:'string'},
{key:'tglAkhir',type:'string'},
],
tukangWorkers:[
{key:'name',type:'string'},
{key:'upahJam',type:'number'},
{key:'jamKerjaNormal',type:'number'},
{key:'upahLemburJam',type:'number'},
],
gajiMingguanHistory:[
{key:'weekStart',type:'string'},
{key:'weekEnd',type:'string'},
{key:'total',type:'number'},
{key:'count',type:'number'},
{key:'resetDate',type:'string'},
{key:'incomeSaved',type:'boolean'},
],
};
const SHEETS_MODULES=['transactions','cobek','bbmLogs','servisLogs','kmLogs','partsStock','products','bills','targets','eduFunds','workDays','simList','tukangWorkers','tukangAbsensi','gajiMingguanHistory'];
// FIX (lihat CHANGELOG): dulu tertulis 'shop' di sini, padahal D TIDAK PUNYA field
// bernama 'shop' (data asli ada di D.cobek) dan SHEETS_SCHEMAS juga tidak punya
// entry 'shop' -- akibatnya tab "shop" di Spreadsheet SELALU KOSONG (0 baris)
// walau kelihatan terdaftar sbg modul yg disync. 'tukangAbsensi' sengaja TIDAK
// didaftarkan di SHEETS_SCHEMAS di atas (bentuk datanya variatif tergantung mode
// 'jam'/'borongan') -- otomatis fallback ke 1 kolom JSON (lihat sheetsItemToCells),
// itu perilaku yang sudah didukung & aman, bukan bug.
function sheetsColLetter(n){
let s='';
while(n>0){ const m=(n-1)%26; s=String.fromCharCode(65+m)+s; n=Math.floor((n-1)/26); }
return s;
}
function sheetsHeaderFor(modKey){
const schema=SHEETS_SCHEMAS[modKey];
return schema? ['id','updatedAt',...schema.map(f=>f.key),SHEETS_EXTRA_KEY] : ['id','updatedAt','data'];
}
function sheetsLastColFor(modKey){
const schema=SHEETS_SCHEMAS[modKey];
return sheetsColLetter(2+(schema?schema.length+1:1));
}
// S3285: field di luar skema (categoryId, link renov/titipan, checklist servis, dst) dulu HILANG di Sheets & saat "Tarik".
// Kini dikemas ke satu kolom JSON 'extra' di ujung baris (kolom lama tidak bergeser => Sheets lama tetap terbaca).
const SHEETS_EXTRA_KEY='extra';
const SHEETS_CELL_MAX_CHARS=49000; // batas sel Google Sheets 50.000 karakter
function sheetsPackExtra(schema,rest){
const known=new Set(schema.map(f=>f.key));
const extra={};
Object.keys(rest).forEach(k=>{ if(!known.has(k)&&rest[k]!==undefined) extra[k]=rest[k]; });
if(!Object.keys(extra).length) return '';
const js=JSON.stringify(extra);
if(js.length>SHEETS_CELL_MAX_CHARS){
console.warn('sheets: field tambahan terlalu besar utk satu sel ('+js.length+' karakter); ditandai agar tidak dianggap lengkap');
return JSON.stringify({__tooBig:js.length});
}
return js;
}
function sheetsUnpackExtra(raw){
if(raw===undefined||raw===null||raw==='') return {};
let o;
try{ o=JSON.parse(raw); }catch(e){ throw new Error('kolom extra rusak'); }
if(!o||typeof o!=='object'||Array.isArray(o)) return {};
if(o.__tooBig!==undefined) throw new Error('field tambahan terlalu besar utk Sheets; pakai backup JSON');
return o;
}
function sheetsItemToCells(modKey,item){
const schema=SHEETS_SCHEMAS[modKey];
const {id,...rest}=item;
if(!schema) return [JSON.stringify(rest)];
const cells=schema.map(f=>{
const v=rest[f.key];
if(v===undefined||v===null||v==='') return '';
if(f.type==='number') return (typeof v==='number')?v:(Number(v)||'');
if(f.type==='boolean') return !!v;
if(f.type==='json') return JSON.stringify(v);
return String(v);
});
cells.push(sheetsPackExtra(schema,rest));
return cells;
}
// S3285: id tautan (txLinkId, billLinkId, accountId, ...) di aplikasi berupa ANGKA (Date.now), tapi kolom skema bertipe string
// sehingga kembali sbg teks dari Sheets (===/Map jadi gagal cocok). Kembalikan ke angka hanya utk kolom berakhiran Id/LinkId
// yang isinya angka bulat murni tanpa nol di depan (aman: id bertipe teks seperti 'acc_cash' tidak terpengaruh).
function sheetsRestoreIdType(key,str){
if(/Id$/.test(key)&&/^[1-9]\d{0,14}$/.test(str)) return Number(str);
return str;
}
function sheetsCellsToItem(modKey,id,cells){
const schema=SHEETS_SCHEMAS[modKey];
if(!schema){
const rest=cells[0]?JSON.parse(cells[0]):{};
return {id,...rest};
}
const item={id};
const extra=sheetsUnpackExtra(cells[schema.length]);
Object.keys(extra).forEach(k=>{ item[k]=extra[k]; });
schema.forEach((f,i)=>{
const raw=cells[i];
if(raw===undefined||raw===''||raw===null){ item[f.key]=(f.type==='number')?null:(f.type==='boolean'?false:(f.type==='json'?null:'')); return; }
if(f.type==='number') item[f.key]=(typeof raw==='number')?raw:parseFloat(raw);
else if(f.type==='boolean') item[f.key]=(raw===true||raw==='TRUE'||raw==='true');
else if(f.type==='json'){ try{ item[f.key]=JSON.parse(raw); }catch(e){ item[f.key]=null; } }
else item[f.key]=sheetsRestoreIdType(f.key,String(raw));
});
return item;
}
// ===== S3284: tampilan Spreadsheet rapi & profesional (murni; tanpa jaringan, diuji s3284) =====
// Hanya MEMFORMAT tampilan (header, lebar kolom, format angka, filter, warna tab, tab Ringkasan).
// Isi sel & urutan kolom TIDAK berubah, jadi sync/tarik data tetap kompatibel dgn Sheets lama.
const SHEETS_FMT_VERSION=2;
const SHEETS_SUMMARY_TAB='Ringkasan';
const SHEETS_TAB_GROUPS={
transactions:'keuangan',bills:'keuangan',targets:'keuangan',eduFunds:'keuangan',gajiMingguanHistory:'keuangan',workDays:'keuangan',
bbmLogs:'kendaraan',servisLogs:'kendaraan',kmLogs:'kendaraan',partsStock:'kendaraan',simList:'kendaraan',
cobek:'bisnis',products:'bisnis',tukangWorkers:'bisnis',tukangAbsensi:'bisnis'
};
const SHEETS_GROUP_COLORS={keuangan:'#1F3A5F',kendaraan:'#1B5E4B',bisnis:'#8A5A00',ringkasan:'#263238'};
const SHEETS_MODULE_INFO={
transactions:'Transaksi pemasukan, pengeluaran, dan transfer',cobek:'Penjualan bisnis (nota)',bbmLogs:'Catatan isi BBM kendaraan',
servisLogs:'Riwayat servis kendaraan',kmLogs:'Catatan odometer (km)',partsStock:'Stok sparepart',products:'Etalase produk & stok',
bills:'Tagihan & cicilan berulang',targets:'Target tabungan',eduFunds:'Dana pendidikan',workDays:'Absensi & upah harian',
simList:'Masa berlaku SIM',tukangWorkers:'Data tukang',tukangAbsensi:'Absensi tukang',gajiMingguanHistory:'Riwayat gaji mingguan'
};
const SHEETS_LABELS={
id:'ID unik (dibuat aplikasi, jangan diubah)',updatedAt:'Waktu terakhir ditulis aplikasi',vehicleId:'ID kendaraan',date:'Tanggal (YYYY-MM-DD)',km:'Odometer (km)',liter:'Liter',
harga:'Harga per liter',cost:'Biaya (Rp)',spbu:'SPBU',fullTank:'Tangki penuh?',note:'Catatan',accountId:'ID akun/dompet',txLinkId:'ID transaksi terkait',
item:'Item servis',categoryId:'ID kategori',usedPartId:'ID sparepart terpakai',usedPartQty:'Jumlah sparepart terpakai',name:'Nama',catId:'ID kategori',code:'Kode',
qty:'Jumlah',unit:'Satuan',minStock:'Stok minimum',price:'Harga (Rp)',stock:'Stok',kategoriId:'ID kategori',produsenId:'ID produsen',hargaBeli:'Harga beli (Rp)',
hargaJual:'Harga jual (Rp)',hargaReseller:'Harga reseller (Rp)',diskonPersen:'Diskon (%)',hargaByProdusen:'Harga per produsen (JSON)',items:'Item nota (JSON)',
priceType:'Tipe harga',customer:'Pelanggan (JSON)',subtotal:'Subtotal (Rp)',diskon:'Diskon (Rp)',ongkir:'Ongkos kirim (Rp)',total:'Total (Rp)',profit:'Laba (Rp)',
delivered:'Sudah dikirim?',type:'Jenis (income/expense/transfer)',amount:'Nominal (Rp)',category:'Kategori',subcategory:'Subkategori',payMethod:'Metode bayar',
billLinkId:'ID tagihan terkait',stockProductId:'ID produk stok',stockQty:'Jumlah stok',stockItems:'Item stok (JSON)',cobekLinkId:'ID nota terkait',
bbmLinkId:'ID BBM terkait',servisLinkId:'ID servis terkait',nextDue:'Jatuh tempo berikutnya',freq:'Frekuensi',sisaTenor:'Sisa tenor',kind:'Jenis tagihan',
totalHarga:'Total harga (Rp)',tenor:'Tenor (bulan)',bunga:'Bunga (%)',shared:'Dibagi?',sharedPct:'Porsi dibagi (%)',totalAmount:'Total tagihan (Rp)',
taxLink:'Tautan pajak (JSON)',saved:'Terkumpul (Rp)',emoji:'Ikon',isDanaDarurat:'Dana darurat?',biayaHariIni:'Biaya hari ini (Rp)',tahunTarget:'Tahun target',
inflasi:'Inflasi (%)',returnAsumsi:'Asumsi return (%)',terkumpul:'Terkumpul (Rp)',masuk:'Jam masuk',pulang:'Jam pulang',istMulai:'Mulai istirahat',
istSelesai:'Selesai istirahat',istirahatMin:'Istirahat (menit)',totalJam:'Total jam',jamLembur:'Jam lembur',jenis:'Jenis hari',pokok:'Upah pokok (Rp)',
lembur:'Upah lembur (Rp)',gajiHariInput:'Gaji harian input (Rp)',nama:'Nama',tglAkhir:'Berlaku sampai',upahJam:'Upah per jam (Rp)',jamKerjaNormal:'Jam kerja normal',
upahLemburJam:'Upah lembur per jam (Rp)',weekStart:'Awal minggu',weekEnd:'Akhir minggu',count:'Jumlah hari',resetDate:'Tanggal reset',incomeSaved:'Sudah dicatat sbg pemasukan?',
data:'Data lengkap (JSON)',extra:'Field tambahan di luar kolom lain (JSON) — jangan dihapus, dipakai agar data tidak hilang saat tarik/pulihkan'
};
const SHEETS_MONEY_KEYS=new Set(['amount','cost','harga','price','hargaBeli','hargaJual','hargaReseller','subtotal','diskon','ongkir','total','profit','saved','biayaHariIni','pokok','lembur','gajiHariInput','upahJam','upahLemburJam','totalHarga','totalAmount','terkumpul']);
const SHEETS_PCT_KEYS=new Set(['bunga','sharedPct','diskonPersen','inflasi','returnAsumsi']);
const SHEETS_DECIMAL_KEYS=new Set(['liter','totalJam','jamLembur']);
const SHEETS_LONG_TEXT_KEYS=new Set(['note','item','spbu','customer','name']);
function sheetsHexToRgb(hex){
const h=String(hex).replace('#','');
return {red:parseInt(h.slice(0,2),16)/255,green:parseInt(h.slice(2,4),16)/255,blue:parseInt(h.slice(4,6),16)/255};
}
// Jenis tampilan kolom: id | stamp | money | pct | decimal | int | bool | json | note | date | text
function sheetsColumnKind(modKey,key,type){
if(key==='id')return 'id';
if(key==='updatedAt')return 'stamp';
if(key==='data'||key==='extra')return 'json';
if(type==='boolean')return 'bool';
if(type==='json')return 'json';
if(type==='number'){
if(SHEETS_MONEY_KEYS.has(key))return 'money';
if(SHEETS_PCT_KEYS.has(key))return 'pct';
if(SHEETS_DECIMAL_KEYS.has(key))return 'decimal';
return 'int';
}
if(/(^date$|Date$|^tglAkhir$|^weekStart$|^weekEnd$|^nextDue$)/.test(key))return 'date';
if(SHEETS_LONG_TEXT_KEYS.has(key))return 'note';
return 'text';
}
const SHEETS_KIND_WIDTH={id:130,stamp:160,money:115,pct:80,decimal:85,int:85,bool:90,json:260,note:240,date:105,text:140};
const SHEETS_KIND_NUMFMT={money:'#,##0',pct:'0.##',decimal:'#,##0.0#',int:'#,##0'};
function sheetsColumnsFor(modKey){
const schema=SHEETS_SCHEMAS[modKey];
const cols=[{key:'id',type:'string'},{key:'updatedAt',type:'string'}];
if(schema){ schema.forEach(f=>cols.push({key:f.key,type:f.type})); cols.push({key:SHEETS_EXTRA_KEY,type:'json'}); }
else cols.push({key:'data',type:'json'});
return cols.map(c=>({key:c.key,type:c.type,kind:sheetsColumnKind(modKey,c.key,c.type)}));
}
// Daftar request batchUpdate untuk memformat SATU tab modul. existingBandIds = id banding lama (dihapus dulu supaya idempoten).
function sheetsBuildFormatRequests(modKey,sheetId,existingBandIds){
const cols=sheetsColumnsFor(modKey);
const n=cols.length;
const color=SHEETS_GROUP_COLORS[SHEETS_TAB_GROUPS[modKey]]||SHEETS_GROUP_COLORS.ringkasan;
const reqs=[];
(existingBandIds||[]).forEach(id=>reqs.push({deleteBanding:{bandedRangeId:id}}));
reqs.push({updateSheetProperties:{properties:{sheetId,tabColorStyle:{rgbColor:sheetsHexToRgb(color)},gridProperties:{frozenRowCount:1,frozenColumnCount:1}},fields:'tabColorStyle,gridProperties.frozenRowCount,gridProperties.frozenColumnCount'}});
// isi data: font kecil rapi, rata atas, teks dipotong (JSON panjang tidak meluber ke kolom sebelah)
reqs.push({repeatCell:{range:{sheetId,startRowIndex:1,startColumnIndex:0,endColumnIndex:n},cell:{userEnteredFormat:{verticalAlignment:'TOP',wrapStrategy:'CLIP',textFormat:{fontSize:10}}},fields:'userEnteredFormat(verticalAlignment,wrapStrategy,textFormat.fontSize)'}});
// header
reqs.push({repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:n},cell:{userEnteredFormat:{backgroundColor:sheetsHexToRgb(color),horizontalAlignment:'CENTER',verticalAlignment:'MIDDLE',wrapStrategy:'WRAP',textFormat:{bold:true,fontSize:10,foregroundColor:{red:1,green:1,blue:1}}}},fields:'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,wrapStrategy,textFormat)'}});
reqs.push({updateDimensionProperties:{range:{sheetId,dimension:'ROWS',startIndex:0,endIndex:1},properties:{pixelSize:34},fields:'pixelSize'}});
cols.forEach((c,i)=>{
reqs.push({updateDimensionProperties:{range:{sheetId,dimension:'COLUMNS',startIndex:i,endIndex:i+1},properties:{pixelSize:SHEETS_KIND_WIDTH[c.kind]||140},fields:'pixelSize'}});
const numFmt=SHEETS_KIND_NUMFMT[c.kind];
const isNum=!!numFmt;
const align=isNum?'RIGHT':((c.kind==='bool'||c.kind==='date'||c.kind==='stamp')?'CENTER':'LEFT');
const fmt={horizontalAlignment:align};
let fields='userEnteredFormat(horizontalAlignment';
if(isNum){ fmt.numberFormat={type:'NUMBER',pattern:numFmt}; fields+=',numberFormat'; }
if(c.kind==='id'||c.kind==='stamp'){ fmt.textFormat={foregroundColor:{red:0.45,green:0.45,blue:0.45},fontSize:9}; fields+=',textFormat(foregroundColor,fontSize)'; }
fields+=')';
reqs.push({repeatCell:{range:{sheetId,startRowIndex:1,startColumnIndex:i,endColumnIndex:i+1},cell:{userEnteredFormat:fmt},fields}});
});
// catatan di sel header: arti kolom (header sendiri tetap = nama kunci agar kompatibel)
reqs.push({updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows:[{values:cols.map(c=>({note:(SHEETS_LABELS[c.key]||c.key)}))}],fields:'note'}});
reqs.push({setBasicFilter:{filter:{range:{sheetId,startRowIndex:0,startColumnIndex:0,endColumnIndex:n}}}});
reqs.push({addBanding:{bandedRange:{range:{sheetId,startRowIndex:0,startColumnIndex:0,endColumnIndex:n},rowProperties:{firstBandColor:{red:1,green:1,blue:1},secondBandColor:sheetsHexToRgb('#F1F5F9')}}}});
return reqs;
}
// Rumus ringkasan per modul: [rumus nominal, keterangan]. Kolom dicari dari skema (bukan ditulis manual) supaya ikut berubah bila skema berubah.
function sheetsSummaryColRange(modKey,key){
const cols=sheetsColumnsFor(modKey);
const i=cols.findIndex(c=>c.key===key);
if(i<0)return null;
const L=sheetsColLetter(i+1);
return `${modKey}!${L}2:${L}`;
}
function sheetsSummaryNominal(modKey){
const R=k=>sheetsSummaryColRange(modKey,k);
const sum=(k,label)=>R(k)?[`=IFERROR(SUM(${R(k)}),0)`,label]:['',''];
const prod=(a,b,label)=>(R(a)&&R(b))?[`=IFERROR(SUMPRODUCT(${R(a)},${R(b)}),0)`,label]:['',''];
switch(modKey){
case 'transactions':return R('type')&&R('amount')?[`=IFERROR(SUMIF(${R('type')},"expense",${R('amount')}),0)`,'Total pengeluaran']:['',''];
case 'cobek':return sum('total','Total penjualan');
case 'bbmLogs':return sum('cost','Total biaya BBM');
case 'servisLogs':return sum('cost','Total biaya servis');
case 'partsStock':return prod('qty','price','Nilai stok (jumlah × harga)');
case 'products':return prod('stock','hargaBeli','Nilai stok (modal)');
case 'bills':return sum('amount','Total nominal tagihan');
case 'targets':return sum('saved','Total terkumpul');
case 'eduFunds':return sum('terkumpul','Total terkumpul');
case 'workDays':return sum('total','Total upah');
case 'gajiMingguanHistory':return sum('total','Total gaji');
default:return ['',''];
}
}
// S3294: pemisah argumen rumus mengikuti locale spreadsheet. Locale koma-desimal (id_ID, de_DE, dst.) memakai ";" -- rumus berkoma di sana jadi #ERROR! "Error mengurai formula".
function sheetsFormulaSepForLocale(locale){
try{
const loc=String(locale||'').replace('_','-');
if(!loc)return ',';
return new Intl.NumberFormat(loc).format(1.1).indexOf(',')>=0?';':',';
}catch(e){return ',';}
}
// Ganti koma pemisah argumen (di luar tanda kutip) dengan sep. Teks di dalam "..." tidak diubah.
function sheetsLocalizeFormula(f,sep){
if(typeof f!=='string'||f.charAt(0)!=='='||!sep||sep===',')return f;
let out='',q=false;
for(let i=0;i<f.length;i++){
const ch=f.charAt(i);
if(ch==='"')q=!q;
out+=(!q&&ch===',')?sep:ch;
}
return out;
}
const SHEETS_SUMMARY_HEADER_ROW=5; // baris 1-indeks tempat header tabel
// Nilai tab Ringkasan (ditulis USER_ENTERED: rumus hidup, selalu ikut isi tab). tabIds = {modul:sheetId} utk tautan ke tab.
function sheetsBuildSummaryValues(tabIds,nama,syncedAtText,sep){
const rows=[];
rows.push(['Ringkasan Data Keluarga '+(nama||''),'','','','']);
rows.push(['Terakhir sinkron',syncedAtText||'-','','','']);
rows.push(['Tab ini dibuat otomatis oleh aplikasi dan ditimpa setiap sinkron — jangan diedit. Angka dihitung langsung dari tab data (rumus).','','','','']);
rows.push(['','','','','']);
rows.push(['Modul','Isi data','Jumlah baris','Total nominal (Rp)','Arti nominal']);
SHEETS_MODULES.forEach(m=>{
const link=(tabIds&&tabIds[m]!=null)?`=HYPERLINK("#gid=${tabIds[m]}","${m}")`:m;
const nom=sheetsSummaryNominal(m);
rows.push([link,SHEETS_MODULE_INFO[m]||'',`=COUNTA(${m}!A2:A)`,nom[0],nom[1]]);
});
rows.push(['','','','','']);
rows.push(['Ringkasan keuangan (dari tab transactions)','','','','']);
const t=(k)=>sheetsSummaryColRange('transactions',k);
rows.push(['Total pemasukan','','',`=IFERROR(SUMIF(${t('type')},"income",${t('amount')}),0)`,'type = income']);
rows.push(['Total pengeluaran','','',`=IFERROR(SUMIF(${t('type')},"expense",${t('amount')}),0)`,'type = expense']);
const r1=SHEETS_SUMMARY_HEADER_ROW+SHEETS_MODULES.length+3;
rows.push(['Selisih (pemasukan − pengeluaran)','','',`=D${r1}-D${r1+1}`,'Transfer antar akun tidak dihitung']);
return rows.map(r=>r.map(c=>sheetsLocalizeFormula(c,sep)));
}
// Format tab Ringkasan (judul, header tabel, lebar kolom, format Rp, tanpa garis kisi, tab paling depan).
function sheetsBuildSummaryFormatRequests(sheetId,existingBandIds){
const dark=sheetsHexToRgb(SHEETS_GROUP_COLORS.ringkasan);
const nMod=SHEETS_MODULES.length;
const hdr=SHEETS_SUMMARY_HEADER_ROW-1; // 0-indeks
const lastMod=hdr+nMod; // baris 0-indeks terakhir tabel modul (eksklusif = lastMod+1)
const fin=lastMod+2; // judul blok keuangan (0-indeks)
const reqs=[];
(existingBandIds||[]).forEach(id=>reqs.push({deleteBanding:{bandedRangeId:id}}));
reqs.push({updateSheetProperties:{properties:{sheetId,tabColorStyle:{rgbColor:dark},gridProperties:{hideGridlines:true,frozenRowCount:0}},fields:'tabColorStyle,gridProperties.hideGridlines,gridProperties.frozenRowCount'}});
[[0,150],[1,330],[2,110],[3,170],[4,250]].forEach(([i,w])=>reqs.push({updateDimensionProperties:{range:{sheetId,dimension:'COLUMNS',startIndex:i,endIndex:i+1},properties:{pixelSize:w},fields:'pixelSize'}}));
reqs.push({mergeCells:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:5},mergeType:'MERGE_ALL'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:5},cell:{userEnteredFormat:{textFormat:{bold:true,fontSize:16,foregroundColor:dark},verticalAlignment:'MIDDLE'}},fields:'userEnteredFormat(textFormat,verticalAlignment)'}});
reqs.push({updateDimensionProperties:{range:{sheetId,dimension:'ROWS',startIndex:0,endIndex:1},properties:{pixelSize:42},fields:'pixelSize'}});
reqs.push({mergeCells:{range:{sheetId,startRowIndex:2,endRowIndex:3,startColumnIndex:0,endColumnIndex:5},mergeType:'MERGE_ALL'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:1,endRowIndex:3,startColumnIndex:0,endColumnIndex:5},cell:{userEnteredFormat:{textFormat:{italic:true,fontSize:9,foregroundColor:{red:0.4,green:0.4,blue:0.4}}}},fields:'userEnteredFormat.textFormat'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:1,endRowIndex:2,startColumnIndex:0,endColumnIndex:1},cell:{userEnteredFormat:{textFormat:{bold:true,italic:false,fontSize:10}}},fields:'userEnteredFormat.textFormat'}});
// header tabel + judul blok keuangan
[hdr,fin].forEach(r=>reqs.push({repeatCell:{range:{sheetId,startRowIndex:r,endRowIndex:r+1,startColumnIndex:0,endColumnIndex:5},cell:{userEnteredFormat:{backgroundColor:dark,horizontalAlignment:r===hdr?'CENTER':'LEFT',verticalAlignment:'MIDDLE',textFormat:{bold:true,fontSize:10,foregroundColor:{red:1,green:1,blue:1}}}},fields:'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)'}}));
reqs.push({repeatCell:{range:{sheetId,startRowIndex:hdr+1,endRowIndex:lastMod+1,startColumnIndex:2,endColumnIndex:3},cell:{userEnteredFormat:{horizontalAlignment:'RIGHT',numberFormat:{type:'NUMBER',pattern:'#,##0'}}},fields:'userEnteredFormat(horizontalAlignment,numberFormat)'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:hdr+1,endRowIndex:fin+4,startColumnIndex:3,endColumnIndex:4},cell:{userEnteredFormat:{horizontalAlignment:'RIGHT',numberFormat:{type:'NUMBER',pattern:'"Rp" #,##0'}}},fields:'userEnteredFormat(horizontalAlignment,numberFormat)'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:fin+3,endRowIndex:fin+4,startColumnIndex:0,endColumnIndex:5},cell:{userEnteredFormat:{textFormat:{bold:true}}},fields:'userEnteredFormat.textFormat'}});
reqs.push({repeatCell:{range:{sheetId,startRowIndex:hdr+1,endRowIndex:lastMod+1,startColumnIndex:4,endColumnIndex:5},cell:{userEnteredFormat:{textFormat:{fontSize:9,foregroundColor:{red:0.4,green:0.4,blue:0.4}}}},fields:'userEnteredFormat.textFormat'}});
reqs.push({addBanding:{bandedRange:{range:{sheetId,startRowIndex:hdr+1,endRowIndex:lastMod+1,startColumnIndex:0,endColumnIndex:5},rowProperties:{firstBandColor:{red:1,green:1,blue:1},secondBandColor:sheetsHexToRgb('#F1F5F9')}}}});
return reqs;
}
function sheetsSaveSpreadsheetId(){
// GUARD: dulu langsung akses .value tanpa cek elemen ada, bisa throw kalau
// input #gsSpreadsheetId belum ter-render di DOM saat fungsi ini dipanggil.
const inputEl=document.getElementById('gsSpreadsheetId');
if(!inputEl)return;
let v=inputEl.value.trim();
const m=v.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
if(m) v=m[1];
D.googleSheets.spreadsheetId=v;
save();
}
