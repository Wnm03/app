// tx-transfer.js — logika modal "⇄ Transfer Antar Akun" (transferModal).
// Dipindah ke modules/finance/tx-transfer.js (Sesi 16 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// Dipisah dari transaksi.js (2026-07-11, lihat CLAUDE.md catatan kerja
// "split transaksi.js" bagian ke-8) murni sebagai pengelompokan ulang
// file, BUKAN perubahan perilaku. Kedua fungsi di sini tetap global
// karena dipanggil dari:
//  - HTML lewat atribut data-action di modals.js (openTransferModal
//    dipanggil dari tombol "Transfer" di halaman Keuangan, saveTransfer
//    dari tombol "Simpan Transfer" di transferModal)
// Tidak ada modul lain yang meng-assume fungsi ini ada persis di
// transaksi.js — akses selalu lewat nama fungsi global.
// SESI 432 (audit fitur Transfer Antar Akun): guard baru -- transfer butuh
// MINIMAL 2 akun (asal != tujuan, lihat saveTransfer() di bawah). Sebelum
// sesi ini modal tetap bisa dibuka dgn 0/1 akun (dropdown trFrom/trTo
// kosong/cuma 1 opsi lewat populateAccFilters()), user baru tahu ada
// masalah SETELAH isi form & tekan simpan (pesan "asal dan tujuan harus
// berbeda" yg membingungkan kalau akunnya memang cuma ada 1). Guard di
// sini kasih tahu SEBELUM modal dibuka, lebih jelas akar masalahnya.
// Mesin kanonis pembentuk transfer berpasangan. Dipakai oleh modal transfer umum
// dan alur khusus Dana Titipan agar struktur transfer_out/transfer_in, pair ID,
// serta penulisan transaksi selalu identik (tidak ada implementasi transfer kedua).
function createFinanceTransferPair(input){
const p=input||{};
const fromAcc=(D.accounts||[]).find(a=>a&&String(a.id)===String(p.fromAccountId));
const toAcc=(D.accounts||[]).find(a=>a&&String(a.id)===String(p.toAccountId));
const amount=Number(p.amount);
const date=String(p.date||'').slice(0,10);
if(!fromAcc||!toAcc||String(fromAcc.id)===String(toAcc.id))throw new Error('INVALID_TRANSFER_ACCOUNTS');
if(!Number.isFinite(amount)||amount<=0||amount>999000000000)throw new Error('INVALID_TRANSFER_AMOUNT');
if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||(typeof isTxDateImplausible==='function'&&isTxDateImplausible(date)))throw new Error('INVALID_TRANSFER_DATE');
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT||typeof FinanceTxSOT.createMany!=='function')throw new Error('FINANCE_TX_SOT_REQUIRED');
const pairId=p.transferPairId||uid();
const common={amount,category:'Transfer',date,transferPairId:pairId};
const extra=p.metadata&&typeof p.metadata==='object'?p.metadata:{};
const note=String(p.note||'Transfer').trim()||'Transfer';
const rows=[
{id:p.outId||uid(),...common,...extra,type:'transfer_out',note:`${note} → ${toAcc.name||'Tujuan'}`,accountId:fromAcc.id},
{id:p.inId||uid(),...common,...extra,type:'transfer_in',note:`${note} ← ${fromAcc.name||'Sumber'}`,accountId:toAcc.id}
];
FinanceTxSOT.createMany(rows);
return {pairId,rows,fromAcc,toAcc};
}

