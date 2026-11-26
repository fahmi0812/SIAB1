# Decision Log: SIAB1 (evolusionx3)

Catatan keputusan arsitektur dan operasional penting di SIAB1. Jangan membatalkan keputusan yang sudah berstatus `Accepted` secara diam-diam; untuk menggantinya, tambahkan entri baru yang menandai entri lama sebagai `Replaced by 00N` (jangan pernah menghapus entri lama).

## 001 · Go Hot-Path Canary + FastAPI Dual-Lane Control Plane over Single FastAPI Monolith · 2026-11-26 · Accepted
Why: Menahan lonjakan 400+ siswa serentak pada 6 endpoint ujian panas (`/api/exams/join`, `/api/exams/{id}/start`, `/api/exams/submit-answer`, `/api/exams/auto-save`, `/api/exams/auto-save-batch`, `/api/exams/submit`) dengan efisiensi memori dan goroutine Go, sambil menjaga panel Admin/Guru dan otomasi tetap terisolasi di lane `api_admin..2` agar trafik siswa tidak memblokir operator.
Trade-off: Harus memelihara dua codebase (Python FastAPI + Go) serta menjaga paritas kontrak respons, fixture parity (`fastapi_start_parity.json`), dan konfigurasi canary Nginx tetap sinkron.

## 002 · PgBouncer Transaction Pooling + PostgreSQL `3584M` (`shared_buffers=1024MB`) over Koneksi DB Langsung / Limit `1536M` · 2026-11-26 · Accepted
Why: Menampung ribuan koneksi klien melalui transaction pooling tanpa menghabiskan `max_connections` PostgreSQL, sekaligus menghilangkan tekanan RAM 91,5% yang sebelumnya terjadi pada container `siab1-db-1` saat limit masih `1536M`.
Trade-off: Aplikasi dan driver (`asyncpg` / `pgx`) wajib menonaktifkan *prepared statement cache* karena mode transaction pooling PgBouncer tidak mempertahankan state koneksi antar transaksi.

## 003 · Android Native Kiosk (`id.siab1.kiosk`) + Pemisahan `siab1_secure` vs `siab1_runtime_state` over WebView Tanpa Proteksi / Enkripsi Semua State di UI Thread · 2026-11-26 · Accepted
Why: Menegakkan `FLAG_SECURE`, *lock task mode*, dan penyimpanan rahasia terenkripsi AES-256-GCM (`siab1_secure`) tanpa membuat perangkat Android entry-level panas dan patah-patah akibat enkripsi berulang pada *main/UI thread* untuk state runtime yang sering berubah (`answerJournal`, `examState`, `timerSync`).
Trade-off: Pembersihan sesi saat submit atau logout harus mengosongkan dua penyimpanan (`siab1_secure` dan `siab1_runtime_state`) secara terkoordinasi di `Prefs.clearSession()`.

## 004 · Modular JS + Deterministik Build Bundles (28 Bundle di `frontend_bundle_registry.csv`) over Bundler Node/Webpack Kompleks · 2026-11-26 · Accepted
Why: Menghilangkan ketergantungan build Node/Webpack di image produksi sekaligus menjaga struktur modul JS tetap terpecah dan dapat diverifikasi sinkronisasinya secara deterministik melalui checksum SHA256 (`scripts/verify_frontend_bundles.sh`).
Trade-off: Developer tidak boleh mengedit file bundle hasil generate secara langsung dan wajib menjalankan `scripts/build_*_bundle.sh` setelah mengubah modul sumber di `static/js/`.

## 005 · Flat High-Contrast UI Tanpa `backdrop-filter` & Animasi `infinite` di Halaman Siswa over Efek Glassmorphism · 2026-11-26 · Accepted
Why: Mengurangi beban komposit GPU, konsumsi baterai, dan panas perangkat pada HP Android entry-level selama sesi ujian 60–90 menit sambil menjaga keterbacaan teks soal.
Trade-off: Tampilan halaman siswa lebih minimalis tanpa efek buram/kaca; arah visual akhir akan dikunci bersama pemilik produk pada redesign `evolusionx3` di `DESIGN_SYSTEM.md`.

## 006 · Sistem Desain Terpusat Warm Paper 60-30-10 + Cheerful Tangerine, Zero UI CDN, & Modern Web Platform APIs (`@layer`, `<dialog>`, `light-dark()`, `@container`) over Tema Gelap Multi-Aksen Biru/Ungu + Bootstrap 5.3 + Font Awesome CDN + Modal `div` Manual · 2026-11-26 · Accepted
Status: Accepted
Why: Menyatukan 4 nilai `--primary` dan 3 latar gelap yang terpecah menjadi satu sumber kebenaran (`tokens.css`, `siab1-core.css`, `icons.css`) dengan kontras kertas hangat yang nyaman untuk ujian jangka panjang, menghapus seluruh ketergantungan UI CDN (Bootstrap 5.3, Font Awesome, Google Fonts), menyingkirkan konflik CSS/workaround modal Bootstrap serta `backdrop-filter`/animasi `infinite` dekoratif, dan menyelaraskan palet Web dengan Android Native Kiosk (`Theme.MaterialComponents.Light.NoActionBar`).
Trade-off: `static/css/icons.css` berukuran ~66 KB *uncompressed* (~8,4 KB gzip) untuk mempertahankan kompatibilitas mundur 251 class `.fa-*` di seluruh template dan 28 bundle JS tanpa mengubah string markup di modul JS; selain itu perlu mempertahankan blok fallback `@supports not (color: light-dark(#fff, #000))` serta listener bounding-rect pada `<dialog closedby="any">` untuk Android WebView/browser lama (`minSdk 26`).

## Template Keputusan Baru
```markdown
## 00N · [Pilihan] over [Alternatif] · YYYY-MM-DD · Proposed
Status: Proposed / Accepted / Replaced by 00N
Why: [Alasan teknis/operasional berbasis bukti].
Trade-off: [Konsekuensi atau biaya yang diterima].
```
