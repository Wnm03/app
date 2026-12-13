// S3326: satu predikat kas (Sesi E audit penyederhanaan). SATU-SATUNYA definisi "apakah transaksi berpengaruh ke kas/saldo".
// Transaksi "Catatan saja" = hitungKas:false EKSPLISIT; absen/true = dihitung (kompatibel data lama, 0 migrasi).
// Aliran klien (isAliranKlienSafe) tetap predikat terpisah dan TIDAK digabung di sini.
function isCashEffective(t){return !!t&&t.hitungKas!==false;}
