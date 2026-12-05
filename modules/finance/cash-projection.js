// cash-projection.js — Sesi P1 (RENCANA-KERJA-toggle-hitungkas-dan-proyeksi-kas.md,
// Track 2). Presenter READ-ONLY: 0 ubah Finance/Accounting Engine. Utang berjadwal
// (cicilanBulanan>0) sudah auto-sync jadi D.bills kind:'utang' lewat piutang-utang.js/
// Debt.syncBill() — dibaca lewat getBillStats()/D.bills sudah otomatis ikut kehitung,
// TIDAK dibaca ulang dari D.debts di sini (dobel-hitung kalau iya).
// PENGECUALIAN SEMPIT (fix GAP-CP-002, Sesi audit-kartu-proyeksi-kas-insight): utang
// otomatis "Pinjam Dana Titipan" (autoTitipanOwnerId, cicilanBulanan:0 by design,
// lihat maybeCreateTitipanPinjamUtang() di piutang-utang.js) TIDAK PERNAH masuk
// D.bills sama sekali (Debt.syncBill() sengaja skip utang tanpa cicilan) -- utk
// kasus SEMPIT ini SAJA, getMonthlyCashProjection() baca D.debts langsung (filter
// ketat: autoTitipanOwnerId ada + !billId + cicilanBulanan<=0, lihat komentar di
// fungsinya) supaya kewajiban ini tidak lagi buta total dari proyeksi. 0 risiko
// dobel-hitung dgn utang lain krn filter itu persis kondisi shouldHaveBill=false.
//
// Ditaruh SETELAH tagihan-kalender.js di scripts/build.js (dependency wajib:
// getBillStats()/getBillPaidThisPeriodInfo(), didefinisikan di file itu).
// reset-gaji-mingguan.js (D.workDays, getWeekRange) sudah dimuat jauh lebih awal
// di GROUP_B, aman diakses lewat D langsung (tidak perlu fungsinya).
//
// AUDIT P0 (data asli W, backup 2026-08-27): dari 236 transaksi income, pola gaji
// PALING BESAR (84 tx) ternyata category:"Penghasilan" + subcategory:"Gaji toko"
// (note KOSONG) — bukan category:"Gaji" seperti asumsi awal desain. Ini persis
// skenario acceptance criteria #2 ("kategori TIDAK mengandung gaji tetap
// terhitung"), makanya isGajiTransaction() di bawah SENGAJA cek category ATAU
// subcategory ATAU note (bukan cuma category+note) — kalau cuma category+note yang
// dicek, 84 transaksi gaji terbesar W bakal lolos tidak kehitung proyeksi.
// Pola lain yang DITEMUKAN tapi SENGAJA TIDAK dianggap gaji (ambigu, tidak match
// /gaji/i di field manapun): subcategory "H" (43 tx, nominal tidak konsisten dgn
// pola gajian mingguan), "Tambahan" (31 tx, notenya barang² spt "tripod"/"Kemah"),
// "Bonus toko" (7 tx). Kalau ternyata ini juga harus dihitung sbg gaji, perlu
// keputusan eksplisit dari W dulu (bukan diasumsikan sepihak di sini) — proyeksi
// kas sengaja under-estimate drpd over-estimate (lebih aman drpd bikin user kirain
// kas lebih longgar dari kenyataan).

// isGajiTransaction(t) — predikat murni. cobekLinkId SELALU exclude apapun
// kategorinya (acceptance criteria #1) krn itu penjualan cobek/mebel real,
// bukan gaji, meski kebetulan ketiban kategori yang match /gaji/i.
function isGajiTransaction(t){
if(!t||t.type!=='income')return false;
if(t.cobekLinkId)return false;
// Dana Proyek Klien: DP/termin klien bukan gaji (basis pribadi).
if((typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t)))return false;
const p=/gaji/i;
return p.test(t.category||'')||p.test(t.subcategory||'')||p.test(t.note||'');
}

// Parse "YYYY-MM-DD" jadi LOCAL midnight (pola sama persis billNextDueLocalMidnight
// di tagihan-kalender.js) — hindari bug offset timezone dari parsing UTC.
function _cpLocalDate(dateStr){
if(!dateStr)return new Date(NaN);
const parts=String(dateStr).split('-');
if(parts.length!==3)return new Date(dateStr);
const[y,m,d]=parts.map(Number);
return new Date(y,m-1,d);
}
function _cpInMonth(dateStr,year,month){
const d=_cpLocalDate(dateStr);
if(isNaN(d.getTime()))return false;
return d.getFullYear()===year&&d.getMonth()===month;
}

// _cpWeeksInMonth(year,month) — jumlah minggu (definisi Minggu-Sabtu, SAMA PERSIS
// getWeekRange() di reset-gaji-mingguan.js) yang AKHIRNYA (hari Sabtu) jatuh di bulan
// target. Dipakai murni utk estimasi Kiriman Mingguan (Sesi kiriman-mingguan-proyeksi-
// kas) -- bukan konsep baru, cuma menghitung ulang hari Sabtu dlm 1 bulan kalender.
function _cpWeeksInMonth(year,month){
const daysInMonth=new Date(year,month+1,0).getDate();
let count=0;
for(let d=1;d<=daysInMonth;d++){
if(new Date(year,month,d).getDay()===6)count++;
}
return count;
}

