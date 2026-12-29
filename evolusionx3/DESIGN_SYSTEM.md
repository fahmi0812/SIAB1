# DESIGN SYSTEM — SIAB1

> Dokumen sistem desain terpadu **Charcoal Lime** (Dark-Default + Light-Optional, Oswald Condensed Display & Pill Geometry) pasca-redesign `evolusionx3-ui6` (`?v=20261127-ui6`), mengacu pada `DESIGN.md`, `DECISIONS.md` #008, `static/css/tokens.css`, `static/css/siab1-core.css`, `static/css/icons.css`, `templates/**/*.html`, `static/js/*.js`, dan `android-kiosk/app/src/main/res/`.

---

## 1. Single Source of Truth & Arsitektur Token

Seluruh antarmuka web SIAB1 mengacu pada satu fondasi stylesheet terpusat:

- **`static/css/tokens.css`** — deklarasi `@layer reset, tokens, base, components, utilities;`, palet Charcoal Lime (gelap default + terang opsional), semantic tokens berbasis `light-dark()`, fallback WebView lama, skala tipografi, spacing, radius (`20px` kartu, `9999px` pil), elevasi datar tanpa shadow dekoratif, dan `--target-size`.
- **`static/css/siab1-core.css`** — reset berlayer, base typography & layout (`100dvh`, `scroll-padding-bottom`, `:focus-visible`, `[inert]`, `prefers-reduced-motion`), komponen terpadu (native `<dialog>`, tombol & filter berbentuk pil, form, `.toggle-switch`, kartu `20px`, badge, alert, empty-state, toast container, `@container` responsive tables), serta utility classes (termasuk `.cv-auto`).
- **`static/css/icons.css`** — sistem ikon lokal berbasis CSS `mask-image` SVG inline yang mencakup **251/251** ikon `.fa-*` (`0` ketergantungan CDN Font Awesome), dengan ikon sidebar dalam lingkaran.

### Palet 60-30-10: Charcoal Lime (Dark-Default + Light-Optional)

Proporsi visual dirancang sebagai konsol instrumen ruang kontrol yang tegas dan fokus tanpa silau: **60%** ground utama arang `#0B0B0B` (terang opsional `#F4F4F0`), **30%** permukaan kartu/sidebar/modal `#1A1A1A` (terang opsional `#FFFFFF`), **10%** aksen pil Lime `#C6F36B` / Oranye `#F7941D` (terang opsional `#3F6212` / `#92400E`, kontras WCAG >= 4.5:1).

| Peran / Semantic Token | Dark Default (Charcoal Lime) | Light Optional (`[data-theme="light"]`) | Catatan Penggunaan |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` / `--bg-main` | `#0B0B0B` | `#F4F4F0` | Ground utama halaman (`60%`). |
| `--bg-surface` | `#1A1A1A` | `#FFFFFF` | Kartu `20px` tanpa shadow dekoratif, sidebar, modal `<dialog>` (`30%`). |
| `--bg-surface-elevated` / `--bg-surface-alt` | `#242424` | `#EAEAE4` | Permukaan naik, input, pil sekunder. |
| `--border` / `--border-subtle` | `#2E2E2E` | `#D6D6CE` | Garis pemisah struktural (tint `#F5F5F2` 18% / `#111111` 16%). |
| `--text-primary` | `#F5F5F2` | `#111111` | Teks soal, judul condensed, label utama, seri chart netral. |
| `--text-muted` / `--text-secondary` | `#9A9A96` | `#5A5A55` | Metadata, subjudul, hint, label sumbu Chart.js. |
| `--accent` / `--cta-primary` | `#C6F36B` | `#3F6212` | CTA primer pil, nav aktif, status valid/sukses, seri chart 1 (`10%`). |
| `--on-accent` | `#111111` | `#FFFFFF` | Teks kontras tinggi di atas aksen primer (tombol/pil/checkbox). |
| `--accent-secondary` / `--status-amber` | `#F7941D` | `#92400E` | Aksen sekunder oranye, peringatan, badge, seri chart 2. |
| `--danger` / `--status-red` | `#FF5A4E` | `#B91C1C` | Pelanggaran, error sinkronisasi, hapus/logout, data bahaya chart. |
| `--overlay-bg` | `rgba(11, 11, 11, 0.78)` | `rgba(11, 11, 11, 0.65)` | Scrim backdrop modal/loading non-cetak. |