function openTransferModal(){
if(!D.accounts||D.accounts.length<2){toast('⚠️ Butuh minimal 2 akun untuk transfer — tambah akun dulu di Kelola Akun');return;}
populateAccFilters();
document.getElementById('trAmt').value='';
document.getElementById('trNote').value='';
document.getElementById('trDate').value=typeof todayStr==='function'?todayStr():'';
if(D.accounts.length>1) document.getElementById('trTo').selectedIndex=1;
openModal('transferModal');
}
// saveTransfer() -- SESI 432 (audit fitur Transfer Antar Akun), 2 fix:
//   1. Guard `!fromAcc||!toAcc` (BARU) -- sebelum sesi ini, `from`/`to`
//      yg tidak valid (mis. dropdown kosong krn 0 akun, atau id basi dari
//      state DOM yg belum di-refresh) langsung dipakai akses `.name` di
//      bawah tanpa dicek dulu -> TypeError "Cannot read properties of
//      undefined" & seluruh flow simpan transfer gagal diam-diam (uncaught
//      exception di tengah fungsi, transaksi TIDAK tersimpan tapi tanpa
//      pesan jelas ke user). Guard ini gagal LEBIH AWAL & jelas via toast.
//   2. `transferPairId` (BARU, field baru di kedua baris transaksi) --
//      sebelum sesi ini, 2 baris transaksi (`transfer_out` & `transfer_in`)
//      yg dibuat oleh 1x transfer SAMA SEKALI TIDAK TERTAUT (0 field yg
//      menghubungkan keduanya) -- delTx() (tx-list-cashflow.js) cuma tahu
//      cara hapus SATU baris by id, jadi kalau user hapus salah satu kaki
//      transfer, kaki satunya jadi ORPHAN & saldo akun asal/tujuan jadi
//      pincang permanen (uang "menghilang" dari 1 akun tanpa pernah keluar
//      dari akun lain, atau sebaliknya). `transferPairId` (uid() BARU,
//      SAMA di kedua baris, beda dari `id` masing-masing baris) dipakai
//      delTx() utk cari & hapus pasangannya sekaligus -- lihat komentar
//      delTx() di tx-list-cashflow.js utk detail.
// note.trim() (BARU) -- sebelum sesi ini, note isi spasi kosong ('   ')
// lolos jadi note (bukan fallback 'Transfer') krn '   '||'Transfer' tetap
// balikin '   ' (truthy, string kosong-spasi bukan falsy di JS).
async function saveTransfer(){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return false;
const from=document.getElementById('trFrom').value;
const to=document.getElementById('trTo').value;
evalAmtExpr('trAmt');
const amt=parseFloat(document.getElementById('trAmt').value);
if(!Number.isFinite(amt)||amt<=0||amt>999000000000){toast('⚠️ Masukkan jumlah valid (maks Rp 999.000.000.000)');return;}
if(from===to){toast('⚠️ Akun asal dan tujuan harus berbeda');return;}
const fromAcc=D.accounts.find(a=>a.id===from), toAcc=D.accounts.find(a=>a.id===to);
if(!fromAcc||!toAcc){toast('⚠️ Akun asal/tujuan tidak valid — pilih ulang akunnya');return;}
const date=document.getElementById('trDate').value;
if(!date){toast('⚠️ Tanggal transfer wajib diisi');return;}
if(typeof isTxDateImplausible==='function'&&isTxDateImplausible(date)){toast('⚠️ Tanggal '+date+' tidak wajar (lebih dari 1 tahun ke depan atau sebelum tahun 2000). Periksa tahunnya.');return;}
// Peringatan lunak: transfer tetap diizinkan setelah konfirmasi, tetapi pengguna
// diberi tahu sebelum saldo akun asal menjadi negatif. Pakai sumber saldo akun
// kanonis yang sama dengan UI (recalcAccBalance), bukan acc.balance yang bisa stale.
if(typeof recalcAccBalance==='function'){
  const saldoAsal=recalcAccBalance(from);
  if(Number.isFinite(saldoAsal)&&saldoAsal-amt<0){
    const ok=await askConfirm(`⚠️ Transfer ini membuat saldo akun "${escapeHtml(fromAcc.name)}" menjadi minus (${fmtFull(saldoAsal-amt)}). Tetap lanjutkan?`,{title:'Saldo akan minus',okText:'Tetap transfer'});
    if(!ok)return;
  }
}
const note=(document.getElementById('trNote').value||'').trim()||'Transfer';
const transfer = createFinanceTransferPair({fromAccountId:from,toAccountId:to,amount:amt,date,note});
const transferPairId=transfer.pairId;
save();closeModal('transferModal');if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});
// Sesi C (lanjutan AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md temuan #2):
// saveTransfer() SEBELUMNYA 0% emit AIBus -- beda dari saveTx()/
// _saveTxInner() (transaksi-b.js) yang sudah emit finance.updated per-kind
// utk transaksi umum. Pola payload SAMA dgn delTx() (tx-list-cashflow.js,
// sesi sebelumnya): {kind,action,...}. transferPairId disertakan (bukan
// deletedId) supaya konsumen event bisa tahu ini transfer berpasangan,
// bukan transaksi tunggal. 0 logic transfer lain diubah, cuma 1 baris emit.
if(typeof AIBus!=="undefined")FinanceEventOutbox.emitOrEnqueue("finance.updated",{kind:"transaksi",action:"create",transferPairId,fromAccountId:from,toAccountId:to,amount:amt});
toast('✅ Transfer berhasil');
}