// getMonthlyCashProjection(month,year,opts) — fungsi murni, 0 baca DOM. Prinsip:
// Proyeksi Kas = Proyeksi Gaji − Sisa Kewajiban Terjadwal. SELALU kembalikan 3
// angka terpisah (acceptance criteria #5), tidak ada mode gabungan 1-angka.
//
// opts (S667B, OPSIONAL, 100% BACKWARD-COMPATIBLE) — {billWindowMode,cycleStartDay,
// includeKiriman,includePendingGaji}, REUSE PERSIS CashflowProjSettings/billingCycleRange
// (cashflow-projection-settings.js/tx-list-cashflow.js, Sesi 93/95) -- dipanggil tanpa opts
// (semua caller lama, termasuk _renderCashProjectionCard() sblm sesi ini) hasilnya IDENTIK
// perilaku lama (billWindowMode default 'kalender' = getBillOccurrencesInMonth(b,y,m), SAMA
// PERSIS kode asli di bawah; includeKiriman/includePendingGaji default true = SAMA PERSIS
// perilaku sesi kiriman-mingguan-proyeksi-kas, formula tidak berubah kalau opts tidak
// dikirim). HANYA sisaKewajiban/billMonthTotal/billPaidThisPeriod yang berubah kalau
// billWindowMode==='siklus' -- proyeksiGaji TETAP selalu bulan kalender m/y (gaji tidak ada
// konsep siklus tengah-bulan), pola sama persis computeCashflowForecast() yang cuma ubah
// jendela TAGIHAN, bukan income. Mode '30hari' (dipakai kartu Proyeksi Saldo Kas lain) TIDAK
// relevan di sini (kartu ini selalu per-bulan-kalender utk sisi gaji) -- kalau billWindowMode
// dikirim '30hari', diperlakukan sama seperti 'kalender' (fallback aman, 0 behavior baru).
//
// Sesi pengaturan-proyeksi-kas-lengkap (Keputusan #1-#3): includeKiriman(bool,default true)
// & includePendingGaji(bool,default true) MURNI toggle formula -- field mentah
// (recordedGaji/pendingGajiEstimate/kirimanEstimate/kirimanPerMinggu/weeksInMonth) SELALU
// dikembalikan apa adanya (0 disembunyikan) supaya panel "⚙️ Atur" & kartu bisa tetap
// menampilkan angka mentahnya sbg info, cuma formula proyeksiGaji/proyeksiKas yang
// menyesuaikan mana yang disertakan.
function getMonthlyCashProjection(month,year,opts){
const now=new Date();
const y=(year!=null?year:now.getFullYear());
const m=(month!=null?month:now.getMonth());
const cfg=opts||{};
const includeKiriman=cfg.includeKiriman!==false;
const includePendingGaji=cfg.includePendingGaji!==false;
const useSiklus=cfg.billWindowMode==='siklus'&&typeof billingCycleRange==='function';
const cycleRange=useSiklus?billingCycleRange(now,cfg.cycleStartDay):null;

// 1) Proyeksi Gaji = gaji SUDAH tercatat (D.transactions bulan ini, via
// isGajiTransaction) + estimasi PENDING (D.workDays yang belum di-reset lewat
// confirmWeeklyReset()/openWeeklyResetManual(), masih nangkring di D.workDays
// mentah, jatuh di bulan target).
const recordedGaji=(D.transactions||[])
.filter(t=>isGajiTransaction(t)&&_cpInMonth(t.date,y,m))
.reduce((s,t)=>s+(t.amount||0),0);
// FIX (bug atribusi minggu lintas-bulan): dulu tiap workDay dihitung ke bulan
// TANGGAL HARI ITU SENDIRI, padahal _cpWeeksInMonth() di atas (jumlah minggu
// utk Kiriman Mingguan) mendefinisikan 1 minggu = jatuh ke bulan tempat hari
// SABTU-nya berada. Akibatnya workDay Senin-Jumat di ujung bulan lama bisa
// kehitung ke bulan lama walau gajian mingguannya (via confirmWeeklyReset(),
// tanggal Sabtu) akan tercatat di bulan baru. Fix: kelompokkan per minggu lalu
// atribusikan TOTAL 1 minggu penuh ke bulan tempat Sabtu minggu itu jatuh --
// konsisten dgn _cpWeeksInMonth() & confirmWeeklyReset(). _cpWeekSaturday()
// SENGAJA didefinisikan lokal (bukan reuse getWeekRange() dari reset-gaji-
// mingguan.js) supaya file ini tetap 0 dependency ke file lain (match logika
// Minggu-Sabtu yang SAMA PERSIS getWeekRange(), lihat komentar _cpWeeksInMonth
// di atas).
function _cpWeekSaturday(dateStr){
const d=_cpLocalDate(dateStr);
const sat=new Date(d);
sat.setDate(d.getDate()+(6-d.getDay()));
sat.setHours(0,0,0,0);
return sat;
}
// Sesi Mingguan Tetap/Bulanan Tetap (D.profile.tipeGaji): pendingGajiEstimate
// HARUS konsisten dgn computeWeeklyGajiTotal() (reset-gaji-mingguan.js) &
// confirmMonthlyGaji() (gaji-bulanan.js), supaya kartu Proyeksi Kas tidak
// menampilkan angka yang beda dari yang nanti benar-benar tercatat:
// - 'bulananTetap': D.workDays TIDAK dipakai sbg estimasi gaji sama sekali
//   (gaji flat bulanan dicatat lewat confirmMonthlyGaji(), bukan dari
//   akumulasi absensi -- kalau user tetap isi Absensi cuma buat tracking
//   kehadiran, itu TIDAK boleh ikut menaikkan proyeksi gaji).
// - 'mingguanTetap': pokok harian TIDAK dipakai, diganti flat D.profile.
//   gajiPokokMingguan per minggu + lembur/tambahan/potongan harian tetap
//   dijumlah (SAMA PERSIS computeWeeklyGajiTotal(), sengaja diduplikasi di
//   sini bukan di-reuse -- lihat catatan _cpWeekSaturday() di atas soal 0
//   dependency file ini ke reset-gaji-mingguan.js).
// - default/'harian'/'borongan': 0 perubahan, tetap jumlah w.total per hari.
const pendingGajiEstimate=(D.profile&&D.profile.tipeGaji==='bulananTetap')?0:(()=>{
const isMingguanTetap=D.profile&&D.profile.tipeGaji==='mingguanTetap';
const weekly={};
(D.workDays||[]).forEach(w=>{
const end=_cpWeekSaturday(w.date);
const key=end.toDateString();
if(!weekly[key])weekly[key]={end,total:0,extra:0};
weekly[key].total+=(w.total||0);
weekly[key].extra+=(w.lembur||0)+(w.tambahan||0)-(w.potongan||0);
});
return Object.values(weekly)
.filter(wk=>wk.end.getFullYear()===y&&wk.end.getMonth()===m)
.reduce((s,wk)=>s+(isMingguanTetap?Math.max(0,(D.profile.gajiPokokMingguan||0)+wk.extra):wk.total),0);
})();
const proyeksiGaji=recordedGaji+(includePendingGaji?pendingGajiEstimate:0);

// 2) Sisa Kewajiban Terjadwal — PENTING (acceptance criteria #3, "tidak dipotong
// dua kali"): markBillPaid() SUDAH memajukan nextDue begitu bill dibayar, jadi
// getBillOccurrencesInMonth()/getBillStats().monthTotal SECARA ALAMI sudah
// exclude bill yang baru dibayar & nextDue-nya sudah lewat dari bulan target
// (occurrence-nya sekarang jatuh di bulan berikutnya). KALAU kita naif
// `monthTotal - jumlah yang sudah dibayar` di atas total itu, bill yang sama
// bisa kepotong DUA KALI (sekali krn sudah tidak muncul di occurrence, sekali
// lagi krn ikut disubtract) -- makanya di sini dihitung PER-BILL: skip bill
// yang getBillPaidThisPeriodInfo()!=null utk periode target (baik krn nextDue
// sudah maju, MAUPUN kasus tepi freq mingguan yang occurrence-nya kebetulan
// masih nyangkut di bulan target walau sudah dibayar), sisanya baru dijumlah
// occurrence x amount. billMonthTotal/billPaidThisPeriod tetap dikembalikan
// terpisah sbg info mentah (bukan dipakai lagi utk hitung sisaKewajiban).
// S667B: jendela hitung kewajiban -- 'siklus' pakai billingCycleRange() (via
// getBillOccurrencesInRange(), SUDAH ADA di tagihan-kalender.js), default/lainnya PERSIS
// kode asli (getBillOccurrencesInMonth(b,y,m), bulan kalender m/y target).
// Catatan (limitasi terdokumentasi, disengaja): guard getBillPaidThisPeriodInfo() di mode
// 'siklus' dicek pakai bulan/tahun akhir siklus (cycleRange.to) -- fungsi itu sendiri
// murni month/year based (tidak ada versi range), jadi ini best-effort utk kasus tepi
// freq mingguan yang disebut di komentar acceptance criteria #3 di atas; occurrence
// utama (getBillOccurrencesInRange, via nextDue yang sudah dimajukan markBillPaid())
// tetap benar utk kasus umum bulanan/tahunan/sekali.
const billRangeYear=useSiklus?cycleRange.to.getFullYear():y;
const billRangeMonth=useSiklus?cycleRange.to.getMonth():m;
const billOccCount=(b)=>useSiklus
?(typeof getBillOccurrencesInRange==='function'?getBillOccurrencesInRange(b,cycleRange.from,cycleRange.to).length:0)
:(typeof getBillOccurrencesInMonth==='function'?getBillOccurrencesInMonth(b,y,m).length:0);
// S2340: memoize info per tagihan dan hitung occurrence hanya sekali per bill.
// Perilaku billMonthTotal mode kalender tetap memakai getBillStats() sebagai SSOT;
// mode siklus tetap menjumlahkan occurrence pada rentang siklus yang sama.
const kewajibanItems=[];
let billMonthTotal=0;
let billPaidThisPeriod=0;
let sisaKewajibanTerjadwal=0;
for (const b of (D.bills||[])) {
  const paidInfo=(typeof getBillPaidThisPeriodInfo==='function')
    ?getBillPaidThisPeriodInfo(b,billRangeMonth,billRangeYear):null;
  const amount=(b.amount||0);
  if(paidInfo!=null) {
    billPaidThisPeriod+=amount;
    // Mode siklus tetap butuh total bruto semua tagihan, termasuk yang lunas;
    // mode kalender tidak perlu menghitung occurrence untuk tagihan yang diskip.
    if(useSiklus) billMonthTotal+=billOccCount(b)*amount;
    continue;
  }
  const occurrenceCount=billOccCount(b);
  if(useSiklus) billMonthTotal+=occurrenceCount*amount;
  const amt=occurrenceCount*amount;
  if(amt>0) kewajibanItems.push({name:b.name||'(tagihan tanpa nama)',amount:amt});
  sisaKewajibanTerjadwal+=amt;
}
if(!useSiklus) billMonthTotal=((typeof getBillStats==='function'?getBillStats(m,y).monthTotal:0)||0);
// FIX GAP-CP-002 (audit-kartu-proyeksi-kas-insight): utang otomatis "Pinjam Dana
// Titipan" (maybeCreateTitipanPinjamUtang(), piutang-utang.js, Sesi 714/719-720)
// SENGAJA dibuat dgn cicilanBulanan:0 (lump-sum, tanpa jadwal cicilan tetap) --
// Debt.syncBill() punya guard shouldHaveBill=!lunas&&cicilanBulanan>0, jadi utang
// jenis ini TIDAK PERNAH disinkron jadi D.bills. Akibatnya sebelum fix ini, utang
// itu 100% BUTA dari "Sisa Kewajiban" (loop di atas HANYA baca D.bills) -- kalau
// user pinjam dari Dana Titipan, proyeksi kas sama sekali tidak tahu kewajiban itu
// ada. Ini beda dari filosofi "under-estimate lebih aman drpd over-estimate" di
// bagian gaji (komentar atas file ini) -- di sini arahnya salah: kewajiban nyata
// TERSEMBUNYI PENUH, bukan sekadar under-estimate.
// Fix (SEMPIT & aman thd dobel-hitung): baca D.debts HANYA utk entri yang (a) belum
// lunas, (b) `autoTitipanOwnerId` ada (khusus dibuat otomatis dari alur Titipan, 0
// menyentuh utang manual biasa yang user memang sengaja tidak kasih cicilan), dan
// (c) TIDAK punya billId & cicilanBulanan<=0 (persis kondisi shouldHaveBill=false di
// Debt.syncBill() -- kalau suatu saat W kasih utang ini cicilanBulanan lewat Buku
// Utang manual, otomatis ikut disinkron ke D.bills & otomatis KELUAR dari filter ini,
// 0 risiko dobel-hitung). Nilai dipakai `d.nilai` (outstanding, sudah otomatis
// berkurang tiap pembayaran parsial via syncTitipanPinjamUtangOnEdit()) -- utang jenis
// ini tidak py jadwal pasti, jadi (khusus kategori ini) dianggap kewajiban PENUH
// begitu ada & belum lunas, ditampilkan terpisah di kewajibanItems supaya user tetap
// bisa lihat sumbernya (bukan disembunyikan lagi jadi 1 angka gabungan yang membingungkan).
const titipanPinjamUnscheduled=(D.debts||[])
.filter(d=>d&&!d.lunas&&d.autoTitipanOwnerId&&!d.billId&&(d.cicilanBulanan||0)<=0);
const titipanPinjamUnscheduledTotal=titipanPinjamUnscheduled.reduce((s,d)=>{
const amt=d.nilai||0;
if(amt>0)kewajibanItems.push({name:d.name||'Pinjam Dana Titipan',amount:amt});
return s+amt;
},0);
const sisaKewajiban=sisaKewajibanTerjadwal+titipanPinjamUnscheduledTotal;
// topKewajiban — 3 kontributor terbesar (bill terjadwal + utang titipan tak
// terjadwal digabung 1 daftar, diurutkan desc) -- quick win #5, murni presenter.
const topKewajiban=kewajibanItems.slice().sort((a,b)=>b.amount-a.amount).slice(0,3);

// 3) Kiriman Mingguan (Sesi kiriman-mingguan-proyeksi-kas) — estimasi = SETTING
// GLOBAL yang sudah ada D.profile.kiriman ("Kiriman Mingguan (Rp)", Pengaturan →
// Profil, dipakai juga oleh InsightTargetMingguan) dikali jumlah minggu di bulan
// target (_cpWeeksInMonth di atas). SENGAJA reuse setting yang sudah ada, TIDAK ada
// field/override baru — user pilih opsi "cukup pakai setting global yang sudah ada".
const weeksInMonth=_cpWeeksInMonth(y,m);
const kirimanPerMinggu=(D.profile&&D.profile.kiriman)||0;
const kirimanEstimate=kirimanPerMinggu*weeksInMonth;

// 4) Proyeksi Kas = Proyeksi Gaji − Sisa Kewajiban − Kiriman Mingguan (kalau
// includeKiriman!==false). Boleh negatif (justru itu sinyal yang mau ditunjukkan ke
// user: pengeluaran terjadwal bulan ini lebih besar dari proyeksi gaji) — TIDAK
// di-floor ke 0.
const proyeksiKas=proyeksiGaji-sisaKewajiban-(includeKiriman?kirimanEstimate:0);

// 5) saldoKasSekarang/proyeksiSaldoAkhirBulan (quick win #1, audit-kartu-proyeksi-
// kas-insight) — "Proyeksi Kas" di atas cuma DELTA (gaji−kewajiban−kiriman), TIDAK
// dijumlah dgn saldo kas bebas sekarang, jadi defisit Rp500rb kelihatan sama
// merahnya baik saldo kas 0 maupun 5jt. Fix: 100% REUSE totalSaldoAkun() (akun.js,
// definisi "Total Saldo Akun" yang SAMA dipakai Dashboard/Laporan lainnya di seluruh
// app -- 0 rumus baru, 0 field baru soal kas). Guard typeof (aman kalau akun.js
// belum dimuat bareng, pola sama fungsi lain di file ini) -- fallback null (BUKAN 0)
// supaya presenter/kartu UI bisa bedakan "belum bisa dihitung" vs "kosong beneran".
// Basis PRIBADI (keputusan U-user-6): saldo awal = saldoPribadi() (saldo fisik - dana klien tertahan). Saldo fisik tetap
// diekspos sbg info pembanding (saldoFisikSekarang), BUKAN dasar proyeksi. Tanpa proyek klien nilainya identik dgn fisik.
const saldoFisikSekarang=(typeof totalSaldoAkun==='function')?totalSaldoAkun():null;
const saldoKasSekarang=(typeof saldoPribadiSafe==='function')?saldoPribadiSafe():saldoFisikSekarang;
const danaKlienTertahan=(saldoFisikSekarang!=null&&saldoKasSekarang!=null)?(saldoFisikSekarang-saldoKasSekarang):0;
// S2835: tagihan yang sudah DIBAYAR tapi transaksinya bertanggal setelah hari ini (mis. "Bayar Bulan Depan"
// dicatat di tanggal jatuh tempo) sudah keluar dari sisaKewajiban, sedangkan saldoKasSekarang (saldo AKTUAL,
// S2830) belum terpotong -> proyeksi akhir bulan terlalu besar. Kurangkan pembayaran tagihan bertanggal masa depan
// sampai akhir jendela proyeksi (hanya yang bertanda billLinkId, supaya gaji/transaksi lain tidak terhitung dobel).
const _cpIso=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const _cpTodayIso=(typeof todayStr==='function')?todayStr():_cpIso(new Date());
const _cpEndIso=_cpIso(useSiklus?cycleRange.to:new Date(y,m+1,0));
const _cpLinkedAcc=(typeof linkedAssetAccountIds==='function')?linkedAssetAccountIds():new Set();
const _cpCountedAcc=new Set((D.accounts||[]).filter(a=>a&&a.includeInBalance!==false&&!_cpLinkedAcc.has(String(a.id))&&(typeof isAccOwnershipSelf!=='function'||isAccOwnershipSelf(a))).map(a=>String(a.id)));
const billPaidFutureTotal=(D.transactions||[])
.filter(t=>t&&t.type==='expense'&&t.billLinkId!=null&&t.hitungKas!==false&&_cpCountedAcc.has(String(t.accountId))&&/^\d{4}-\d{2}-\d{2}/.test(String(t.date||''))&&String(t.date).slice(0,10)>_cpTodayIso&&String(t.date).slice(0,10)<=_cpEndIso)
.reduce((s,t)=>s+(t.amount||0),0);
const proyeksiSaldoAkhirBulan=(saldoKasSekarang!=null)?(saldoKasSekarang+proyeksiKas-billPaidFutureTotal):null;

// 6) piutangJatuhTempoBulanIni (medium win, audit-kartu-proyeksi-kas-insight) — piutang
// (D.piutang) yang BELUM lunas & `jatuhTempo` jatuh di bulan target, DIJUMLAH murni sbg
// INFO SKENARIO OPTIMIS -- SENGAJA TIDAK masuk ke proyeksiKas/proyeksiSaldoAkhirBulan di
// atas (piutang jatuh tempo tidak menjamin CAIR tepat waktu, beda sifatnya dari
// gaji/kewajiban yang relatif pasti) -- pola sama persis filosofi under-estimate di atas.
// Presenter (_renderCashProjectionCard) WAJIB menampilkan ini terpisah, berlabel jelas
// "skenario optimis kalau piutang cair", BUKAN dijumlah diam2 ke angka utama supaya
// user tidak salah kira kas pasti selonggar itu.
const piutangJatuhTempoBulanIni=(D.piutang||[])
.filter(p=>p&&!p.lunas&&_cpInMonth(p.jatuhTempo,y,m))
.reduce((s,p)=>s+(p.nilai||0),0);

return{
month:m,year:y,
proyeksiGaji,recordedGaji,pendingGajiEstimate,includePendingGaji,
sisaKewajiban,billMonthTotal,billPaidThisPeriod,
titipanPinjamUnscheduledTotal,kewajibanItems,topKewajiban,
weeksInMonth,kirimanPerMinggu,kirimanEstimate,includeKiriman,
proyeksiKas,saldoKasSekarang,saldoFisikSekarang,danaKlienTertahan,proyeksiSaldoAkhirBulan,billPaidFutureTotal,
piutangJatuhTempoBulanIni,
// Alias kompat Sesi P2 (kartu UI ditulis melawan penamaan draft P1 yang lain --
// gajiProjected/kewajibanSisa/gajiTercatat/gajiPending/kewajibanTerjadwal --
// sebelum P1 final ini dipilih lewat audit data asli, lihat AUDIT-FINAL-P1-*.md).
// Nilainya identik dgn field di atas, cuma nama beda. 0 logika baru di sini.
gajiProjected:proyeksiGaji,
gajiTercatat:recordedGaji,
gajiPending:pendingGajiEstimate,
kewajibanSisa:sisaKewajiban,
kewajibanTerjadwal:billMonthTotal,
};
}

