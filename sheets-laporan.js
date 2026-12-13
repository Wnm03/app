// sheets-laporan.js — S3287: tab "Laporan" bergrafik di Google Sheets.
/* global kumpulkanLaporanLengkap, _llNum, _llBulanLbl, _llTgl */
// Lazy (ensureLaporanLengkapScripts). Angka = kumpulkanLaporanLengkap(), sama dengan laporan HTML.
// Tab khusus tampilan: tidak ada di SHEETS_MODULES, jadi tidak pernah ikut "Tarik dari Sheets".
// Semua sel ditulis sebagai nilai (stringValue/numberValue): teks berawalan "=" tidak pernah jadi rumus.

const SHEETS_LAPORAN_TAB='Laporan';
const _SL_COLS=6;            // A..F
const _SL_CHART_ROWS=17;     // ruang baris per grafik (baris 21px, grafik 320px)
const _SL_DARK={red:0.149,green:0.196,blue:0.22};
const _SL_BLUE={red:0.145,green:0.49,blue:0.878};
const _SL_ORANGE={red:0.957,green:0.447,blue:0.188};
const _SL_RP={type:'NUMBER',pattern:'"Rp" #,##0;-"Rp" #,##0'};

// Murni: model laporan -> daftar request batchUpdate untuk SATU tab (isi, format, grafik).
function sheetsBuildLaporanRequests(m,sheetId,oldChartIds,waktu){
const rows=[];   // {cells:[CellData]}
const txt=(s,fmt)=>({userEnteredValue:{stringValue:String(s==null?'':s)},userEnteredFormat:fmt||{}});
const num=(v,fmt)=>({userEnteredValue:{numberValue:_llNum(v)},userEnteredFormat:fmt||{}});
const rp=v=>num(v,{numberFormat:_SL_RP});
const baris=cells=>{rows.push({values:cells});return rows.length-1;};
const kosong=()=>baris([]);
const judul=(s)=>baris(Array.from({length:_SL_COLS},(_,i)=>txt(i?'':s,{backgroundColor:_SL_DARK,textFormat:{bold:true,foregroundColor:{red:1,green:1,blue:1}}})));
const ket=s=>baris([txt(s,{textFormat:{italic:true,fontSize:9,foregroundColor:{red:0.4,green:0.4,blue:0.4}}})]);
// Tabel: kepala + baris; mengembalikan posisi (0-indeks) utk sumber grafik.
const tabel=(nama,kepala,data)=>{
judul(nama);
const h=baris(kepala.map(k=>txt(k,{textFormat:{bold:true},borders:{bottom:{style:'SOLID'}}})));
data.forEach(r=>baris(r));
if(!data.length)baris([txt('Belum ada data')]);
kosong();
return{h,akhir:h+1+data.length,n:data.length};
};
baris([txt('Laporan Keuangan & Kendaraan — Keluarga '+m.nama,{textFormat:{bold:true,fontSize:15,foregroundColor:_SL_DARK}})]);
ket('Dibuat '+(waktu||m.tanggal)+'. Ditimpa setiap sinkron — jangan diedit.');
ket('Angka sama dengan Laporan HTML di aplikasi; bisa berbeda dari tab Ringkasan yang menjumlah semua transaksi mentah.');
if(m.catatan.length)ket('Perhatian: '+m.catatan.join(', ')+' dihitung dengan cara cadangan.');
kosong();
const masuk12=m.katMasuk.reduce((s,x)=>s+x.nilai,0),keluar12=m.katKeluar.reduce((s,x)=>s+x.nilai,0);
judul('Ringkasan');
const utangTotal=-((m.komponen.find(k=>k.nama==='Utang & sisa cicilan')||{}).nilai||0);
[['Kekayaan bersih',m.kekayaanBersih],['Saldo akun (pribadi)',m.totalSaldo],['Pemasukan 12 bulan',masuk12],['Pengeluaran 12 bulan',keluar12],['Surplus / defisit 12 bulan',masuk12-keluar12],['Utang & sisa cicilan',utangTotal]].forEach(([k,v])=>baris([txt(k),rp(v)]));
kosong();
// Grafik ditaruh di atas (terlihat tanpa menggeser ke samping di HP); sumber datanya tabel di bawah.
const grafik=[];
const slot=(ada)=>{if(!ada)return null;const at=rows.length;for(let i=0;i<_SL_CHART_ROWS;i++)kosong();return at;};
const arus24=m.arusKas.slice(-24),kend24=m.kendaraanBulanan.slice(-24),usaha24=m.usaha.slice(-24),kaya24=m.kekayaan.slice(-24);
const akunIsi=m.akun.filter(a=>a.saldo!==0);
const posisi={arus:slot(arus24.length),selisih:slot(arus24.length),kategori:slot(m.katKeluar.length),akun:slot(akunIsi.length),kaya:slot(kaya24.length),kend:slot(kend24.length),usaha:slot(usaha24.length)};
const tArus=tabel('Arus kas bulanan (24 bulan)',['Bulan','Pemasukan','Pengeluaran','Selisih'],arus24.map(b=>[txt(_llBulanLbl(b.ym)),rp(b.masuk),rp(b.keluar),rp(b.masuk-b.keluar)]));
ket('Tanpa transfer, "catatan saja", dana klien/titipan, dan pinjam-meminjam.');kosong();
const top=m.katKeluar.slice(0,12),sisa=m.katKeluar.slice(12);
if(sisa.length)top.push({nama:'Lainnya ('+sisa.length+')',nilai:sisa.reduce((s,x)=>s+x.nilai,0)});
const tKat=tabel('Pengeluaran per kategori (12 bulan)',['Kategori','Nilai'],top.map(x=>[txt(x.nama),rp(x.nilai)]));
tabel('Pemasukan per kategori (12 bulan)',['Kategori','Nilai'],m.katMasuk.map(x=>[txt(x.nama),rp(x.nilai)]));
// Akun bersaldo tampil dulu supaya jadi sumber grafik; akun bernilai 0 di bawahnya.
const tAkun=tabel('Saldo akun',['Akun','Saldo','Keterangan'],akunIsi.concat(m.akun.filter(a=>a.saldo===0)).map(a=>[txt(a.nama),rp(a.saldo),txt(a.ket)]));
tabel('Komponen kekayaan bersih',['Komponen','Nilai'],m.komponen.map(k=>[txt(k.nama),rp(k.nilai)]).concat([[txt('Total',{textFormat:{bold:true}}),num(m.kekayaanBersih,{numberFormat:_SL_RP,textFormat:{bold:true}})]]));
const tKaya=tabel('Riwayat kekayaan bersih',['Tanggal','Kekayaan bersih'],kaya24.map(s=>[txt(_llTgl(s.tanggal)),rp(s.nilai)]));
const hutang=l=>l.map(x=>[txt(x.nama),rp(x.nilai),txt(_llTgl(x.tanggal)),txt(x.jatuhTempo?_llTgl(x.jatuhTempo):'-'),txt(x.dihitung?'ya':'tidak')]);
tabel('Utang belum lunas',['Nama','Nilai','Tanggal','Jatuh tempo','Dihitung'],hutang(m.utang));
tabel('Piutang belum lunas',['Nama','Nilai','Tanggal','Jatuh tempo','Dihitung'],hutang(m.piutang));
tabel('Tagihan & cicilan',['Nama','Per bayar','Jatuh tempo','Sisa tenor'],m.tagihan.map(b=>[txt(b.nama),rp(b.nilai),txt(_llTgl(b.jatuhTempo)),b.sisaTenor==null?txt('-'):num(b.sisaTenor)]));
tabel('Aset',['Nama','Nilai','Porsi sendiri','Jenis'],m.aset.map(a=>[txt(a.nama),rp(a.nilai),rp(a.sendiri),txt(a.jenis)]));
tabel('Investasi',['Nama','Nilai','Porsi sendiri','Jenis'],m.investasi.map(i=>[txt(i.nama),rp(i.nilai),rp(i.sendiri),txt(i.jenis)]));
const tKend=tabel('Biaya kendaraan per bulan',['Bulan','BBM','Servis'],kend24.map(b=>[txt(_llBulanLbl(b.ym)),rp(b.bbm),rp(b.servis)]));
tabel('Kendaraan',['Nama','KM','Liter','Biaya BBM','Servis (kali)','Biaya servis'],m.kendaraan.map(v=>[txt(v.nama),v.km?num(v.km,{numberFormat:{type:'NUMBER',pattern:'#,##0'}}):txt('-'),num(v.liter,{numberFormat:{type:'NUMBER',pattern:'#,##0.0'}}),rp(v.biayaBbm),num(v.jumlahServis),rp(v.biayaServis)]));
const tUsaha=usaha24.length?tabel('Penjualan usaha per bulan',['Bulan','Omzet barang','Laba kotor','Order'],usaha24.map(b=>[txt(_llBulanLbl(b.ym)),rp(b.omzet),rp(b.laba),num(b.order)])):null;
if(m.renovasi.length)tabel('Proyek renovasi',['Proyek','RAB','Terbayar','Item'],m.renovasi.map(r=>[txt(r.nama),r.rab?rp(r.rab):txt('-'),rp(r.terbayar),num(r.item)]));

const src=(t,col)=>({sourceRange:{sources:[{sheetId,startRowIndex:t.h,endRowIndex:t.h+1+t.n,startColumnIndex:col,endColumnIndex:col+1}]}});
const chart=(at,t,title,type,cols,warna,nBaris)=>{
if(at==null||!t)return;
const r=nBaris!=null?{h:t.h,n:nBaris}:t;
const bar=type==='BAR';
grafik.push({addChart:{chart:{spec:{title,basicChart:{chartType:type,headerCount:1,legendPosition:cols.length>1?'TOP_LEGEND':'NO_LEGEND',
domains:[{domain:src(r,0),reversed:bar}],
series:cols.map((c,i)=>({series:src(r,c),targetAxis:bar?'BOTTOM_AXIS':'LEFT_AXIS',colorStyle:{rgbColor:warna[i]}}))}},
position:{overlayPosition:{anchorCell:{sheetId,rowIndex:at,columnIndex:0},widthPixels:600,heightPixels:320}}}}});
};
chart(posisi.arus,tArus,'Pemasukan vs pengeluaran','COLUMN',[1,2],[_SL_BLUE,_SL_ORANGE]);
chart(posisi.selisih,tArus,'Surplus / defisit per bulan','COLUMN',[3],[_SL_BLUE]);
chart(posisi.kategori,tKat,'Pengeluaran per kategori (12 bulan)','BAR',[1],[_SL_BLUE]);
chart(posisi.akun,tAkun,'Saldo akun','BAR',[1],[_SL_BLUE],akunIsi.length);
chart(posisi.kaya,tKaya,'Riwayat kekayaan bersih','COLUMN',[1],[_SL_BLUE]);
chart(posisi.kend,tKend,'Biaya BBM dan servis','COLUMN',[1,2],[_SL_BLUE,_SL_ORANGE]);
chart(posisi.usaha,tUsaha,'Omzet dan laba kotor usaha','COLUMN',[1,2],[_SL_BLUE,_SL_ORANGE]);

// Satu batch atomik: buang grafik lama, kosongkan tab, tulis ulang, pasang grafik.
const reqs=(oldChartIds||[]).map(id=>({deleteEmbeddedObject:{objectId:id}}));
reqs.push({updateSheetProperties:{properties:{sheetId,tabColorStyle:{rgbColor:_SL_DARK},gridProperties:{rowCount:rows.length+5,columnCount:_SL_COLS,hideGridlines:true}},fields:'tabColorStyle,gridProperties.rowCount,gridProperties.columnCount,gridProperties.hideGridlines'}});
reqs.push({updateCells:{range:{sheetId},fields:'userEnteredValue,userEnteredFormat'}});
reqs.push({updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows,fields:'userEnteredValue,userEnteredFormat'}});
[190,125,125,115,95,115].forEach((w,i)=>reqs.push({updateDimensionProperties:{range:{sheetId,dimension:'COLUMNS',startIndex:i,endIndex:i+1},properties:{pixelSize:w},fields:'pixelSize'}}));
return reqs.concat(grafik);
}