### Mekanisme Tema, Chart.js & Kompatibilitas WebView
- **Mode Default & Opt-in**: Dark (`Charcoal Lime`) aktif secara default (`color-scheme: dark`). Light opsional diaktifkan melalui `[data-theme="light"]`, dipersistensikan di `localStorage('siab1_theme')` dan diinisialisasi sinkron di `<head>` sebelum render pertama agar bebas FOUC.
- **Chart.js Dinamis (`admin/*`)**: Seluruh 5 halaman Chart.js (`analytics.html`, `violations.html`, `system-monitor.html`, `exam-analytics.html`, `activity.html`) membaca warna aktif lewat helper `cssVar = (k, fb) => getComputedStyle(document.documentElement).getPropertyValue(k).trim() || fb` sehingga seri data, teks, tooltip, dan grid otomatis mengikuti tema gelap/terang.
- **Cetakan Kertas Tetap Terang**: Template ekspor/print PDF & Word di `exams.html`, `results.html`, dan `exam-analytics.html` mempertahankan warna kertas terang agar hasil cetak tetap terbaca dan hemat tinta.
- **Fallback Android WebView & `@layer`**: Blok `@supports not (color: light-dark(#fff, #000))` di `tokens.css` memetakan ulang token untuk WebView lama, sementara `@layer` mensyaratkan minimum **Chrome / Android WebView 99+**.

---

## 2. Tipografi, Geometri Pil & Modern Web Platform Patterns

- **Font Display Self-Hosted (`static/fonts/oswald-600.woff2`)**:
  - `Oswald` (`600`, subset `latin`, lisensi SIL OFL 1.1, ukuran `12.7 KB`), dimuat lokal tanpa Google Fonts CDN menggunakan `<link rel="preload" href="/static/fonts/oswald-600.woff2" as="font" type="font/woff2" crossorigin>`, `@font-face` dengan `font-display: swap`, serta `font-size-adjust: from-font` dengan fallback `Arial, sans-serif` untuk mencegah FOIT maupun CLS pada heading condensed uppercase.
- **Font Body & Angka**:
  - Body (`--font-sans`): `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`.
  - Monospace (`--font-mono`): `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace`.
  - `font-variant-numeric: tabular-nums` pada timer ujian, nomor soal, metrik monitoring, skor, dan tabel angka.
- **Skala Tipografi, Spacing & Geometri**:
  - Skala font: `--text-xs` (`0.75rem`) s.d. `--text-3xl` (`1.875rem`).
  - Skala spacing basis `4px`: `--space-1` (`0.25rem`) s.d. `--space-12` (`3rem`), dengan margin lega di sekitar grid kartu `20px`.
  - Signature geometry: kartu permukaan `#1A1A1A` ber-radius **`20px`** (`--radius-xl`) tanpa drop-shadow dekoratif atau gradien latar; tombol CTA, filter, chip status, dan badge berbentuk **pil (`9999px` / `--radius-pill`)**; ikon sidebar berada di dalam lingkaran.

### Modern Web Guidance Patterns Terpasang
1. **CSS `@layer`**: `@layer reset, tokens, base, components, utilities;` menjaga urutan kaskade bebas konflik spesifisitas.
2. **Native `<dialog>` Modal**: `#navigator-modal` (`student/exam.html`), `#start-modal` & `#logout-modal` (`student/dashboard.html`) memakai `<dialog>` dengan `closedby="any"` + fallback bounding-rect light-dismiss dan `overscroll-behavior: contain`.
3. **Viewport Dinamis & Safe Area**: `min-block-size: 100dvh`, `--safe-top` / `--safe-bottom`, dan `scroll-padding-bottom`.
4. **Target Sentuh Adaptif**: `--target-size: 24px` (WCAG 2.5.8) melebar otomatis ke `44px` pada `@media (pointer: coarse)` (WCAG 2.5.5).
5. **`@container` Responsive Tables**: `.table-container` / `.table-responsive` memakai `container-type: inline-size` + reflow `@container (inline-size < 560px)` dan scroll horizontal responsif pada viewport sempit (`360px`).
6. **Performa Rendering**: `.cv-auto` (`content-visibility: auto`), **0 `backdrop-filter`**, **0 gradien latar/drop-shadow dekoratif**, dan **0 animasi `infinite` dekoratif**.

---

## 3. Dependensi Aset & Kebijakan CDN