// getCashProjectionTrend(month,year,opts,monthsBack) — Sesi audit-kartu-proyeksi-kas-
// insight (item besar-effort #9, sparkline tren beberapa bulan). Fungsi murni, 0 rumus
// baru -- cuma memanggil getMonthlyCashProjection() berulang utk monthsBack bulan
// terakhir (termasuk bulan target), TIDAK butuh storage snapshot baru (beda dari
// kalibrasi proyeksi vs realisasi yang masih di-carry-forward krn ITU perlu snapshot
// AWAL bulan tersimpan -- trend di sini beda, tiap titik dihitung ULANG dari data
// SEKARANG, jadi wajar kalau angka bulan lalu di sini bisa beda dari yang tampil di
// kartu bulan lalu waktu itu, mis. kalau ada transaksi/tagihan yang baru ditambahkan
// belakangan dgn tanggal mundur -- ini BUKAN bug, konsekuensi wajar dari "hitung ulang"
// vs "snapshot").
// Urutan hasil: KRONOLOGIS (bulan tertua duluan, bulan target di elemen terakhir) --
// lebih natural utk dirender sbg sparkline kiri->kanan.
function getCashProjectionTrend(month,year,opts,monthsBack){
const now=new Date();
const y=(year!=null?year:now.getFullYear());
const m=(month!=null?month:now.getMonth());
const n=(monthsBack>0)?monthsBack:6;
const out=[];
for(let i=n-1;i>=0;i--){
let tm=m-i,ty=y;
while(tm<0){tm+=12;ty-=1;}
out.push(getMonthlyCashProjection(tm,ty,opts));
}
return out;
}

// ==== Kalibrasi Proyeksi vs Realisasi (item besar-effort #10, carry-forward S721) ====
// Beda mendasar dari getCashProjectionTrend() di atas: trend HITUNG ULANG tiap titik
// dari data SEKARANG (jadi angka bulan lalu bisa berubah kalau ada transaksi baru dgn
// tanggal mundur). Kalibrasi butuh sebaliknya -- angka proyeksi yang DIBEKUKAN persis
// seperti waktu pertama kali dilihat di awal bulan, supaya "meleset X%" dibandingkan
// terhadap proyeksi ASLI, bukan proyeksi yang diam-diam sudah ikut ter-update oleh data
// baru. Makanya perlu SNAPSHOT tersimpan (D.cashProjSnapshots), bukan cuma re-computasi.
//
// Desain (keputusan sesi ini, didokumentasikan eksplisit krn item ini di-flag "butuh
// keputusan desain" di carry-forward S721):
// 1. Snapshot diambil OTOMATIS kali PERTAMA kartu Proyeksi Kas dirender di bulan target
//    (dipanggil dari _renderCashProjectionCard(), lihat modules-render.js) -- BUKAN scheduled
//    job terpisah (app ini tidak py background scheduler), pola paling sederhana yang
//    konsisten dgn arsitektur "render-triggered" yang sudah dipakai di seluruh dashboard.
// 2. recordCashProjectionSnapshot() IDEMPOTEN per month/year -- kalau entri utk bulan itu
//    SUDAH ada, TIDAK ditimpa lagi (kecuali opts.force:true) -- supaya snapshot tetap
//    mewakili proyeksi paling AWAL kartu dilihat bulan itu, bukan proyeksi hari terakhir.
// 3. "Realisasi" utk kalibrasi = pemasukan−pengeluaran kas riil (hitungKas!==false) bulan
//    itu dari D.transactions -- BUKAN saldo akhir bulan (app tidak simpan histori saldo
//    harian, jadi saldo akhir bulan lampau tidak bisa direkonstruksi persis). Dibandingkan
//    terhadap snapshot.proyeksiKas (delta gaji−kewajiban−kiriman), bukan proyeksiSaldoAkhirBulan,
//    supaya perbandingan apple-to-apple (proyeksiKas juga delta, bukan posisi saldo).
// 4. Kalibrasi HANYA dihitung utk bulan yang SUDAH LEWAT (bulan berjalan belum "final",
//    realisasinya belum lengkap) -- caller wajib pastikan month/year yang dicek < bulan
//    ini kalau mau hasil bermakna (fungsi sendiri tidak melarang, tapi getCashProjectionCalibrationSummary()
//    di bawah SENGAJA skip bulan berjalan/masa depan).

// recordCashProjectionSnapshot(month,year,opts,force) — simpan snapshot proyeksiKas bulan
// target ke D.cashProjSnapshots (dibuat kalau belum ada array-nya, pola sama persis
// D.gajiMingguanHistory di reset-gaji-mingguan.js). Idempoten per month/year kecuali
// force:true. Return entri snapshot (baru ATAU yang sudah ada sebelumnya).
function recordCashProjectionSnapshot(month,year,opts,force){
if(!Array.isArray(D.cashProjSnapshots))D.cashProjSnapshots=[];
const now=new Date();
const y=(year!=null?year:now.getFullYear());
const m=(month!=null?month:now.getMonth());
const idx=D.cashProjSnapshots.findIndex(s=>s&&s.month===m&&s.year===y);
if(idx!==-1&&!force)return D.cashProjSnapshots[idx];
const r=getMonthlyCashProjection(m,y,opts);
const entry={
month:m,year:y,
proyeksiKas:r.proyeksiKas,
proyeksiSaldoAkhirBulan:r.proyeksiSaldoAkhirBulan,
saldoKasSekarang:r.saldoKasSekarang,
recordedAt:now.toISOString(),
};
if(idx!==-1)D.cashProjSnapshots[idx]=entry;
else D.cashProjSnapshots.push(entry);
return entry;
}

// getCashProjectionCalibration(month,year) — bandingkan snapshot proyeksiKas bulan target
// (kalau ada) thd realisasi kas riil (pemasukan−pengeluaran hitungKas!==false, D.transactions
// bulan itu). Fungsi murni, 0 baca DOM. available:false kalau belum pernah ada snapshot
// tersimpan utk bulan itu (kartu belum pernah dibuka bulan itu, atau bulan sebelum fitur
// ini ada -- 0 data lama utk dikalibrasi, wajar & bukan bug).
function getCashProjectionCalibration(month,year){
const snap=(D.cashProjSnapshots||[]).find(s=>s&&s.month===month&&s.year===year);
if(!snap)return{available:false,month,year};
const txM=(D.transactions||[]).filter(t=>t&&t.hitungKas!==false&&!(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))&&_cpInMonth(t.date,year,month));
// T-A: pencairan laba klien bulan itu = income pribadi (konsisten dgn saldoKasSekarang basis pribadi). Bukan 'gaji'.
const incRealized=txM.filter(t=>t.type==='income').reduce((s,t)=>s+(t.amount||0),0)+((typeof pencairanKlienBulanSafe==='function')?pencairanKlienBulanSafe(year+'-'+String(month+1).padStart(2,'0')):0);
const expRealized=txM.filter(t=>t.type==='expense').reduce((s,t)=>s+(t.amount||0),0);
const realisasiKas=incRealized-expRealized;
const selisih=realisasiKas-snap.proyeksiKas;
// pctError: null kalau proyeksi persis 0 (div-by-zero, jarang tapi mungkin) -- caller
// harus guard null sebelum ditampilkan sbg persentase.
const pctError=(snap.proyeksiKas!==0)?(selisih/Math.abs(snap.proyeksiKas)):null;
// verdict: 'optimis' = proyeksi lebih tinggi dari realisasi (kas riil ternyata lebih
// kecil dari yang diproyeksikan), 'pesimis' = sebaliknya (realisasi lebih baik dari
// proyeksi), 'akurat' = selisih persis 0 (jarang, tapi valid).
const verdict=selisih<0?'optimis':(selisih>0?'pesimis':'akurat');
return{
available:true,month,year,
proyeksiKas:snap.proyeksiKas,realisasiKas,selisih,pctError,verdict,
snapshotRecordedAt:snap.recordedAt,
};
}

// getCashProjectionCalibrationSummary(monthsBack) — agregat kalibrasi BEBERAPA bulan lalu
// (default 6, HANYA bulan yang sudah lewat -- bulan berjalan/masa depan SENGAJA dilewati,
// realisasinya belum final). Fungsi murni. Mengembalikan {available,history,avgPctError,
// avgAbsPctError,biasVerdict} -- biasVerdict rule-based SEDERHANA dari rata-rata pctError (>+5% = cenderung
// pesimis/under-estimate, <-5% = cenderung optimis/over-estimate, di antaranya = "cukup akurat"),
// AMBANG 5% dipilih sederhana (bukan uji statistik formal) sekadar sinyal kasar spy user tidak
// harus baca tabel angka satu-satu.
//
// avgAbsPctError (Sesi S726, carry-forward S725 "rentang optimis/pesimis") — rata-rata
// NILAI ABSOLUT pctError (beda dari avgPctError yang BERARAH/bisa saling meniadakan
// pesimis & optimis) -- dipakai sbg lebar band SIMETRIS di sekitar proyeksiKas (keputusan
// W: band simetris, bukan digeser bias arah / bukan min-max). 100% REUSE `withPct` yang
// sudah dihitung utk avgPctError, 0 query data baru.
function getCashProjectionCalibrationSummary(monthsBack){
const now=new Date();
const y=now.getFullYear();
const m=now.getMonth();
const n=(monthsBack>0)?monthsBack:6;
const history=[];
for(let i=n;i>=1;i--){
let tm=m-i,ty=y;
while(tm<0){tm+=12;ty-=1;}
const c=getCashProjectionCalibration(tm,ty);
if(c.available)history.push(c);
}
if(!history.length)return{available:false,history:[]};
const withPct=history.filter(h=>h.pctError!=null);
const avgPctError=withPct.length?(withPct.reduce((s,h)=>s+h.pctError,0)/withPct.length):null;
const avgAbsPctError=withPct.length?(withPct.reduce((s,h)=>s+Math.abs(h.pctError),0)/withPct.length):null;
let biasVerdict='campur';
if(avgPctError!=null){
if(avgPctError>0.05)biasVerdict='pesimis';
else if(avgPctError<-0.05)biasVerdict='optimis';
else biasVerdict='akurat';
}
return{available:true,history,avgPctError,avgAbsPctError,biasVerdict};
}

