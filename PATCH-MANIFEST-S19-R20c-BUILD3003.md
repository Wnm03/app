# Manifest Patch Akumulasi S19 R20c — Build 3003

Basis pembanding: `app-main (25).zip` + patch R20b Build 3001.
Konten apply: hanya file baru/berubah; setiap path relatif terhadap `app-main/`. 
Total file apply: **31**. Tidak ada file source utuh yang disertakan selain file yang berubah.

| No. | Path | SHA-256 | Bytes |
|---:|---|---|---:|
| 1 | `AUDIT-KUMULATIF-KELUARGA-W.md` | `ce81c6d583be0be78c744410aebcc875e50a0af8dd09954459fe7e29094b9319` | 255800 |
| 2 | `FILE-HASHES-SHA256.txt` | `18ea3c316b23d0b3087a075e7f42b2876824475c0880c49e102a30ed4004a7ea` | 15736 |
| 3 | `LAPORAN-AUDIT-KELUARGA-W-R20b.md` | `1625c477cf234f09962fb6971bed5c1a33b6a28dd82ce1ed3265443b72812bbc` | 3139 |
| 4 | `LAPORAN-AUDIT-KELUARGA-W-R20c.md` | `10922769157b09a2a9ece18263d1ca937f976fbdc0378384322af07db1ec584b` | 5221 |
| 5 | `PATCH-README-S19-R20b.md` | `fbfd1c3fd222634926ae091cf19dfd8aae4c74fa9fc410384dd8a5bf3c94924d` | 1016 |
| 6 | `PATCH-README-S19-R20c.md` | `4af2c91dc03432e1d3e0ed18392ffa55a2817063f80211e90ba1a130d4d484b3` | 1560 |
| 7 | `app-bundle-a.min.js` | `f6d27a3eeb8cce90c23e98f0f8b51ebb204b65efe3fe35a0934c12ab7a5c1c98` | 1213579 |
| 8 | `app-bundle-b.min.js` | `1ac720d4d9c74293c964b1194a721580e0dc887b6c58108098654b9651318b2b` | 2720000 |
| 9 | `app_production.html` | `681e23668a6cf5cb78b3dae2e2f28a62656ab755485ae737c1468885b72eb153` | 322720 |
| 10 | `chat-action-handlers.js` | `ad0e65ad1590897ebb3718bb007bf05a46af29ed39399bdea38759ef56112903` | 33089 |
| 11 | `docs/COVERAGE-PER-MODULE.md` | `ca2c85c21ed06aa919bb6a561de78c42ecb27b18058e07426626b7fbac6ff29b` | 1747 |
| 12 | `docs/FILE-MAP.md` | `a2c16381c1597a1c8fab39b3db9c0991e1dfcdd75625704761fb50b6450a86bc` | 1165509 |
| 13 | `e2e/dana-proyek-browser/backup-owner-selector.js` | `c1f82e45d77d9de4d1123d9e3239d1107da3a1ad8368ee78f2c66100ba2456a8` | 895 |
| 14 | `e2e/s2845-form-tagihan.js` | `a8c832ca23474a50691e674c5d54b43de346e53ca66b22d1cc5731bf2616729b` | 7269 |
| 15 | `e2e/s2850-proyek-talangan.js` | `e837f4928a4a5506c64742e02728defe237751dcf5e25d673b7c16f47905e8d0` | 10284 |
| 16 | `e2e/s2851-pindah-akun-dan-payment-proyek.js` | `19ebf649906092b234bd69459d7b767dc067d191e249dfaf11af559474d0dbd1` | 8288 |
| 17 | `e2e/s2854-chat-bayar-lunasi-titipan-renov-stok.js` | `34c110be9df47a0d99ec733f08dc802c1faa7f3a98c5796bf5c16b8b1e324063` | 11441 |
| 18 | `e2e/s2896-backup-asli.js` | `990f42b8bd58c20b59f938c57394c4833f5e57415d2a34813d3f657fc97c5338` | 18174 |
| 19 | `e2e/s2902-dana-tertahan-browser.js` | `214b444884742b914c9ef4cff1030d65f21be29fcc6e467af0ffa88d7c133fcd` | 9624 |
| 20 | `e2e/s2903-titipan-tahan-browser.js` | `08ecf8eb8c36c16a88fdecfe90367773dd3d119d74ac509ed272284df9d89f3e` | 13180 |
| 21 | `e2e/s2917-catat-pengembalian-browser.js` | `06ab508bd4c94d4d885768142d6c2acb8d4e7cdb6cf0801463c408089a712395` | 5312 |
| 22 | `e2e/sesi-e-roundtrip-d3.js` | `3d01fb8821245e619c890248611d46958b20883f82f8a50751b8ce5463864a2e` | 12701 |
| 23 | `index.html` | `3054fffd94968b014922e8715d8d120e30ceb0e4ce35940ed16bbf1b19cabde1` | 322527 |
| 24 | `modules/finance/piutang-utang.js` | `45a60e6963409edd591271b7e71a98ec2ead9d60c18bda230f5ac2e2c3212b10` | 89841 |
| 25 | `modules/shared/features-helpers-global-security.js` | `e368419a8490a05cedd69cec65ec46380dd19c17ce04bb2ba5078dc57bb1ee6f` | 110563 |
| 26 | `modules/shared/modals.js` | `337e1b84cf0afb0d760be23ca78fcd86753aed3bada2c128c18de08236e47af4` | 316130 |
| 27 | `modules/shared/modules-calc.js` | `2a2917a60cf79541096baa644c4fc6eb752492222515a031b68d48ebc155dacd` | 79879 |
| 28 | `modules/shared/modules-render.js` | `f7e537570433cd9257b9d397ec152d7ac03052940a6ece9345b2e469617e4a73` | 102657 |
| 29 | `sw.js` | `d8358bbdc9a89f72b2337e1a66a37fd6f508744a27451d8f7e10e9b736f4a81a` | 4875 |
| 30 | `tests/r20-i8-lunas-manual-bagi-hasil.test.js` | `afc4916088e634c10d0a7c4eee4fb5b1b20c1d6bc039b97b7383abc6588ab9f2` | 2752 |
| 31 | `tests/r20c-e2e-fixture-preflight.test.js` | `6d4b99af580e5e129f75d007d468e6d028b2e296e559ca7bd98e9d27bbea208f` | 1585 |

## Catatan

- `modules/shop/modals.js` dihapus saat build oleh `DELETE-FILES.txt` yang sudah ada pada basis; file tersebut bukan payload ZIP.
- `FILE-HASHES-SHA256.txt` diperbarui setelah file audit kumulatif dipulihkan dan output build 3003 dibuat.
- ZIP mempertahankan struktur `app-main/`; manifest ini berada di root `app-main/`.