async function sheetsWriteLaporan(ssId){
if(typeof siapkanMesinKlienSafe==='function')await siapkanMesinKlienSafe(4000);
const model=kumpulkanLaporanLengkap();
const base=`https://sheets.googleapis.com/v4/spreadsheets/${ssId}`;
const post=requests=>sheetsFetch(base+':batchUpdate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requests})});
const meta=await sheetsFetch(base+'?fields=sheets(properties(sheetId,title),charts(chartId))');
const tab=(meta.sheets||[]).find(s=>s.properties&&s.properties.title===SHEETS_LAPORAN_TAB);
let sheetId,lama=[];
if(tab){sheetId=tab.properties.sheetId;lama=(tab.charts||[]).map(c=>c.chartId);}
else{const r=await post([{addSheet:{properties:{title:SHEETS_LAPORAN_TAB,index:1}}}]);sheetId=r.replies[0].addSheet.properties.sheetId;}
let waktu=model.tanggal;
try{waktu=new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB';}catch(e){console.warn('sheetsWriteLaporan: format waktu gagal',e);}
await post(sheetsBuildLaporanRequests(model,sheetId,lama,waktu));
}
if(typeof window!=='undefined'){window.sheetsBuildLaporanRequests=sheetsBuildLaporanRequests;window.sheetsWriteLaporan=sheetsWriteLaporan;}