// getAttendancePatternStats(limit) — Sesi "Proyeksi Pola Absen" (Keputusan #1 W: basis
// proyeksi = pola dari isi absen HISTORIS, bukan absen minggu berjalan yang masih bisa
// berubah). Sumber: D.gajiMingguanHistory (diisi confirmWeeklyReset(), lihat
// modules/business/reset-gaji-mingguan.js — {weekStart,weekEnd,total,count,resetDate,
// incomeSaved}, max 26 entri tersimpan). Fungsi murni, 0 baca DOM.
//
// limit (opsional, default 10) — jumlah minggu TERCATAT terakhir yang dipakai (bukan 10
// minggu kalender terakhir — kalau user pernah skip reset beberapa minggu, yang dipakai
// tetap 10 ENTRI terakhir yang ada di riwayat, sesuai kata "tercatat" di keputusan W).
// Array.push() di confirmWeeklyReset() -> urutan array = kronologis, entri TERBARU ada di
// AKHIR array, jadi slice(-limit) sudah benar ambil yang terbaru.
//
// avgGajiPerHari dihitung WEIGHTED (totalGaji/totalHariKerja dari seluruh minggu yang
// dipakai), BUKAN rata-rata dari rata-rata per-minggu — supaya minggu dengan hari kerja
// lebih banyak proporsional lebih berpengaruh ke estimasi gaji/hari (lebih akurat drpd
// average-of-averages kalau jumlah hari kerja antar minggu tidak rata).
// avgHariKerjaPerMinggu dihitung SIMPLE (totalHariKerja/jumlah minggu) — termasuk minggu
// dgn count:0 (minggu libur/absen kosong TETAP bagian dari pola nyata, sengaja tidak
// di-exclude spy pola tidak over-estimate).
//
// hasEnoughData:false kalau riwayat kosong ATAU totalHariKerja:0 di seluruh minggu yang
// dipakai (avgGajiPerHari tidak bisa dihitung, div-by-zero digguard jadi 0) — caller
// (getPolaAbsenProjection()/kartu UI) WAJIB cek flag ini sebelum menampilkan proyeksi
// sbg angka pasti (proyeksi pola absen tidak masuk akal tanpa riwayat gaji/hari).
// ==== Proyeksi Multi-Bulan & Notifikasi Proaktif Defisit (carry-forward S723) ====
// getCashProjectionForecast(monthsAhead,opts) — proyeksi KE DEPAN beberapa bulan
// (beda arah dari getCashProjectionTrend() di atas, yang MUNDUR & hitung ulang bulan
// yang SUDAH lewat dari data yang SUDAH ada). Bulan depan belum py D.transactions/
// D.workDays sama sekali, jadi proyeksiGaji tidak bisa reuse recordedGaji/
// pendingGajiEstimate (keduanya pasti 0) -- forecast ini BARU dipindah ke fungsi
// terpisah (bukan menambah cabang di getMonthlyCashProjection()) supaya fungsi itu
// tetap murni "bulan tertentu, apa adanya" (0 perubahan perilaku ke fungsi yang
// sudah ada & sudah dites, konsisten acceptance criteria #4 P1).
//
// Sumber estimasi gaji bulan ke-2 dst: 100% REUSE getAttendancePatternStats() (avg
// gaji/hari & hari-kerja/minggu dari D.gajiMingguanHistory) -- SAMA PERSIS basis yang
// dipakai getPolaAbsenProjection() utk sisa hari bulan berjalan, di sini diperpanjang
// ke SATU BULAN PENUH (dailyWorkRate x jumlah hari kalender bulan itu). 0 sumber data
// baru, 0 pola statistik baru -- cuma jendela hari yang beda (1 bulan penuh, bukan
// cuma sisa hari bulan berjalan).
//
// Bulan pertama (i=0, bulan target/berjalan) SENGAJA TETAP pakai proyeksiGaji APA
// ADANYA dari getMonthlyCashProjection() (recordedGaji+pendingGajiEstimate) -- itu
// sebagian/seluruhnya SUDAH data nyata bulan itu, lebih akurat drpd pattern generik.
// gajiSource:'aktual' vs 'pola' dikembalikan per-bulan supaya presenter bisa
// membedakan mana proyeksi yang masih berbasis data nyata vs murni estimasi.
//
// sisaKewajiban/kirimanEstimate bulan depan TETAP dihitung PERSIS
// getMonthlyCashProjection() (getBillOccurrencesInMonth() aman dipanggil MAJU krn
// murni kalkulasi kalender dari b.nextDue+freq, bukan histori transaksi -- pola
// SUDAH dipakai begini di kartu Tagihan existing utk preview bulan depan, 0 kode
// kalender baru di sini).
//
// proyeksiSaldoKumulatif — running balance (saldoKasSekarang + akumulasi proyeksiKas
// tiap bulan berjalan), BUKAN proyeksiSaldoAkhirBulan per-bulan berdiri sendiri (yang
// itu cuma saldo SEKARANG + delta bulan ITU SAJA, salah kalau dipakai utk bulan ke-2
// dst -- defisit bulan ke-1 harus ikut mengurangi starting point bulan ke-2). null
// selama totalSaldoAkun() belum tersedia (pola guard sama persis
// saldoKasSekarang/proyeksiSaldoAkhirBulan di getMonthlyCashProjection()).
//
// hasEnoughData:false (dari pattern) -> proyeksiGaji bulan ke-2 dst di-set 0 (BUKAN
// disembunyikan/di-null-kan) -- defisit besar "palsu" yang muncul akibat ini SENGAJA
// dibiarkan tampak drpd diam2 pakai angka reka-reka tanpa dasar riwayat. Presenter
// WAJIB tampilkan flag hasEnoughData ini.
//
// ==== Sesi S725 (carry-forward S724, 3 dari 6 saran "proyeksi lebih informatif") ====
// confidence ('tinggi'/'sedang'/'rendah') & additionalWorkDaysNeeded (null|number)
// ditambahkan per entri months[] -- lihat komentar inline di masing-masing di bawah
// (dekat perhitungannya) buat detail. Keduanya 100% REUSE data yang sudah dihitung
// di loop ini (gajiSource/jarak-i utk confidence, pattern.avgGajiPerHari+proyeksiKas
// utk additionalWorkDaysNeeded) -- 0 sumber data baru, 0 pemanggilan fungsi lain.
//
// ==== Sesi S726 (carry-forward S725, item "rentang optimis/pesimis") ====
// rangeLow/rangeHigh (null|number) ditambahkan per entri months[] -- band simetris
// dari avgAbsPctError kalibrasi (getCashProjectionCalibrationSummary(), keputusan W:
// simetris, bukan digeser bias arah). Lihat komentar inline di dekat perhitungannya.
function getCashProjectionForecast(monthsAhead,opts){
const now=new Date();
const y0=now.getFullYear();
const m0=now.getMonth();
const n=(monthsAhead>0)?monthsAhead:3;
const cfg=opts||{};
const includeKiriman=cfg.includeKiriman!==false;
const pattern=getAttendancePatternStats(cfg.polaAbsenWeeks);
const dailyWorkRate=pattern.avgHariKerjaPerMinggu/7;
const calibSummary=getCashProjectionCalibrationSummary(cfg.calibrationMonthsBack);
const months=[];
let saldoRunning=null;
for(let i=0;i<n;i++){
let tm=m0+i,ty=y0;
while(tm>=12){tm-=12;ty+=1;}
const baseline=getMonthlyCashProjection(tm,ty,opts);
let proyeksiGaji,gajiSource;
if(i===0){
proyeksiGaji=baseline.proyeksiGaji;gajiSource='aktual';
}else{
const daysInMonth=new Date(ty,tm+1,0).getDate();
proyeksiGaji=pattern.hasEnoughData?(dailyWorkRate*daysInMonth*pattern.avgGajiPerHari):0;
gajiSource='pola';
}
const proyeksiKas=proyeksiGaji-baseline.sisaKewajiban-(includeKiriman?baseline.kirimanEstimate:0);
if(i===0)saldoRunning=baseline.saldoKasSekarang;
if(saldoRunning!=null)saldoRunning=saldoRunning+proyeksiKas;
// confidence — SEKEDAR label jarak-dari-sekarang, 0 statistik baru (bukan interval
// kepercayaan matematis, cuma penanda "makin jauh makin bergantung pola generik"
// biar user kalibrasi ekspektasi per baris tanpa baca gajiSource+jarak bulan
// sendiri). i===0 (gajiSource:'aktual', data nyata bulan berjalan) -> 'tinggi'.
// i===1 (bulan depan pertama full-pola) -> 'sedang'. i>=2 -> 'rendah'.
const confidence=i===0?'tinggi':(i===1?'sedang':'rendah');
// additionalWorkDaysNeeded — hari kerja EKSTRA (di atas pola rata-rata yang sudah
// terhitung di proyeksiGaji) yang kira-kira dibutuhkan buat nutup defisit bulan itu,
// 100% REUSE pattern.avgGajiPerHari (SAMA basis dgn proyeksiGaji itu sendiri, 0
// sumber data baru). null kalau tidak defisit (proyeksiKas>=0) ATAU
// avgGajiPerHari<=0 (div-by-zero guard, sama pola hasEnoughData di atas) -- angka
// ini SEKEDAR estimasi kasar linier (hari kerja tambahan x avgGajiPerHari = nutup
// gap), BUKAN jaminan (hari tambahan itu sendiri mungkin tidak tersedia tergantung
// jadwal toko).
const additionalWorkDaysNeeded=(proyeksiKas<0&&pattern.avgGajiPerHari>0)?Math.ceil((-proyeksiKas)/pattern.avgGajiPerHari):null;
// rangeLow/rangeHigh (Sesi S726, carry-forward S725 "rentang optimis/pesimis",
// Keputusan W: band SIMETRIS dari avgAbsPctError kalibrasi -- BUKAN digeser bias
// arah, BUKAN min/max historis). 100% REUSE getCashProjectionCalibrationSummary()
// (avgAbsPctError, lihat komentar di fungsi itu) -- 0 statistik baru dihitung di
// sini, cuma diterapkan sbg lebar band ± di sekitar proyeksiKas titik tengah.
// null/null kalau kalibrasi belum tersedia (riwayat snapshot kosong/kurang) ATAU
// avgAbsPctError null (semua snapshot lama proyeksiKas:0, div-by-zero guard sudah
// di getCashProjectionCalibration()) -- presenter WAJIB cek null sebelum tampil.
const rangeLow=(calibSummary.available&&calibSummary.avgAbsPctError!=null)?(proyeksiKas-Math.abs(proyeksiKas*calibSummary.avgAbsPctError)):null;
const rangeHigh=(calibSummary.available&&calibSummary.avgAbsPctError!=null)?(proyeksiKas+Math.abs(proyeksiKas*calibSummary.avgAbsPctError)):null;
months.push({
month:tm,year:ty,
proyeksiGaji,gajiSource,confidence,
sisaKewajiban:baseline.sisaKewajiban,
kirimanEstimate:baseline.kirimanEstimate,includeKiriman,
proyeksiKas,additionalWorkDaysNeeded,rangeLow,rangeHigh,
proyeksiSaldoKumulatif:saldoRunning,
});
}
return{
available:true,months,
hasEnoughData:pattern.hasEnoughData,
firstDeficitMonth:months.find(o=>o.proyeksiKas<0)||null,
firstNegativeSaldoMonth:months.find(o=>o.proyeksiSaldoKumulatif!=null&&o.proyeksiSaldoKumulatif<0)||null,
};
}

