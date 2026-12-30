# Changelog: SIAB1 (evolusionx3)

Semua perubahan penting pada proyek SIAB1 dicatat di file ini dengan urutan terbaru di atas (format *Keep a Changelog*).

## [ci-hardening] — 2026-12-30

### Added
- Add weekly Dependabot updates with a 7-day cooldown and a Monday security audit workflow for declared Python deps, pip-audit, govulncheck, cargo audit, and gitleaks.

## [ci-hardening] — 2026-12-29

### Fixed
- Refresh `requirements.runtime.lock` so production pins match declared PyJWT 2.15.1 and Pillow 13.0.0.
- Record a time-bounded accept of CVE-2026-137940 until Pillow 13.1.0 is published, and audit declared requirement files against that acceptlist.
- Build the Rust `irt_worker` binary in CI before pytest so the IRT bridge tests run against the compiled worker.

## [evolusionx3-ui6] — 2026-11-27

### Changed
- Migrasi sistem desain ke **Charcoal Lime** (`?v=20261127-ui6`, `DECISIONS.md` #008): tema gelap default (`#0B0B0B` canvas, `#1A1A1A` kartu `20px` tanpa shadow dekoratif, `#C6F36B` aksen pil lime, `#F7941D` oranye) + mode terang opsional (`#F4F4F0` / `#FFFFFF` / `#3F6212`), font display self-hosted `Oswald` OFL 1.1 (`static/fonts/oswald-600.woff2`), dan geometri tombol/filter berbentuk pil.
- Pembaruan 18 halaman panel admin bersidebar (`?v=20261127-ui6`), pembacaan token CSS aktif dinamis lewat `cssVar` pada 5 halaman Chart.js (`analytics`, `violations`, `system-monitor`, `exam-analytics`, `activity`), pembersihan overlay `rgba` Warm Paper ke `var(--overlay-bg)` serta perbaikan kontras checkbox `users.html` dan scroll tabel mobile `360px` di `exams.html` (tanpa mengubah CSS cetakan kertas PDF/Word).
- Penyelarasan Android Native Kiosk (`android-kiosk/app/src/main/res/`) ke **Charcoal Lime** (`Theme.MaterialComponents.NoActionBar`, `windowLightStatusBar=false`, pil `bg_button` `999dp` + teks `@color/on_accent`, `bg_input` `14dp` `#242424`, `bg_banner` `20dp` `#1A1A1A`, serta kontras teks `@color/text_primary` / `@color/text_secondary` di seluruh layout).
- Pembaruan 4 file tes pengunci cache-buster (`ui5` → `ui6`) dan *Living Docs* (`DECISIONS.md` #008, `DESIGN_SYSTEM.md`, `CHANGELOG.md`).

## [evolusionx3-ui5] — 2026-11-26

### Changed
- Penyederhanaan arsitektur UI/UX (`ui5`): konsolidasi 28 menjadi 13 bundle JS aktif, pewarisan Jinja2 `templates/admin/layout.html` + partial SSR `templates/admin/_sidebar.html` + `static/js/admin-core.js` untuk 18 halaman admin bersidebar yang mewarisi `layout.html` + 1 halaman login standalone `admin/index.html` (= 19 halaman admin; ditambah `layout.html` & `_sidebar.html`), penyatuan Toast di `static/js/api.js` dan Modal/Confirm/Prompt di `static/js/modern-modals.js`, peleburan `empty-state.css`/`notifications.css`/`utilities.css`/`.toggle-switch` ke `static/css/siab1-core.css`, serta penyeragaman cache-buster `?v=20261126-ui5` (termasuk `auth.js` dan `static/sw.js` `CACHE_NAME = 'exam-system-v20261126-ui5'`).

## [evolusionx3-ui4] — 2026-11-26

### Fixed
- Perbaikan kontras warna WCAG (Light & Dark Warm Charcoal) di `tokens.css` dan halaman terkait, mitigasi XSS pada render toast, serta perluasan area tap target minimum `44px` pada kontrol interaktif mobile (`?v=20261126-ui4`).

## [evolusionx3-ui-redesign] — 2026-11-26

### Added
- Fondasi sistem desain terpusat: `static/css/tokens.css` (palet **Warm Paper 60-30-10 + Cheerful Tangerine** Light default & Warm Charcoal Dark opt-in, `@layer` dengan syarat minimum Chrome/Android WebView 99+, `light-dark()` + fallback `@supports not`, `--target-size` adaptif `24px`/`44px`), `static/css/siab1-core.css` (`100dvh` + `env(safe-area-inset-*)`, `scroll-padding-bottom`, native `<dialog>`, `@container` responsive tables, `.cv-auto`, `tabular-nums`), dan `static/css/icons.css` (251/251 ikon `.fa-*` lokal via SVG `mask-image`, termasuk `.fa-4x`/`.fa-5x`).
- Elemen native `<dialog>` dengan `closedby="any"` + fallback bounding-rect dan `overscroll-behavior: contain` untuk `#navigator-modal` (`templates/student/exam.html`) serta `#start-modal` dan `#logout-modal` (`templates/student/dashboard.html`).
- Pembaruan *living docs* (`DESIGN_SYSTEM.md`, `DECISIONS.md` #006, `CHANGELOG.md`, `ROADMAP.md`) sesuai hasil implementasi redesign UI/UX.

### Changed
- Migrasi seluruh 27 template web (`base.html`, 4 `student/`, 20 `admin/`, 2 `seb/`), 9 file CSS existing, `static/components/sidebar.html`, `static/sw.js` (`CACHE_NAME = 'exam-system-v20261126-ui3'`), serta seluruh aset CSS/JS UI dengan cache-buster `?v=20261126-ui3` (catatan: `auth.js` tetap `?v=20260226-hotfix1` di `sw.js`) dan seluruh modul JS runtime (0 `backdrop-filter`, 0 hex biru/ungu lama) ke token Warm Paper + Cheerful Tangerine.
- Penyelarasan resource Android Native Kiosk (`android-kiosk/app/src/main/res/values/colors.xml`, `themes.xml`, layout, dan drawable) ke palet Warm Paper + Tangerine dengan `Theme.MaterialComponents.Light.NoActionBar` dan `windowLightStatusBar="true"`.

### Removed
- Penghapusan total CDN Bootstrap 5.3, Font Awesome 6.4.0 CDN, dan Google Fonts CDN dari seluruh template web (hanya menyisakan CDN fungsional `Chart.js` dan `Cropper.js` di panel admin terkait).
- Penghapusan seluruh deklarasi `backdrop-filter` serta animasi `infinite` dekoratif (partikel `.circles`, pulse, float, shimmer) di web CSS & template.
- Pemangkasan ~745 baris inline CSS serta blok kompatibilitas legacy duplikat (`#sidebar-panel`/`#question-container`) dari `templates/student/exam.html`.

## [evolusionx3-baseline] — 2026-11-26

### Added
- Pembuatan paket dokumentasi hidup 12 file di `evolusionx3/` (`PRD.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `DESIGN_SYSTEM.md`, `API_SPEC.md`, `SECURITY.md`, `TESTING.md`, `CODE_STYLE.md`, `CHANGELOG.md`, `ROADMAP.md`, `DECISIONS.md`, `AGENTS.md`) berdasarkan audit terverifikasi terhadap kode web, Go hot-path, Android Native Kiosk, dan konfigurasi produksi SIAB1.

### Changed
- Optimasi performa halaman ujian web siswa: penyesuaian interval `AnswerSyncWorker` menjadi 30 detik dengan *jitter*, `AnswerJournalWorker` menjadi 45 detik dengan *race-safe flush*, *jitter* reconnect WebSocket beserta pemulihan otomatis saat *online*, serta penghapusan `backdrop-filter` dan animasi `infinite` di sisi siswa.
- Tuning container PostgreSQL produksi (`memory: 3584M`, `shared_buffers=1024MB`, `shm_size: 1280mb`, `work_mem=8MB`) untuk menampung lonjakan koneksi ujian serentak tanpa tekanan RAM berlebih.
- Optimasi lokal APK Native Kiosk (`android-kiosk`): pemisahan penyimpanan `siab1_runtime_state` dari `siab1_secure`, *offload* I/O bridge ke background executor `io` dengan *ring buffer* maksimal 200 entri jurnal jawaban, serta input username anti-*auto-space* pada layar login.

### Fixed
- Pembersihan 3 file Docker/Nginx berstatus 0-referensi di repositori lokal (`nginx.production.conf.bak_20260311_210504`, `Dockerfile.flutter`, `healthcheck.py`) serta pembersihan cache dan image Docker tak terpakai di VPS tanpa menyentuh volume data ujian.

## How to log a change
- Tambahkan entri **sebelum** membuat commit (atau dalam commit yang sama).
- Kelompokkan baris di bawah `Added`, `Changed`, atau `Fixed`.
- Tulis 1 baris ringkas per perubahan yang mudah dipahami manusia, tanpa menyertakan secret atau nilai `.env`.
- Jika item pada `ROADMAP.md` selesai, centang item tersebut bersamaan dengan pencatatan di file ini.
