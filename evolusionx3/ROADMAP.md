# Roadmap: SIAB1 (evolusionx3)
Last updated: 2026-11-26

Hanya kerjakan item yang berada di bawah bagian **Now**. Untuk pekerjaan di luar daftar ini, minta persetujuan pemilik produk terlebih dahulu.

## Now (2026-11)
- [x] Finalisasi arah desain dan token UI/UX baru `evolusionx3` di `DESIGN_SYSTEM.md` (**Warm Paper 60-30-10 + Cheerful Tangerine**; `tokens.css`, `siab1-core.css`, `icons.css`).
- [x] Implementasi redesign UI/UX ringan halaman siswa: penyatuan token warna, lepas ketergantungan CDN Google Fonts/Font Awesome ke system font + SVG `mask-image` lokal (`icons.css`), serta pemisahan CSS ujian yang ramping tanpa duplikasi `student.css` atau ~745 baris inline CSS di `exam.html`.
- [ ] Rilis build APK Native Kiosk terbaru (`android-kiosk`) dengan penyelarasan tema Warm Paper + Tangerine, optimasi `siab1_runtime_state`, background bridge I/O, dan input username anti-*auto-space*.
- [x] Konsolidasi dan pembersihan utang UI/UX halaman Guru/Admin: seragamkan token warna, hilangkan `backdrop-filter`/animasi `infinite` dekoratif, dan hapus total ketergantungan Bootstrap 5.3 parsial.
- [ ] Verifikasi visual lintas browser & perangkat fisik untuk antarmuka web Warm Paper + Tangerine dan tampilan Android Native Kiosk.

## Next
- [ ] Kompresi otomatis gambar soal ke WebP saat upload/paste di `exam-builder`.
- [ ] Sinkronisasi penuh kode Go dual-profile APK serta audit drift skema database (`refresh_tokens`, `freeze_mode`).

## Later
- `[TODO: ditentukan oleh pemilik produk]` (mis. otomatisasi migrasi skema dan suite E2E browser otomatis).

## Not doing
- Mengubah format payload API atau handler `SIAB1Bridge` secara *breaking* terhadap APK `v2.0.3` / `v2.0.4` selama masa transisi.
- Menyentuh atau menghapus volume data ujian (mis. menjalankan `docker volume prune`) saat pemeliharaan Docker.

## Aturan Pemeliharaan
- Item pada **Now** selesai? Centang `[x]` di file ini dan catat 1 baris di `CHANGELOG.md`.
- Perubahan ruang lingkup v1 atau prioritas utama harus memperbarui `PRD.md` terlebih dahulu.