// getCashProjectionDeficitAlert(opts) — sinyal defisit proaktif (carry-forward S723,
// item "notifikasi proaktif defisit"). Fungsi murni, 0 baca DOM/localStorage/
// Notification di sini (itu urusan lapisan bridge, lihat modules/finance/deficit-
// notif-bridge.js, pola SAMA PERSIS VehicleNotifBridge/FuelNotifBridge di modules/
// vehicle/*) -- 100% REUSE getCashProjectionForecast() di atas, 0 rumus baru.
//
// alertMonthsAhead (opsional, default 3) -- HANYA memindai N bulan pertama forecast
// (bulan berjalan + N-1 bulan ke depan). Proyeksi makin jauh makin bergantung pada
// pattern generik (gajiSource:'pola'), memberi peringatan utk bulan yg sangat jauh
// berisiko menyesatkan drpd membantu.
//
// Prioritas trigger: proyeksiSaldoKumulatif<0 (saldo kas BENERAN diproyeksikan minus,
// bukan cuma delta bulan itu negatif -- user lebih perlu tau kalau UANGNYA BENERAN
// AKAN HABIS) diperiksa DULU, baru fallback ke proyeksiKas<0 murni (delta bulan itu
// defisit tapi masih ketutup saldo/tabungan -- tetap layak diingatkan, cuma prioritas
// lebih rendah drpd saldo beneran minus).
function getCashProjectionDeficitAlert(opts){
const cfg=opts||{};
const monthsAhead=(cfg.alertMonthsAhead>0)?cfg.alertMonthsAhead:3;
const forecast=getCashProjectionForecast(monthsAhead,opts);
const scanned=forecast.months.slice(0,monthsAhead);
const saldoMinus=scanned.find(o=>o.proyeksiSaldoKumulatif!=null&&o.proyeksiSaldoKumulatif<0);
if(saldoMinus)return{
available:true,type:'saldo',
month:saldoMinus.month,year:saldoMinus.year,amount:saldoMinus.proyeksiSaldoKumulatif,
hasEnoughData:forecast.hasEnoughData,
};
const kasMinus=scanned.find(o=>o.proyeksiKas<0);
if(kasMinus)return{
available:true,type:'kas',
month:kasMinus.month,year:kasMinus.year,amount:kasMinus.proyeksiKas,
hasEnoughData:forecast.hasEnoughData,
};
return{available:false};
}

function getAttendancePatternStats(limit){
const n=(limit>0?limit:10);
const history=Array.isArray(D.gajiMingguanHistory)?D.gajiMingguanHistory:[];
const recent=history.slice(-n);
const weeksUsed=recent.length;
const totalHariKerja=recent.reduce((s,w)=>s+(w&&w.count||0),0);
const totalGaji=recent.reduce((s,w)=>s+(w&&w.total||0),0);
const avgHariKerjaPerMinggu=weeksUsed>0?totalHariKerja/weeksUsed:0;
const avgGajiPerHari=totalHariKerja>0?totalGaji/totalHariKerja:0;
return{
weeksUsed,totalHariKerja,totalGaji,
avgHariKerjaPerMinggu,avgGajiPerHari,
hasEnoughData:weeksUsed>0&&totalHariKerja>0,
};
}

// getPolaAbsenProjection(month,year,opts) — Sesi "Proyeksi Pola Absen" (Keputusan #2 W:
// muncul di kartu "Proyeksi Kas Bulan Ini" di Beranda, jawab 2 pertanyaan: (a) kalau sisa
// hari MINGGU ini pola absen berlanjut seperti biasa, target Kiriman Mingguan tercapai
// atau kurang, (b) kalau sisa hari BULAN ini pola absen berlanjut, proyeksi kas akhir
// bulan plus atau minus). Presenter READ-ONLY di atas getAttendancePatternStats() +
// getMonthlyCashProjection() — 0 rumus baru di 2 fungsi itu, murni fungsi ke-3 yang
// menggabungkan keduanya dgn proyeksi hari tersisa.
//
// Model proyeksi (disengaja sederhana, "linier" dari pola historis — bukan prediksi
// per-hari-kalender mana yang bakal masuk kerja): dailyWorkRate = avgHariKerjaPerMinggu/7
// (rata-rata hari kerja per HARI KALENDER, bukan per hari kerja), dikali sisa hari
// kalender (minggu/bulan) buat estimasi TAMBAHAN hari kerja & gaji ke depan. Ini SAMA
// filosofi dgn kirimanEstimate di getMonthlyCashProjection() (kirimanPerMinggu x
// weeksInMonth) — proyeksi rata-rata, bukan simulasi kalender kerja hari-per-hari.
//
// Minggu berjalan pakai getWeekRange() (modules/business/reset-gaji-mingguan.js, definisi
// Minggu-Sabtu, SAMA PERSIS dipakai confirmWeeklyReset()) — file itu dimuat scripts/
// build.js jauh lebih awal dari file ini (GROUP_B, lihat catatan di atas), aman dipanggil
// langsung. D.workDays minggu berjalan (belum di-reset) dipakai sbg hari kerja "sudah
// terjadi" minggu ini (SAMA sumber dgn pendingGajiEstimate di getMonthlyCashProjection(),
// TAPI dihitung ulang di sini per-minggu bukan per-bulan — 0 pembacaan D.workDays baru,
// cuma jendela filter beda).
//
// Bulan target (month/year/opts) DIOPER APA ADANYA ke getMonthlyCashProjection() (proyeksi
// kas baseline bulan itu, termasuk gaji tercatat+pending & kewajiban — SAMA PERSIS kartu
// Proyeksi Kas Bulan Ini yang sudah ada), proyeksi tambahan pola absen HANYA ditambahkan
// kalau bulan target = bulan berjalan sungguhan (isCurrentMonth) — proyeksi "sisa hari
// bulan ini" tidak masuk akal utk bulan lain (mis. bulan yang sudah lewat/akan datang),
// jadi remainingDaysInMonth otomatis 0 & proyeksiKasPolaAbsen == proyeksiKasBaseline utk
// kasus itu (aman, tidak salah tampil).
// opts.polaAbsenWeeks (S/UI-limit-minggu, OPSIONAL, backward-compat -- tidak
// dikirim/null = SAMA PERSIS perilaku sebelum field ini ada, default 10 dari
// getAttendancePatternStats() sendiri) -- override jumlah minggu TERCATAT terakhir
// yang dipakai basis pola (REUSE CashflowProjSettings.polaAbsenWeeks, field lain di
// opts yang tidak dikenal fungsi ini, mis. billWindowMode, tetap diteruskan apa
// adanya ke getMonthlyCashProjection() di bawah tanpa terpengaruh).
function getPolaAbsenProjection(month,year,opts){
const cfg=opts||{};
const now=new Date();
const y=(year!=null?year:now.getFullYear());
const m=(month!=null?month:now.getMonth());
const isCurrentMonth=(y===now.getFullYear()&&m===now.getMonth());
const pattern=getAttendancePatternStats(cfg.polaAbsenWeeks);
const dailyWorkRate=pattern.avgHariKerjaPerMinggu/7;

// (a) Minggu berjalan -> target Kiriman Mingguan
const weekRange=(typeof getWeekRange==='function')?getWeekRange(now):{start:now,end:now};
const currentWeekWorkDays=(D.workDays||[]).filter(w=>{
const d=_cpLocalDate(w&&w.date);
return !isNaN(d.getTime())&&d>=weekRange.start&&d<=weekRange.end;
});
const currentWeekHariKerja=currentWeekWorkDays.length;
const currentWeekGaji=currentWeekWorkDays.reduce((s,w)=>s+(w.total||0),0);
const remainingDaysInWeek=6-now.getDay(); // hari SETELAH hari ini s/d Sabtu (Minggu-Sabtu, getWeekRange())
const projectedAdditionalHariKerjaMinggu=dailyWorkRate*remainingDaysInWeek;
const projectedAdditionalGajiMinggu=projectedAdditionalHariKerjaMinggu*pattern.avgGajiPerHari;
const projectedGajiMingguIni=currentWeekGaji+projectedAdditionalGajiMinggu;
const kirimanTarget=(D.profile&&D.profile.kiriman)||0;
const weeklyGap=projectedGajiMingguIni-kirimanTarget;
const weeklyVerdict=weeklyGap>=0?'tercapai':'kurang';

// (b) Bulan berjalan -> proyeksi kas akhir bulan
const remainingDaysInMonth=isCurrentMonth?(new Date(y,m+1,0).getDate()-now.getDate()):0;
const projectedAdditionalHariKerjaBulan=dailyWorkRate*remainingDaysInMonth;
const projectedAdditionalGajiBulan=projectedAdditionalHariKerjaBulan*pattern.avgGajiPerHari;
const baseline=(typeof getMonthlyCashProjection==='function')?getMonthlyCashProjection(m,y,opts):null;
const proyeksiKasBaseline=baseline?baseline.proyeksiKas:0;
const proyeksiKasPolaAbsen=proyeksiKasBaseline+projectedAdditionalGajiBulan;
const monthlyVerdict=proyeksiKasPolaAbsen>=0?'plus':'minus';

return{
month:m,year:y,isCurrentMonth,
pattern,
currentWeekHariKerja,currentWeekGaji,
remainingDaysInWeek,projectedAdditionalHariKerjaMinggu,projectedAdditionalGajiMinggu,
projectedGajiMingguIni,kirimanTarget,weeklyGap,weeklyVerdict,
remainingDaysInMonth,projectedAdditionalHariKerjaBulan,projectedAdditionalGajiBulan,
proyeksiKasBaseline,proyeksiKasPolaAbsen,monthlyVerdict,
hasEnoughData:pattern.hasEnoughData,
};
}

