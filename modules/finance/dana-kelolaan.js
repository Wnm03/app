// dana-kelolaan.js — Dana Kelolaan / Managed Funds (Sesi 195).
//
// TARGET EKSPLISIT USER: "S195 Managed Funds. Reuse OwnershipEngine.
// Implementasikan Dana Kelolaan... Reuse existing modules. No audit. No
// refactor. No business logic changes."
//
// PRINSIP (RULE #1 sesi ini): 100% REUSE — OwnershipEngine (Sesi 191)
// utk normalisasi/resolve 5 tipe kepemilikan, DAN nilai per-entity yang
// SUDAH ADA di masing2 modul domain (0 rumus baru):
//   - Akun (D.accounts)              -> recalcAccBalance(a.id)  (akun.js)
//   - Aset (D.assets)                -> a.nilai                 (aset.js)
//   - Investasi (Investment.getHoldings()) -> Investment.holdingValue(h) (investasi.js)
//   - Shop (D.cobek)                 -> t.total                 (cobek-order.js)
//
// Modul ini MURNI MENJUMLAHKAN entity yang kepemilikan efektifnya (lewat
// OwnershipEngine.resolve()) SALAH SATU dari INVESTOR/CUSTOMER/
// THIRD_PARTY/FAMILY per tipe (SELF sengaja TIDAK dijumlahkan di sini —
// itu tetap masuk Kas/Aset/Net Worth/Dashboard Keuangan/Insight Keuangan
// seperti biasa, TIDAK disentuh sesi ini). Dana Kelolaan adalah
// "cermin"/komplemen dari exclude ownership Sesi 192-194: dana yang
// DIKECUALIKAN dari agregat SELF itu, sekarang dijumlahkan & ditampilkan
// terpisah di sini SUPAYA tetap terlihat/terlacak (bukan hilang).
//
// PURE (tidak menyimpan state, tidak menyentuh D langsung selain baca,
// tidak Date.now()/Math.random()) — pola sama dgn AsetKeluarga.build()/
// OwnershipEngine sendiri.
//
// Guard typeof di setiap sumber data opsional (Investment/recalcAccBalance)
// supaya modul ini tetap aman dipakai berdiri sendiri / kalau salah satu
// domain belum dimuat (headless test, urutan load, dst) — pola SAMA
// PERSIS isAccOwnershipSelf()/isAssetOwnershipSelf()/isHoldingOwnershipSelf()/
// isCobekOwnershipSelf() (Sesi 192-194).
const DanaKelolaan = {

// _resolveType(entity) — helper internal: kepemilikan efektif via
// OwnershipEngine.resolve() (toleran data lama, fallback SELF). Guard
// typeof OwnershipEngine: kalau engine belum dimuat, SEMUA entity
// dianggap SELF (tidak pernah masuk Dana Kelolaan) — sama seperti fallback
// isXOwnershipSelf() di modul lain (anggap SELF/tidak exclude apa pun).
_resolveType(entity) {
  if (typeof OwnershipEngine === 'undefined') return 'SELF';
  return OwnershipEngine.resolve(entity).type;
},

// sumAccounts(type) — jumlah saldo akun (D.accounts) ber-ownership `type`,
// pakai recalcAccBalance() apa adanya (0 rumus baru, sama seperti
// totalSaldoAkun() di akun.js). Guard typeof recalcAccBalance opsional.
// SESI 449 (BUG-OWN-002 lanjutan): tambah 1 filter exclude akun tertaut ke
// Buku Aset (linkedAssetAccountIds(), sama persis pola totalSaldoAkun()) --
// sejak akun tertaut disinkron ke NILAI PENUH instrumen (bukan porsi SELF
// saja lagi, lihat aset.js), kalau aset & akun tertautnya SAMA-SAMA
// ber-ownership non-SELF (mis. INVESTOR), nilainya kehitung 2x di sini:
// sekali dari sumAssets(type) (a.nilai), sekali lagi dari sini
// (recalcAccBalance(akun tertaut) = a.nilai juga). Akun tertaut TETAP
// tampil apa adanya di kartunya sendiri (Buku Akun) utk info saldo, cuma
// dikecualikan dari AGREGAT Dana Kelolaan di sini.
sumAccounts(type) {
  if (typeof recalcAccBalance !== 'function') return 0;
  const linked = (typeof linkedAssetAccountIds === 'function') ? linkedAssetAccountIds() : new Set();
  return (D.accounts || [])
    .filter((a) => this._resolveType(a) === type && !linked.has(String(a.id)))
    .reduce((s, a) => s + recalcAccBalance(a.id), 0);
},

// sumAssets(type) — jumlah nilai aset (D.assets) ber-ownership `type`,
// pakai field a.nilai apa adanya (0 rumus baru, sama seperti
// Aset.totalValue() di aset.js).
// PERUBAHAN SESI B12 (follow-up B7-B9, gap yang sama persis ditemukan di
// modul ini): aset yang ditautkan ke Holding Investasi lewat dropdown B1
// (`a.investmentId`) sekarang DIKECUALIKAN dari sini juga -- sebelum sesi
// ini, kalau aset non-SELF (mis. ownership INVESTOR) ditautkan ke holding
// ber-ownership INVESTOR yang sama, nilainya kehitung 2x di byType():
// sekali di sini (a.nilai), sekali lagi di sumInvestasi() (Investment.
// holdingValue(h)). Filter `&&!a.investmentId` pola SAMA PERSIS Opsi A
// Aset.totalValue() (B8) -- 0 validasi ulang ke D.investments (aset
// dengan tautan orphan tetap dikecualikan sampai user melepas tautannya,
// sikap sama dgn B8).
sumAssets(type) {
  return (D.assets || [])
    .filter((a) => this._resolveType(a) === type)
    .filter((a) => !a.investmentId)
    .reduce((s, a) => s + (a.nilai || 0), 0);
},

// sumInvestasi(type) — jumlah nilai holding investasi ber-ownership
// `type`, pakai Investment.holdingValue(h) apa adanya (0 rumus baru, sama
// seperti Investment.portfolioSummary() di investasi.js). Guard typeof
// Investment opsional.
sumInvestasi(type) {
  if (typeof Investment === 'undefined') return 0;
  const holdings = Investment.getHoldings ? Investment.getHoldings() : [];
  return holdings
    .filter((h) => this._resolveType(h) === type)
    .reduce((s, h) => s + Investment.holdingValue(h), 0);
},

// sumShop(type) — jumlah omzet transaksi Shop (D.cobek) ber-ownership
// `type`, pakai field t.total apa adanya (0 rumus baru, sama seperti
// Laporan.render()/renderTab() di cobek-order.js).
sumShop(type) {
  return (D.cobek || [])
    .filter((t) => this._resolveType(t) === type)
    .reduce((s, t) => s + (t.total || 0), 0);
},

// sumPiutang(type) — jumlah nilai piutang belum lunas (D.piutang)
// ber-ownership `type`, pakai field p.nilai apa adanya (0 rumus baru, sama
// seperti Piutang.totalValue() di piutang-utang.js, Sesi 255 Ownership
// Sync). Piutang bersifat asset-like (uang yang DITAGIH ke pihak lain),
// jadi diikutkan ke `byType()`/`total` sama seperti sumAssets() dkk.
sumPiutang(type) {
  return (D.piutang || [])
    .filter((p) => !p.lunas)
    .filter((p) => this._resolveType(p) === type)
    .reduce((s, p) => s + (p.nilai || 0), 0);
},

// sumDebt(type) — jumlah nilai utang belum lunas (D.debts) ber-ownership
// `type`, pakai field d.nilai apa adanya (0 rumus baru, sama seperti
// Debt.totalValue() di piutang-utang.js, Sesi 255 Ownership Sync). SENGAJA
// TIDAK diikutkan ke byType()/total di atas: Piutang/Aset/Akun/Investasi/
// Shop semua bersifat DANA/ASET (nilai positif yang "dititipkan"), sedangkan
// Utang bersifat KEWAJIBAN (nilai negatif dari sudut pandang SELF) — beda
// sifat, jadi TIDAK dijumlah campur ke satu total yang sama (supaya makna
// `total` Dana Kelolaan tetap konsisten: total dana pihak lain yang
// tercatat di app, BUKAN net dana dikurangi kewajiban pihak lain).
// Ditampilkan terpisah di summary() (`utangNonSelf`) supaya tetap
// terlihat/terlacak, bukan hilang begitu saja dari Total Utang (Sesi 255,
// pola sama filosofinya dgn titipanAset di bawah).
sumDebt(type) {
  return (D.debts || [])
    .filter((d) => !d.lunas)
    .filter((d) => this._resolveType(d) === type)
    .reduce((s, d) => s + (d.nilai || 0), 0);
},

// byType(type) — total gabungan 5 sumber di atas utk 1 tipe kepemilikan
// (Sesi 255: +sumPiutang, mengikuti pola SAMA PERSIS 4 sumber sebelumnya).
// `type` HARUS salah satu dari OWNERSHIP_TYPES non-SELF (INVESTOR/
// CUSTOMER/THIRD_PARTY/FAMILY) — dipanggil internal oleh summary(), tidak
// divalidasi ulang di sini (caller = summary(), sudah pasti benar).
byType(type) {
  return this.sumAccounts(type) + this.sumAssets(type) + this.sumInvestasi(type) + this.sumShop(type) + this.sumPiutang(type);
},

// sumTitipanAset() — jumlah pokok porsi owner non-SELF berstatus titipan
// pada aset SELF. Nilai dihitung per owner dengan pembulatan Rupiah, selaras
// dengan Aset._syncOwnerDebts(). Jika aset tertaut ke holding yang valid dan
// seluruh owner titipan + porsinya cocok, holding menjadi representasi kanonis
// sehingga aset tidak dihitung ulang. Jika link orphan atau data owner holding
// belum cocok, porsi aset tetap dihitung agar nominal tidak hilang.
// Filter ownership===SELF memisahkan titipan parsial dari whole-entity
// INVESTOR/THIRD_PARTY/CUSTOMER/FAMILY yang sudah dihitung melalui byType().
// Guard MultiOwnerEngine tetap fail-closed ke 0 bila engine tidak tersedia.
_getTitipanAssetOwners(a) {
  if (typeof MultiOwnerEngine === 'undefined' || typeof MultiOwnerEngine.getOwners !== 'function') return [];
  let result = null;
  try { result = MultiOwnerEngine.getOwners(a); } catch { result = null; }
  if (!result || !result.ok || !Array.isArray(result.owners)) return [];
  return result.owners.filter((o) => o && !o.isSelf && Number(o.porsi) > 0 &&
    (typeof Aset === 'undefined' || typeof Aset.getOwnerSettlement !== 'function' || Aset.getOwnerSettlement(a, o.ownerId) !== 'milik'));
},

// Satu holding hanya menggantikan porsi aset jika link valid dan seluruh
// owner titipan + porsi pada aset cocok dengan owner titipan holding. Jika
// holding tidak ada / belum membawa ownership yang sama, pertahankan angka
// aset agar titipan tidak hilang (kasus link orphan atau data parsial).
_isTitipanAssetRepresentedByHolding(a, assetOwners) {
  const linkedId = a && (a.investmentId || a._migratedToInvestmentId);
  if (linkedId == null || linkedId === '' || typeof Investment === 'undefined' ||
      typeof Investment.getHolding !== 'function' || typeof Investment.getOwners !== 'function' ||
      typeof Investment.getOwnerSettlement !== 'function') return false;
  const holding = Investment.getHolding(linkedId);
  if (!holding || holding.fundSource !== 'titipan' || this._resolveType(holding) !== 'SELF') return false;
  const holdingOwners = (Investment.getOwners(holding) || []).filter((o) => o && !o.isSelf && Number(o.porsi) > 0 &&
    Investment.getOwnerSettlement(holding, o.ownerId) !== 'milik');
  if (!assetOwners.length) return false;
  const identical = holdingOwners.length === assetOwners.length && assetOwners.every((owner) => holdingOwners.some((candidate) =>
    String(candidate.ownerId) === String(owner.ownerId) && Math.abs(Number(candidate.porsi) - Number(owner.porsi)) < 0.000001));
  if (identical) return true;
  // S3283: porsi aset & holding boleh beda (update harga/unit Bibit, porsi dikunci di holding). Bila SETIAP owner
  // titipan aset sudah punya baris utang aktif di kanal holding, holding = kanal kanonis dan porsi aset tidak
  // dihitung ulang (sebelumnya Majoris terhitung dobel). Sama dgn TitipanReconcile._assetRepresentedByTitipanHolding.
  // Tetap fail-closed: satu owner aset tanpa baris utang holding -> porsi aset dipertahankan.
  if (typeof D === 'undefined' || !Array.isArray(D.debts)) return false;
  return assetOwners.every((owner) =>
    holdingOwners.some((candidate) => String(candidate.ownerId) === String(owner.ownerId)) &&
    D.debts.some((d) => d && String(d.linkedInvestmentId) === String(holding.id) && d.linkedOwnerId != null &&
      String(d.linkedOwnerId) === String(owner.ownerId) && !d.lunas && (Number(d.nilai) || 0) > 0));
},

sumTitipanAset() {
  if (typeof MultiOwnerEngine === 'undefined') return 0;
  return (D.assets || [])
    .filter((a) => this._resolveType(a) === 'SELF')
    .reduce((sum, a) => {
      const nilai = typeof a.nilai === 'number' && isFinite(a.nilai) ? a.nilai : 0;
      const owners = this._getTitipanAssetOwners(a);
      if (this._isTitipanAssetRepresentedByHolding(a, owners)) return sum;
      return sum + owners.reduce((n, o) => n + Math.round(nilai * (Number(o.porsi) / 100)), 0);
    }, 0);
},

// sumTitipanInvestasi() — pokok titipan per owner pada holding SELF dengan
// fundSource='titipan'. Nilai menggunakan Investment.holdingCost() (bukan
// current market value), lalu dibagi menurut porsi owner non-SELF yang
// settlement-nya 'titipan'. Owner SELF dan owner settlement 'milik' tidak
// menjadi kewajiban titipan. Rumus nominal/pembulatan sama dengan
// Investment._syncTitipanDebt(); distribusi laba tidak diturunkan dari porsi
// ini karena keputusan D-02 adalah distribusi manual per instrumen.
sumTitipanInvestasi() {
  if (typeof Investment === 'undefined' || typeof Investment.getOwners !== 'function' || typeof Investment.getOwnerSettlement !== 'function') return 0;
  const holdings = Investment.getHoldings ? Investment.getHoldings() : [];
  return holdings
    .filter((h) => h.fundSource === 'titipan' && this._resolveType(h) === 'SELF')
    .reduce((sum, h) => {
      const cost = Number(Investment.holdingCost(h)) || 0;
      // Sama dengan Investment._syncTitipanDebt(): hanya owner non-SELF
      // berstatus titipan yang menjadi pokok titipan. Porsi SELF dan owner
      // berstatus "milik" bukan kewajiban titipan.
      const owners = Investment.getOwners(h) || [];
      const allocated = owners
        .filter((o) => o && !o.isSelf && Number(o.porsi) > 0 && Investment.getOwnerSettlement(h, o.ownerId) !== 'milik')
        .reduce((n, o) => n + Math.round(cost * (Number(o.porsi) / 100)), 0);
      return sum + allocated;
    }, 0);
},

// sumDanaProyekKlien() — S2840 (audit proyek -> dana kelolaan): dana klien TERTAHAN pada Proyek Renovasi
// (DP/termin klien yang belum dibelanjakan/dikembalikan/dicairkan jadi laba). Uang ini fisik ada di akun SELF
// (jadi TIDAK ikut sumAccounts(): akun SELF tidak dijumlah di sini -> 0 dobel-hitung) tetapi bukan milik sendiri;
// saldo pribadi/Kekayaan Bersih sudah mengurangkannya, sehingga Dana Kelolaan wajib menampilkannya.
// Reuse renovDanaTertahanUntukKelolaan() (renovasi.js, 1 SOT; S2841: tanpa DP di akun non-SELF yang SUDAH dihitung di byType(),
// supaya tidak dobel). Mesin renovasi.js lazy-load: bila belum ada & ada proyek klien,
// minta muat lewat ensureKlienEngineSafe() (akun.js; render ulang otomatis) dan sementara 0.
sumDanaProyekKlien() {
  const projects = (typeof D !== 'undefined' && Array.isArray(D.renovProjects)) ? D.renovProjects : [];
  if (!projects.some((p) => p && p.dana === 'klien')) return 0;
  if (typeof renovDanaTertahanUntukKelolaan !== 'function') {
    if (typeof ensureKlienEngineSafe === 'function') { try { ensureKlienEngineSafe(); } catch (e) { /* mesin gagal dimuat: 0 */ } }
    return 0;
  }
  return projects.reduce((s, p) => s + (p && p.dana === 'klien' ? (renovDanaTertahanUntukKelolaan(p) || 0) : 0), 0);
},

// listTitipan() — Sesi 459 (rekomendasi #2 dari audit "dana titipan"):
// daftar RINCI per-entri titipan yang bermuara ke titipanAset/
// titipanInvestasi di atas (nama pemilik, sumber aset/investasi, nominal,
// referensi id entitas asal supaya presenter bisa link balik). MURNI
// presenter-support, BACA SAJA (0 mutasi, 0 rumus baru) — reuse
// _getTitipanAssetOwners() (utk pecah owner non-SELF berstatus titipan)
// dan Investment.getOwners()/getOwnerSettlement() (utk pemilik holding).
// Aset yang sudah diwakili holding tertaut yang cocok dikecualikan di sini. SENGAJA TIDAK mencakup whole-entity
// non-SELF (THIRD_PARTY/INVESTOR/CUSTOMER/FAMILY dari byType()) --
// entitas itu SUDAH terlihat apa adanya di modul asalnya masing2 (Buku
// Akun/Aset/Investasi/Shop dgn ownership sendiri), sedangkan titipan
// PARSIAL di dalam aset/holding SELF itu yang sebelumnya "tersembunyi"
// (cuma nongol sbg 1 angka gabungan di summary()) -- itu fokus daftar
// rinci ini. Return array {owner, source, name, nominal, refId}, urutan
// nominal terbesar dulu (guna presentasi, bukan makna data).
listTitipan() {
  const out = [];
  if (typeof MultiOwnerEngine !== 'undefined') {
    (D.assets || [])
      .filter((a) => this._resolveType(a) === 'SELF')
      .forEach((a) => {
        const nilai = typeof a.nilai === 'number' && isFinite(a.nilai) ? a.nilai : 0;
        const owners = this._getTitipanAssetOwners(a);
        if (this._isTitipanAssetRepresentedByHolding(a, owners)) return;
        owners.forEach((o) => {
          const nominal = Math.round(nilai * (o.porsi / 100));
          if (nominal <= 0) return;
          out.push({ owner: o.ownerName || o.ownerId, source: 'aset', name: a.name || 'Aset', nominal, refId: a.id });
        });
      });
  }
  if (typeof Investment !== 'undefined') {
    const holdings = Investment.getHoldings ? Investment.getHoldings() : [];
    holdings
      .filter((h) => h.fundSource === 'titipan' && this._resolveType(h) === 'SELF')
      .forEach((h) => {
        const cost = Number(Investment.holdingCost(h)) || 0;
        const owners = typeof Investment.getOwners === 'function' ? (Investment.getOwners(h) || []) : [];
        owners
          .filter((o) => o && !o.isSelf && Number(o.porsi) > 0 &&
            (typeof Investment.getOwnerSettlement !== 'function' || Investment.getOwnerSettlement(h, o.ownerId) !== 'milik'))
          .forEach((o) => {
            const nominal = Math.round(cost * (Number(o.porsi) / 100));
            if (nominal <= 0) return;
            out.push({ owner: o.ownerName || o.ownerId || 'Pemilik dana titipan', source: 'investasi', name: h.name || 'Holding', nominal, refId: h.id });
          });
      });
  }
  return out.sort((x, y) => y.nominal - x.nominal);
},

// summary() — ringkasan Dana Kelolaan, 1 angka per tipe kepemilikan
// non-SELF + total. Label sesuai spesifikasi sesi ini:
//   INVESTOR -> "Dana Investor", THIRD_PARTY -> "Dana Titipan",
//   CUSTOMER -> "DP Customer", FAMILY -> "Dana Keluarga".
// titipanAset (baris baru, terpisah dari `titipan` di atas supaya tidak
// mencampur whole-asset THIRD_PARTY dgn partial-titipan aset SELF) -> ikut
// masuk `total` supaya Dana Kelolaan tetap 1 angka utuh yang mewakili
// SEMUA dana pihak lain yang tercatat di app, dari sumber mana pun.
// titipanInvestasi (Sesi 458, BUGFIX) — pola SAMA PERSIS titipanAset,
// sumber investasi (lihat sumTitipanInvestasi() di atas) -> ikut masuk
// `total` dgn alasan sama: dana titipan tetap dana titipan, tidak peduli
// "wadahnya" aset atau instrumen investasi.
summary() {
  const investor = this.byType('INVESTOR');
  const titipan = this.byType('THIRD_PARTY');
  const dpCustomer = this.byType('CUSTOMER');
  const keluarga = this.byType('FAMILY');
  const titipanAset = this.sumTitipanAset();
  const titipanInvestasi = this.sumTitipanInvestasi();
  const danaProyekKlien = this.sumDanaProyekKlien();
  const total = investor + titipan + dpCustomer + keluarga + titipanAset + titipanInvestasi + danaProyekKlien;
  // utangNonSelf (Sesi 255, Ownership Sync Piutang & Utang) — total utang
  // ber-ownership non-SELF, SENGAJA TIDAK ikut `total` di atas (lihat
  // komentar sumDebt()). Field tambahan murni informasional supaya utang
  // yang dikecualikan dari Total Utang tetap terlihat/terlacak di sini.
  const utangNonSelf = this.sumDebt('INVESTOR') + this.sumDebt('THIRD_PARTY') + this.sumDebt('CUSTOMER') + this.sumDebt('FAMILY');
  return { investor, titipan, dpCustomer, keluarga, titipanAset, titipanInvestasi, danaProyekKlien, utangNonSelf, total };
},

};
