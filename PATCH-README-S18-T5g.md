# PATCH-README-S18-T5g — Tahap 5 (keputusan pemilik) — bagian 7: S18-DB-02

Dasar: `app-main (25).zip` + patch T1 + T2 + T3 + T4 + T4b + T5 + T5b + T5c + T5d + T5e + T5f (urut).

## Keputusan
- S18-DB-02: dikerjakan sesuai arah perbaikan audit — versi seed (hash) disimpan bersama snapshot; bila beda, seed di-merge per `id`.

## File source diubah (1)
- modules/engine/database-api.js — `_vehicleDbSeedHash()` (FNV-1a atas isi `_registeredVehicleSource`), `_vehicleDbMergeSeed()`, key baru `vehicledb:seed-hash`. `_vehicleDbDoLoad()`: bila snapshot ada dan `registerSource()` sudah dipanggil, hash dibandingkan; beda/belum ada -> merge (seed menang untuk id sama, id baru ditambah, id yang hanya ada di snapshot dipertahankan), tulis balik snapshot + hash. Instalasi dengan snapshot lama (tanpa hash) di-merge sekali pada muat pertama. Jalur semai awal (storage kosong) tidak berubah (1x set); hash ditulis pada muat berikutnya. Tanpa `registerSource()` (literal VEHICLE_DB_RECORDS) perilaku lama: snapshot menang.

## Catatan perilaku
Belum ada penulis CRUD ke `vehicledb:active` (Fase 2), jadi menimpa id yang sama dengan seed tidak menghilangkan edit pengguna. Bila CRUD Fase 2 dibuat, aturan "seed menang" perlu ditinjau (mis. penanda record terkunci/diedit).

## Test baru (1)
tests/s18-db-02.test.js (4 kasus). Sebelum perbaikan: 2 gagal, 2 lulus (kontrol); sesudah: 4 lulus. 88 test database-api/collect-known/suggest-service lama tetap lulus.

## Tidak ada di ZIP (sengaja)
- Penghapusan modules/shop/modals.js; folder backups/.

## Tertunda (belum dijawab pemilik)
Observation #4, #3, #2, #6, S18-SHOP-01 (default: tidak diubah).