// getCashProjection30Hari(opts) — Proyeksi saldo ROLLING 30 hari ke depan (hari ini s.d. hari ke-30).
// Acuan tunggal proyeksi saldo di kartu "Proyeksi Kas" (menggantikan rumus rata-rata riwayat
// computeCashflowForecast() utk tampilan kartu; fungsi lama TIDAK diubah).
// Komponen (semua dari data yang SUDAH ADA, 0 field baru):
//  1) Gaji MINGGUAN: tiap hari SABTU dlm jendela = 1 gajian (sama dgn definisi minggu di
//     _cpWeekSaturday/_cpWeeksInMonth). Minggu yg absensinya belum di-reset = nominal pending
//     (D.workDays, mengikuti tipeGaji). Minggu tanpa data = estimasi: mingguanTetap -> gajiPokokMingguan;
//     lainnya -> rata-rata D.gajiMingguanHistory (4 minggu terakhir), cadangan: rata-rata gaji tercatat 8 minggu.
//     bulananTetap -> gajiBulananTetap pada gajiBulananTanggal (kalau belum tercatat bulan itu).
//     Minggu yg gajinya SUDAH tercatat sebagai transaksi tidak dihitung lagi (sudah ada di saldo).
//  2) Jatah mingguan istri = D.profile.kiriman (setting "Kiriman Mingguan") tiap Sabtu; minggu berjalan
//     dilewati kalau transaksi kiriman minggu ini sudah tercatat.
//  3) Tagihan: SEMUA kemunculan D.bills dlm jendela (termasuk tagihan rutin tgl 1 & 5) lewat
//     getBillOccurrencesInRange(). Subtotal tgl 1 & 5 dikembalikan terpisah.
//  4) Akhir bulan: saldo di akhir bulan berjalan dikurangi CADANGAN tagihan rutin tgl 1 & 5 bulan depan
//     (gaji Sabtu awal bulan depan sengaja TIDAK dihitung = konservatif).
// Fungsi murni baca-saja, tidak menulis ke D.
function getCashProjection30Hari(opts){
const cfg=opts||{};
const days=(cfg.days>0)?Math.round(cfg.days):30;
const includeKiriman=cfg.includeKiriman!==false;
const includePendingGaji=cfg.includePendingGaji!==false;
const now=cfg.now?new Date(cfg.now):new Date();
const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
const end=new Date(start);end.setDate(end.getDate()+days-1);end.setHours(23,59,59,999);
const eom=new Date(start.getFullYear(),start.getMonth()+1,0);eom.setHours(23,59,59,999);
const iso=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const startIso=iso(start);
const prof=D.profile||{};
const tipe=prof.tipeGaji;
const txs=D.transactions||[];
const gajiTx=txs.filter(t=>isGajiTransaction(t));
const sumGajiBetween=(a,b)=>{const ai=iso(a),bi=iso(b);return gajiTx.reduce((s,t)=>{const di=String(t.date||'').slice(0,10);return (di>=ai&&di<=bi)?s+(t.amount||0):s;},0);};
const _satOf=(dateStr)=>{const d=_cpLocalDate(dateStr);const sat=new Date(d);sat.setDate(d.getDate()+(6-d.getDay()));sat.setHours(0,0,0,0);return sat;};
const weekStartOf=(sat)=>{const w=new Date(sat);w.setDate(w.getDate()-6);w.setHours(0,0,0,0);return w;};

// pending absensi per minggu (kunci = Sabtu), sama aturan dgn getMonthlyCashProjection()
const pendingByWeek={};
if(tipe!=='bulananTetap'){
const isMT=tipe==='mingguanTetap';
const agg={};
(D.workDays||[]).forEach(w=>{const sat=_satOf(w.date);if(isNaN(sat.getTime()))return;const k=sat.toDateString();if(!agg[k])agg[k]={sat,total:0,extra:0};agg[k].total+=(w.total||0);agg[k].extra+=(w.lembur||0)+(w.tambahan||0)-(w.potongan||0);});
Object.values(agg).forEach(wk=>{pendingByWeek[wk.sat.toDateString()]={sat:wk.sat,amount:isMT?Math.max(0,(prof.gajiPokokMingguan||0)+wk.extra):wk.total};});
}
// estimasi minggu tanpa data
let weeklyEstimate=0,estimateSource='tidak ada data';
if(tipe==='mingguanTetap'&&(prof.gajiPokokMingguan||0)>0){weeklyEstimate=prof.gajiPokokMingguan;estimateSource='gaji pokok mingguan';}
else if(tipe!=='bulananTetap'){
const hist=(Array.isArray(D.gajiMingguanHistory)?D.gajiMingguanHistory:[]).slice(-4).filter(h=>h&&h.total>0);
if(hist.length){weeklyEstimate=hist.reduce((s,h)=>s+h.total,0)/hist.length;estimateSource='rata-rata '+hist.length+' gajian terakhir';}
else{const from8=new Date(start);from8.setDate(from8.getDate()-56);const tot=sumGajiBetween(from8,new Date(start.getTime()-1));if(tot>0){weeklyEstimate=tot/8;estimateSource='rata-rata gaji tercatat 8 minggu';}}
}

const events=[];
const saturdays=[];
for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){if(d.getDay()===6)saturdays.push(new Date(d));}
// minggu lalu yg absensinya belum di-reset = gaji tertunda, cair hari ini
Object.values(pendingByWeek).forEach(p=>{if(p.sat<start&&p.amount>0&&includePendingGaji)events.push({date:new Date(start),type:'gaji',label:'Gaji minggu lalu (belum di-reset)',amount:p.amount,source:'pending',lalu:true});});
saturdays.forEach(sat=>{
const pend=pendingByWeek[sat.toDateString()];
const recorded=sumGajiBetween(weekStartOf(sat),sat);
if(pend&&pend.amount>0){if(includePendingGaji&&recorded<=0)events.push({date:new Date(sat),type:'gaji',label:'Gaji mingguan (absensi berjalan)',amount:pend.amount,source:'pending'});}
else if(recorded<=0&&weeklyEstimate>0)events.push({date:new Date(sat),type:'gaji',label:'Gaji mingguan (estimasi)',amount:weeklyEstimate,source:'estimasi'});
});
if(tipe==='bulananTetap'&&(prof.gajiBulananTetap||0)>0){
const tgl=Math.max(1,Math.min(31,parseInt(prof.gajiBulananTanggal,10)||1));
for(let k=0;k<=Math.ceil(days/28)+1;k++){
const y=start.getFullYear(),m=start.getMonth()+k;
const last=new Date(y,m+1,0).getDate();
const gd=new Date(y,m,Math.min(tgl,last));
if(gd<start||gd>end)continue;
const ms=new Date(gd.getFullYear(),gd.getMonth(),1),me=new Date(gd.getFullYear(),gd.getMonth()+1,0);
if(sumGajiBetween(ms,me)>0)continue;
events.push({date:gd,type:'gaji',label:'Gaji bulanan tetap',amount:prof.gajiBulananTetap,source:'estimasi'});
}
}
// Skenario "bagaimana kalau" (S3111), opsional & hanya memengaruhi gaji MASA DEPAN (gaji minggu lalu yg sudah dikerjakan tidak diubah):
//  cfg.gajiFactor (0..1+, default 1) = pengali nominal gaji; cfg.skipGajiWeeks = N gajian mingguan terdekat dianggap tidak ada (abaikan utk bulananTetap).
const gajiFactor=(typeof cfg.gajiFactor==='number'&&cfg.gajiFactor>=0)?cfg.gajiFactor:1;
if(gajiFactor!==1)events.forEach(e=>{if(e.type==='gaji'&&!e.lalu)e.amount=e.amount*gajiFactor;});
const skipN=(tipe!=='bulananTetap')?Math.max(0,Math.round(Number(cfg.skipGajiWeeks)||0)):0;
if(skipN>0){events.filter(e=>e.type==='gaji'&&!e.lalu).sort((a,b)=>a.date-b.date).slice(0,skipN).forEach(e=>{const ix=events.indexOf(e);if(ix>=0)events.splice(ix,1);});}
// jatah mingguan istri
const kirimanPerMinggu=prof.kiriman||0;
let kirimanSudahMingguIni=false;
{const sat0=new Date(start);sat0.setDate(sat0.getDate()+(6-start.getDay()));const ws=iso(weekStartOf(sat0)),we=iso(sat0);
kirimanSudahMingguIni=txs.some(t=>t&&t.type==='expense'&&t.hitungKas!==false&&/kiriman/i.test((t.category||'')+' '+(t.subcategory||'')+' '+(t.note||''))&&String(t.date||'').slice(0,10)>=ws&&String(t.date||'').slice(0,10)<=we);}
if(includeKiriman&&kirimanPerMinggu>0){
saturdays.forEach((sat,i)=>{if(i===0&&kirimanSudahMingguIni&&sat.getTime()-start.getTime()<7*86400000)return;events.push({date:new Date(sat),type:'kiriman',label:'Jatah mingguan istri',amount:-kirimanPerMinggu});});
}
// tagihan
const tagihanItems=[];
for(const b of (D.bills||[])){
const occ=(typeof getBillOccurrencesInRange==='function')?getBillOccurrencesInRange(b,start,end):[];
occ.forEach(o=>{const amt=b.amount||0;if(amt>0){const it={date:new Date(o),type:'tagihan',label:b.name||'(tagihan tanpa nama)',amount:-amt,awalBulan:(o.getDate()===1||o.getDate()===5)};events.push(it);tagihanItems.push(it);}});
}
const titipan=(D.debts||[]).filter(d=>d&&!d.lunas&&d.autoTitipanOwnerId&&!d.billId&&(d.cicilanBulanan||0)<=0);
titipan.forEach(d=>{if((d.nilai||0)>0){const it={date:new Date(start),type:'tagihan',label:d.name||'Pinjam Dana Titipan',amount:-d.nilai,awalBulan:false};events.push(it);tagihanItems.push(it);}});

// Skenario pengeluaran tak terduga (S3114): cfg.pengeluaranTakTerduga = nominal Rp sekali keluar di hari pertama jendela (konservatif).
// Nilai bukan angka / <=0 diabaikan. Hanya ada di hasil simulasi; tidak menulis ke D.
const takTerduga=(typeof cfg.pengeluaranTakTerduga==='number'&&isFinite(cfg.pengeluaranTakTerduga)&&cfg.pengeluaranTakTerduga>0)?Math.round(cfg.pengeluaranTakTerduga):0;
if(takTerduga>0)events.push({date:new Date(start),type:'darurat',label:'Pengeluaran tak terduga',amount:-takTerduga});
const saldoFisik=(typeof totalSaldoAkun==='function')?totalSaldoAkun():null;
const saldoNow=(typeof saldoPribadiSafe==='function')?saldoPribadiSafe():saldoFisik;
// tagihan yg sudah dibayar tapi bertanggal masa depan (belum memotong saldo aktual) -- pola sama dgn getMonthlyCashProjection()
const linked=(typeof linkedAssetAccountIds==='function')?linkedAssetAccountIds():new Set();
const counted=new Set((D.accounts||[]).filter(a=>a&&a.includeInBalance!==false&&!linked.has(String(a.id))&&(typeof isAccOwnershipSelf!=='function'||isAccOwnershipSelf(a))).map(a=>String(a.id)));
const paidFuture=(upTo)=>{const ui=iso(upTo);return txs.filter(t=>t&&t.type==='expense'&&t.billLinkId!=null&&t.hitungKas!==false&&counted.has(String(t.accountId))&&/^\d{4}-\d{2}-\d{2}/.test(String(t.date||''))&&String(t.date).slice(0,10)>startIso&&String(t.date).slice(0,10)<=ui).reduce((s,t)=>s+(t.amount||0),0);};
events.sort((a,b)=>a.date-b.date);
const sum=(type,upTo)=>events.filter(e=>e.type===type&&(!upTo||e.date<=upTo)).reduce((s,e)=>s+e.amount,0);
const totalGaji=sum('gaji'),totalKiriman=-sum('kiriman'),totalTagihan=-sum('tagihan'),totalDarurat=(-sum('darurat'))||0;
const tagihanAwalBulan=tagihanItems.filter(i=>i.awalBulan).reduce((s,i)=>s-i.amount,0);
const paidFutureWindow=paidFuture(end);
const net=totalGaji-totalKiriman-totalTagihan-totalDarurat;
const saldoProyeksi=(saldoNow!=null)?(saldoNow+net-paidFutureWindow):null;
// saldo terendah sepanjang jendela
let run=(saldoNow!=null)?saldoNow-paidFutureWindow:null,lowest=run,lowestDate=null;
if(run!=null){events.forEach(e=>{run+=e.amount;if(run<lowest){lowest=run;lowestDate=e.date;}});}
// akhir bulan + cadangan tagihan rutin tgl 1 & 5 bulan depan
const nmStart=new Date(start.getFullYear(),start.getMonth()+1,1);
const nmEnd=new Date(start.getFullYear(),start.getMonth()+2,0);nmEnd.setHours(23,59,59,999);
const cadanganItems=[];
for(const b of (D.bills||[])){
const occ=(typeof getBillOccurrencesInRange==='function')?getBillOccurrencesInRange(b,nmStart,nmEnd):[];
occ.forEach(o=>{if((o.getDate()===1||o.getDate()===5)&&(b.amount||0)>0)cadanganItems.push({name:b.name||'(tagihan tanpa nama)',date:new Date(o),amount:b.amount||0});});
}
const cadangan=cadanganItems.reduce((s,i)=>s+i.amount,0);
const eomEff=eom<end?eom:end;
const saldoAkhirBulan=(saldoNow!=null)?(saldoNow+sum('gaji',eomEff)+sum('kiriman',eomEff)+sum('tagihan',eomEff)+sum('darurat',eomEff)-paidFuture(eomEff)):null;
const sisaSetelahCadangan=(saldoAkhirBulan!=null)?(saldoAkhirBulan-cadangan):null;
return{
days,start,end,saldoNow,saldoFisik,
weeklyEstimate,estimateSource,saturdayCount:saturdays.length,
totalGaji,totalKiriman,kirimanPerMinggu,kirimanSudahMingguIni,totalTagihan,totalDarurat,tagihanAwalBulan,
paidFutureWindow,net,saldoProyeksi,lowest,lowestDate,
saldoAkhirBulan,cadangan,cadanganItems,sisaSetelahCadangan,
events,topTagihan:tagihanItems.slice().sort((a,b)=>a.amount-b.amount).slice(0,3).map(i=>({name:i.label,amount:-i.amount})),
};
}