- **Zero UI CDN**: Bootstrap 5.3, Font Awesome CDN, dan Google Fonts CDN dihapus total dari seluruh **27 template web**; `Oswald` dan **251 ikon `.fa-*`** disajikan lokal dari `/static/`.
- **CDN Fungsional Tersisa (Khusus Panel Admin/Analitik)**:
  - `Chart.js` — `admin/violations.html`, `admin/analytics.html`, `admin/system-monitor.html` (`4.4.0`), `admin/exam-analytics.html`, `admin/activity.html`.
  - `Cropper.js` (`1.6.1`) — `admin/settings.html`, `admin/exam-builder.html`, `admin/exams.html`, `admin/media.html`, `admin/violations.html`, `admin/exam-analytics.html`.
- **Halaman Siswa (`student/*`)**: 100% bebas CDN eksternal.

---

## 4. Inventarisasi Layar Web & Android Native Kiosk

### 4.1 Template Web (`templates/` — 27 file + Konsolidasi Admin Shell & Deep Modules)
Seluruh 27 template dan stylesheet spesifik halaman menggunakan cache-buster seragam **`?v=20261127-ui6`** (termasuk `static/sw.js` `CACHE_NAME = 'exam-system-v20261127-ui6'`):
- **Admin Shell & Deep Modules**: `admin/layout.html`, `admin/_sidebar.html`, `admin/index.html`, serta 18 halaman admin bersidebar (`activity`, `account-security`, `analytics`, `bulk-users`, `dashboard`, `exam-analytics`, `exam-builder`, `exam-templates`, `exams`, `grading`, `media`, `monitoring`, `results`, `seb-builder`, `settings`, `system-monitor`, `users`, `violations`).
- **Student (4)**: `student/index.html`, `student/dashboard.html`, `student/exam.html`, `student/result.html`.
- **SEB Legacy (2)**: `seb/landing.html`, `seb/downloads.html`.

### 4.2 Layar Native Android Kiosk (`android-kiosk/app/src/main/res/`)
- `values/colors.xml` & `values/themes.xml`: diselaraskan ke palet **Charcoal Lime** dengan `Theme.MaterialComponents.NoActionBar`, `android:windowLightStatusBar="false"`, `android:windowLightNavigationBar="false"`, `splash_bg`/`login_*`/`launcher_bg` `#0B0B0B`, `surface` `#1A1A1A`, `surface_alt` `#242424`, `border` `#2E2E2E`, `primary`/`accent` `#C6F36B`, `primary_dark` `#B5E655`, `on_accent` `#111111`, `accent_orange` `#F7941D`, `text_primary` `#F5F5F2`, `text_secondary` `#9A9A96`, `status_error`/`status_red` `#FF5A4E`, `status_success` `#C6F36B`, `status_warning` `#F7941D`.
- Drawable & Layout: `bg_button.xml` (pil `999dp`, fill `@color/primary`), `bg_input.xml` (fill `@color/surface_alt`, border `@color/border`, radius `14dp`), `bg_banner.xml` (fill `@color/surface`, border `@color/border`, radius `20dp`), `bg_school_logo.xml` (`20dp`), `bg_login_gradient.xml` (solid `#0B0B0B` tanpa gradien), serta `activity_login.xml`, `activity_splash.xml`, dan `dialog_image_preview.xml` dengan teks tombol `@color/on_accent`, teks body `@color/text_primary`, dan hint `@color/text_secondary`.

---

## 5. Keputusan Desain Terkunci (`evolusionx3-ui6`)

- **Palet & Mode Tema**: **Charcoal Lime** (Dark-Default `#0B0B0B`/`#1A1A1A`/`#C6F36B`/`#F7941D` + Light-Optional `#F4F4F0`/`#FFFFFF`/`#3F6212`/`#92400E` via `[data-theme="light"]`) di seluruh portal web dan Android Native Kiosk (`DECISIONS.md` #008).
- **Tipografi & Geometri**: Font display `Oswald` self-hosted OFL 1.1 + `system-ui` body, kartu `20px` tanpa drop-shadow/gradien dekoratif, tombol/badge/filter berbentuk pil, ikon sidebar lingkaran.
- **Performa & Keamanan WebView**: Nol UI CDN, nol `backdrop-filter`, nol animasi `infinite` dekoratif, serta tetap menjaga cetakan ekspor PDF/Word pada format kertas terang.