// ---------------------------------------------------------------------------
// S3113 — getDanaMusiman(opts): berapa yang perlu disisihkan PER BULAN untuk tagihan TAHUNAN / SEKALI BAYAR
// yang jatuh tempo dalam `months` bulan ke depan (default 12). Fungsi murni baca-saja (tidak menulis ke D).
//  - Nominal dibagi jumlah bulan sampai jatuh tempo (minimal 1 bulan).
//  - Tagihan yang jatuh tempo dalam 30 hari pertama TIDAK dihitung (sudah masuk getCashProjection30Hari()).
//  - Tagihan bulanan/mingguan/cicilan tidak termasuk (sudah ada di proyeksi & cadangan tgl 1/5).
//  - Pajak kendaraan (vehicles[].pajakTahunanTgl / pajakLimaTahunTgl) hanya punya TANGGAL, tanpa nominal ->
//    masuk `tanpaNominal` (nominal tidak ditebak), kecuali sudah ada tagihan tahunan bernama pajak/stnk.
// ---------------------------------------------------------------------------
function getDanaMusiman(opts){
const cfg=opts||{};
const now=cfg.now?new Date(cfg.now):new Date();
const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
const horizon=(cfg.months>0)?Math.round(cfg.months):12;
const end=new Date(start.getFullYear(),start.getMonth()+horizon,start.getDate());end.setHours(23,59,59,999);
const from=new Date(start);from.setDate(from.getDate()+31);
const monthsUntil=(d)=>Math.max(1,Math.ceil((d.getTime()-start.getTime())/86400000/30.4375));
const items=[];
let adaPajakBill=false;
for(const b of (D.bills||[])){
if(!b||(b.freq!=='tahunan'&&b.freq!=='sekali'))continue;
if(/pajak|stnk/i.test(b.name||''))adaPajakBill=true;
const amt=Number(b.amount)||0;
if(!(amt>0))continue;
const occ=(typeof getBillOccurrencesInRange==='function')?getBillOccurrencesInRange(b,from,end):[];
if(!occ.length)continue;
const due=occ[0];const m=monthsUntil(due);
items.push({name:b.name||'(tagihan tanpa nama)',due,amount:amt,months:m,perBulan:amt/m,freq:b.freq});
}
items.sort((a,b)=>a.due-b.due);
const tanpaNominal=[];
// Pajak/uji kendaraan: tanggal di vehicles[].pajakTahunanTgl / pajakLimaTahunTgl / ujiKelayakanTgl, nominal di
// biayaTahunan / biayaLimaTahun / biayaUji (modal "Pajak & Uji Kelayakan"). Nominal >0 -> ikut dihitung (S3114);
// nominal kosong -> "belum ada nominal" (tidak ditebak). Dilewati bila sudah diikat ke Tagihan (taxLink) atau
// ada tagihan tahunan bernama pajak/stnk (supaya tidak dobel).
const linkKeys=new Set((D.bills||[]).filter(b=>b&&b.taxLink&&b.taxLink.key).map(b=>String(b.taxLink.key)));
// Tagihan bernama pajak/stnk menutup pajak kendaraan yang disebut namanya (kata pertama nama kendaraan); bila namanya
// tidak menyebut kendaraan mana pun, dianggap menutup semua (perilaku S3113). Tagihan untuk kendaraan lain tidak menutup.
const pajakBills=(D.bills||[]).filter(b=>b&&(b.freq==='tahunan'||b.freq==='sekali')&&/pajak|stnk/i.test(b.name||''));
const _kata1=(v)=>String(v.name||v.nama||'').trim().toLowerCase().split(/\s+/)[0]||'';
const _allKata=(D.vehicles||[]).map(x=>x?_kata1(x):'').filter(Boolean);
const pajakBillUntuk=(v)=>{const k=_kata1(v);return pajakBills.some(b=>{const nm=String(b.name||'').toLowerCase();if(k&&nm.indexOf(k)>=0)return true;return !_allKata.some(a=>nm.indexOf(a)>=0);});};
const VT=[['pajakTahunanTgl','biayaTahunan','pajak tahunan','tahunan',true],['pajakLimaTahunTgl','biayaLimaTahun','pajak 5 tahunan','limaTahun',true],['ujiKelayakanTgl','biayaUji','uji kelayakan','uji',false]];
(D.vehicles||[]).forEach(v=>{
if(!v)return;
const vName=(v.name||v.nama||'Kendaraan');
VT.forEach(([tk,bk,lbl,jenis,isPajak])=>{
if(!v[tk])return;
if(isPajak&&pajakBillUntuk(v))return;
if(linkKeys.has('vehtax:'+v.id+':'+jenis))return;
const d=_cpLocalDate(v[tk]);
if(isNaN(d.getTime())||d<from||d>end)return;
// pajak 5 tahunan yang tanggalnya sama dgn pajak tahunan tidak ditampilkan dobel
if(jenis==='limaTahun'&&v.pajakTahunanTgl===v.pajakLimaTahunTgl)return;
const biaya=Number(v[bk])||0;
if(biaya>0){const m=monthsUntil(d);items.push({name:lbl.charAt(0).toUpperCase()+lbl.slice(1)+' '+vName,due:d,amount:biaya,months:m,perBulan:biaya/m,freq:'kendaraan'});}
else tanpaNominal.push({name:vName,label:lbl,due:d});
});
});
tanpaNominal.sort((a,b)=>a.due-b.due);
// Polis asuransi tahunan (D.profile.polis, S3114): tanggal berakhir = jatuh tempo perpanjangan. Dilewati bila sudah ada
// tagihan yang namanya memuat nama polis (supaya tidak dobel). Premi bulanan tidak masuk (sudah rutin tiap bulan).
((D.profile&&Array.isArray(D.profile.polis))?D.profile.polis:[]).forEach(pl=>{
if(!pl||pl.freq!=='tahunan'||!(Number(pl.premi)>0)||!pl.berakhir)return;
const d=_cpLocalDate(pl.berakhir);
if(isNaN(d.getTime())||d<from||d>end)return;
const nm=String(pl.nama||'').trim().toLowerCase();
if(nm&&(D.bills||[]).some(b=>b&&String(b.name||'').toLowerCase().indexOf(nm)>=0))return;
const m=monthsUntil(d);
items.push({name:'Premi '+(pl.nama||'polis'),due:d,amount:Number(pl.premi),months:m,perBulan:Number(pl.premi)/m,freq:'polis'});
});
items.sort((a,b)=>a.due-b.due);
const perBulan=items.reduce((s,i)=>s+i.perBulan,0);
const total=items.reduce((s,i)=>s+i.amount,0);
return{months:horizon,start,end,items,perBulan,total,tanpaNominal,adaPajakBill};
}

// ---------------------------------------------------------------------------
// S3113 — getIncomeStability(opts): seberapa stabil penghasilan bulanan (6 bulan KALENDER PENUH terakhir,
// bulan berjalan tidak ikut) -> dasar menentukan berapa bulan dana darurat yang masuk akal.
// Pemasukan = income kas (hitungKas!==false, bukan aliran klien) -- definisi sama dgn arus kas di kartu lain.
// Ukuran = koefisien variasi (simpangan baku / rata-rata). <0,15 stabil (3 bln), <0,30 cukup stabil (6 bln),
// selebihnya fluktuatif (9 bln). Butuh >=3 bulan penuh; bulan pertama data dianggap parsial & dilewati
// bila transaksi pertama jatuh setelah tgl 5. Murni baca-saja.
// ---------------------------------------------------------------------------
function getIncomeStability(opts){
const cfg=opts||{};
const now=cfg.now?new Date(cfg.now):new Date();
const want=(cfg.months>0)?Math.round(cfg.months):6;
const ym=(d)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const curYm=ym(now);
const byMonth={};
let first=null;
for(const t of (D.transactions||[])){
if(!t||t.type!=='income'||t.hitungKas===false)continue;
if(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))continue;
const ds=String(t.date||'').slice(0,10);
if(!/^\d{4}-\d{2}-\d{2}$/.test(ds))continue;
const k=ds.slice(0,7);
byMonth[k]=(byMonth[k]||0)+(Number(t.amount)||0);
if(!first||ds<first)first=ds;
}
if(!first)return{ok:false,reason:'belum ada pemasukan tercatat',months:[]};
// daftar bulan penuh sebelum bulan berjalan, mundur sebanyak `want`
const list=[];
for(let i=1;i<=want;i++){const d=new Date(now.getFullYear(),now.getMonth()-i,1);list.unshift(ym(d));}
const firstYm=first.slice(0,7);
const firstDay=parseInt(first.slice(8,10),10)||1;
const usable=list.filter(k=>k>firstYm||(k===firstYm&&firstDay<=5)).filter(k=>k<curYm);
const months=usable.map(k=>({ym:k,total:byMonth[k]||0}));
if(months.length<3)return{ok:false,reason:'butuh minimal 3 bulan penuh data pemasukan (baru '+months.length+')',months};
const vals=months.map(m=>m.total);
const mean=vals.reduce((s,v)=>s+v,0)/vals.length;
if(!(mean>0))return{ok:false,reason:'rata-rata pemasukan 0',months};
const sd=Math.sqrt(vals.reduce((s,v)=>s+(v-mean)*(v-mean),0)/vals.length);
const cv=sd/mean;
const levelOf=(c)=>c<0.15?'stabil':(c<0.30?'cukup':'fluktuatif');
const bulanOf=(lv)=>lv==='stabil'?3:(lv==='cukup'?6:9);
const level=levelOf(cv),rekomendasiBulan=bulanOf(level);
const sorted=months.slice().sort((a,b)=>a.total-b.total);
const low=sorted[0],high=sorted[sorted.length-1];
// Pembanding: tanpa SATU bulan tertinggi (mis. proyek sekali jadi). Bila hasilnya beda level, UI menampilkan rentang.
const rest=sorted.slice(0,-1).map(m=>m.total);
const meanR=rest.reduce((s,v)=>s+v,0)/rest.length;
const cvTanpaPuncak=meanR>0?Math.sqrt(rest.reduce((s,v)=>s+(v-meanR)*(v-meanR),0)/rest.length)/meanR:null;
const levelTanpaPuncak=cvTanpaPuncak==null?null:levelOf(cvTanpaPuncak);
const rekomendasiBulanMin=levelTanpaPuncak?Math.min(rekomendasiBulan,bulanOf(levelTanpaPuncak)):rekomendasiBulan;
let rekomendasiNominal=null,monthlyExpenseAvg=null;
if(typeof suggestEmergencyFundTarget==='function'){
try{const s=suggestEmergencyFundTarget({months:rekomendasiBulan});if(s&&s.ok){rekomendasiNominal=s.targetAmount;monthlyExpenseAvg=s.monthlyExpenseAvg;}}catch(e){/* abaikan: nominal tidak tersedia */}
}
const dd=(D.targets||[]).find(t=>t&&t.isDanaDarurat)||null;
let ddSaved=null,ddTarget=null;
if(dd){ddTarget=dd.amount||0;ddSaved=(dd.accountId&&typeof recalcAccBalance==='function')?recalcAccBalance(dd.accountId):(dd.saved||0);}
return{ok:true,months,mean,sd,cv,level,rekomendasiBulan,cvTanpaPuncak,levelTanpaPuncak,rekomendasiBulanMin,rekomendasiNominal,monthlyExpenseAvg,low,high,ddSaved,ddTarget};
}

// ---------------------------------------------------------------------------
// S3113 — getProteksiStatus(): status proteksi (BPJS & asuransi) yang TERDETEKSI dari data yang sudah ada.
// Aplikasi belum punya data polis/kepesertaan resmi, jadi ini hanya bukti tidak langsung:
//  tagihan aktif (D.bills) atau pembayaran dalam 120 hari terakhir yang namanya memuat bpjs / asuransi.
// "tidak terdeteksi" BUKAN bukti tidak punya proteksi -- bisa saja dibayar lewat gaji/perusahaan.
// Murni baca-saja.
// ---------------------------------------------------------------------------
function getProteksiStatus(opts){
const cfg=opts||{};
const now=cfg.now?new Date(cfg.now):new Date();
const cut=new Date(now.getFullYear(),now.getMonth(),now.getDate()-120);
const cutIso=cut.getFullYear()+'-'+String(cut.getMonth()+1).padStart(2,'0')+'-'+String(cut.getDate()).padStart(2,'0');
const rxBpjs=/bpjs/i,rxAsu=/asuransi|insurance|premi/i;
const polis=getPolisRingkas({now});
// S3114: data polis resmi (D.profile.polis) didahulukan; bila tidak ada, jatuh ke deteksi tidak langsung (perilaku S3113).
const fromPolis=(jenisList)=>{const p=polis.list.find(x=>x.status!=='berakhir'&&jenisList.indexOf(x.jenis)>=0);return p?{ada:true,sumber:'polis',detail:p.nama}:null;};
const check=(rx)=>{
const bill=(D.bills||[]).find(b=>b&&rx.test((b.name||'')+' '+(b.category||'')+' '+(b.subcategory||'')));
if(bill)return{ada:true,sumber:'tagihan',detail:bill.name||''};
const tx=(D.transactions||[]).find(t=>t&&t.type==='expense'&&String(t.date||'').slice(0,10)>=cutIso&&rx.test((t.subcategory||'')+' '+(t.note||'')+' '+(t.name||'')));
if(tx)return{ada:true,sumber:'transaksi',detail:String(tx.date||'').slice(0,10)};
return{ada:false,sumber:null,detail:''};
};
const bpjs=fromPolis(['bpjs'])||check(rxBpjs);
const asuransi=fromPolis(['kesehatan','jiwa','lainnya'])||check(rxAsu);
const tanggungan=Number((D.profile||{}).tanggungan)||0;
const pesanList=[];
if(!asuransi.ada&&polis.total>0)pesanList.push(tanggungan>0?'Ada '+tanggungan+' tanggungan, tetapi belum ada polis asuransi aktif yang tercatat.':'Belum ada polis asuransi aktif yang tercatat.');
else if(!asuransi.ada&&tanggungan>0)pesanList.push('Ada '+tanggungan+' tanggungan, tetapi belum terlihat tagihan/pembayaran asuransi di catatan.');
else if(!asuransi.ada)pesanList.push('Belum terlihat tagihan/pembayaran asuransi di catatan.');
else if(!bpjs.ada)pesanList.push('Belum terlihat tagihan/pembayaran BPJS di catatan.');
if(polis.total>0&&asuransi.ada&&tanggungan>0&&!polis.list.some(x=>x.status!=='berakhir'&&x.jenis==='jiwa'))pesanList.push('Ada '+tanggungan+' tanggungan, belum ada polis asuransi jiwa yang tercatat.');
// Uang pertanggungan jiwa vs penghasilan tahunan (rata-rata 6 bulan penuh x 12). Patokan umum 10x bila ada tanggungan = pilihan saya, bukan aturan baku.
let upJiwa=null;
if(polis.pertanggunganJiwa>0&&typeof getIncomeStability==='function'){
try{const st=getIncomeStability({now});if(st&&st.ok&&st.mean>0)upJiwa={up:polis.pertanggunganJiwa,penghasilanTahunan:st.mean*12,kelipatan:polis.pertanggunganJiwa/(st.mean*12)};}catch(e){upJiwa=null;}
}
if(upJiwa&&tanggungan>0&&upJiwa.kelipatan<10)pesanList.push('Uang pertanggungan jiwa ≈ '+upJiwa.kelipatan.toFixed(1).replace('.',',')+'x penghasilan tahunan (patokan umum 10x bila ada tanggungan).');
polis.berakhir.forEach(x=>pesanList.push('Polis '+x.nama+' sudah berakhir ('+x.berakhir+').'));
polis.segera.forEach(x=>pesanList.push('Polis '+x.nama+' berakhir '+x.hari+' hari lagi ('+x.berakhir+').'));
const lengkap=bpjs.ada&&asuransi.ada&&!polis.berakhir.length;
return{bpjs,asuransi,tanggungan,lengkap,pesan:pesanList.join(' '),polis,upJiwa};
}

// ---------------------------------------------------------------------------
// S3126 — getDanaDaruratStatus(): status Dana Darurat dari D.targets (isDanaDarurat) -- SATU sumber fakta untuk penasihat AI
// (chat + laporan) supaya TIDAK ada lagi teks "aman" hardcode di prompt. bulanCakup = saldo dana darurat / rata-rata
// pengeluaran bulanan (suggestEmergencyFundTarget). Murni baca-saja; tanpa target -> ada:false.
// ---------------------------------------------------------------------------
function getDanaDaruratStatus(){
const dd=(typeof D!=='undefined'&&D&&Array.isArray(D.targets))?D.targets.find(t=>t&&t.isDanaDarurat):null;
if(!dd)return{ada:false,saved:0,target:0,pct:null,bulanCakup:null,pengeluaranBulanan:null,aman:false};
const saved=(dd.accountId&&typeof recalcAccBalance==='function')?recalcAccBalance(dd.accountId):(Number(dd.saved)||0);
const target=Number(dd.amount)||0;
let bulanCakup=null,pengeluaranBulanan=null;
try{const s=(typeof suggestEmergencyFundTarget==='function')?suggestEmergencyFundTarget({months:6}):null;if(s&&s.ok&&s.monthlyExpenseAvg>0){pengeluaranBulanan=s.monthlyExpenseAvg;bulanCakup=saved/s.monthlyExpenseAvg;}}catch(e){void e;}
return{ada:true,saved,target,pct:target>0?Math.min(100,Math.round(saved/target*100)):null,bulanCakup,pengeluaranBulanan,aman:target>0&&saved>=target};
}

// ---------------------------------------------------------------------------
// S3114 — getPolisRingkas(opts): ringkasan data polis resmi (D.profile.polis; diisi lewat modal "Polis & Proteksi",
// modules/finance/polis-proteksi.js). Bentuk tiap polis: {id,jenis,nama,premi,freq,berakhir,pertanggungan}.
//  jenis: bpjs | kesehatan | jiwa | kendaraan | lainnya. freq: bulanan | tahunan. berakhir kosong = tanpa batas.
// status: 'berakhir' (tanggal lewat), 'segera' (<=60 hari lagi), 'aktif'. Premi tahunan dibagi 12 untuk premiPerBulan.
// Murni baca-saja; backup lama tanpa D.profile.polis -> semuanya 0 (tidak error).
// ---------------------------------------------------------------------------
function getPolisRingkas(opts){
const cfg=opts||{};
const now=cfg.now?new Date(cfg.now):new Date();
const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
const raw=(typeof D!=='undefined'&&D&&D.profile&&Array.isArray(D.profile.polis))?D.profile.polis:[];
const list=raw.filter(x=>x&&typeof x==='object').map(pl=>{
const premi=Number(pl.premi)||0;
const berakhir=/^\d{4}-\d{2}-\d{2}$/.test(String(pl.berakhir||''))?String(pl.berakhir):'';
const hari=berakhir?Math.round((_cpLocalDate(berakhir).getTime()-today.getTime())/86400000):null;
const status=hari==null?'aktif':(hari<0?'berakhir':(hari<=60?'segera':'aktif'));
return{id:pl.id,jenis:pl.jenis,nama:pl.nama||'(tanpa nama)',premi,freq:pl.freq==='tahunan'?'tahunan':'bulanan',berakhir,hari,status,pertanggungan:Number(pl.pertanggungan)||0,perBulan:pl.freq==='tahunan'?premi/12:premi};
});
const aktifList=list.filter(x=>x.status!=='berakhir');
return{
total:list.length,aktif:aktifList.length,list,
berakhir:list.filter(x=>x.status==='berakhir'),
segera:list.filter(x=>x.status==='segera').sort((a,b)=>a.hari-b.hari),
premiPerBulan:Math.round(aktifList.reduce((s,x)=>s+x.perBulan,0)),
pertanggunganJiwa:aktifList.filter(x=>x.jenis==='jiwa').reduce((s,x)=>s+x.pertanggungan,0),
};
}

// ---------------------------------------------------------------------------
// S3113 — getNetWorthTrend(opts): tren kekayaan bersih dari D.wealthSnapshots (1 titik terakhir per bulan).
//  - Snapshot bernilai <=0 di awal (belum ada data) dibuang supaya persentase tidak menyesatkan.
//  - basisCampur = true bila snapshot pertama & terakhir beda basis hitung (Kekayaan.basisBeda) -> selisih tidak sebanding.
//  - Perubahan rata-rata per bulan = (terakhir - pertama) / jumlah bulan di antaranya.
// Murni baca-saja.
// ---------------------------------------------------------------------------
function getNetWorthTrend(opts){
const cfg=opts||{};
const want=(cfg.months>0)?Math.round(cfg.months):6;
const all=(D.wealthSnapshots||[]).filter(s=>s&&/^\d{4}-\d{2}/.test(String(s.date||''))&&typeof s.netWorth==='number').slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
const perMonth={};
all.forEach(s=>{perMonth[String(s.date).slice(0,7)]=s;});
let pts=Object.keys(perMonth).sort().map(k=>perMonth[k]);
while(pts.length&&pts[0].netWorth<=0)pts.shift();
pts=pts.slice(-want);
// Lonjakan >50% antar dua snapshot berurutan = hampir pasti data baru dimasukkan (bukan hasil menabung); titik sebelum lonjakan dibuang.
let lonjakanDiabaikan=null;
for(let i=pts.length-1;i>0;i--){
if(Math.abs(pts[i].netWorth-pts[i-1].netWorth)/pts[i-1].netWorth>0.5){lonjakanDiabaikan=pts[i].date;pts=pts.slice(i);break;}
}
if(pts.length<2)return{ok:false,reason:'butuh minimal 2 snapshot bulanan yang sebanding (tanpa lonjakan data)',points:pts,lonjakanDiabaikan};
const first=pts[0],last=pts[pts.length-1],prev=pts[pts.length-2];
const monthIdx=(s)=>parseInt(String(s.date).slice(0,4),10)*12+parseInt(String(s.date).slice(5,7),10);
const span=Math.max(1,monthIdx(last)-monthIdx(first));
const delta=last.netWorth-first.netWorth;
const deltaTerakhir=last.netWorth-prev.netWorth;
const basisCampur=(typeof Kekayaan!=='undefined'&&typeof Kekayaan.basisBeda==='function')?Kekayaan.basisBeda(first,last):false;
let current=null;
try{if(typeof Kekayaan!=='undefined'&&typeof Kekayaan.currentNetWorth==='function')current=Kekayaan.currentNetWorth();}catch(e){current=null;}
const arah=deltaTerakhir>0?'naik':(deltaTerakhir<0?'turun':'datar');
const naikBulan=pts.slice(1).filter((s,i)=>s.netWorth>pts[i].netWorth).length;
return{ok:true,points:pts,first,last,prev,span,delta,deltaPct:first.netWorth>0?delta/first.netWorth*100:null,
deltaTerakhir,deltaTerakhirPct:prev.netWorth>0?deltaTerakhir/prev.netWorth*100:null,
rataPerBulan:delta/span,arah,naikBulan,dariBulan:pts.length-1,basisCampur,lonjakanDiabaikan,current};
}
