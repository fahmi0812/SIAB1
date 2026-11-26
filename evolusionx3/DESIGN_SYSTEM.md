# DESIGN SYSTEM — SIAB1

> Dokumen sistem desain terpadu **Warm Paper 60-30-10 + Cheerful Tangerine** pasca-redesign `evolusionx3`, terverifikasi langsung dari `static/css/tokens.css`, `static/css/siab1-core.css`, `static/css/icons.css`, `static/css/*.css`, `templates/**/*.html`, `templates/admin/layout.html`, `templates/admin/_sidebar.html`, `static/js/admin-core.js`, `static/js/api.js`, `static/js/modern-modals.js`, dan `android-kiosk/app/src/main/res/`.

---

## 1. Single Source of Truth & Arsitektur Token

Seluruh antarmuka web SIAB1 kini mengacu pada satu fondasi stylesheet terpusat (menggantikan 4 nilai `--primary` dan 3 latar gelap yang sebelumnya terpecah):

- **`static/css/tokens.css`** — deklarasi `@layer reset, tokens, base, components, utilities;`, color primitives light/dark, semantic tokens berbasis `light-dark()`, fallback WebView lama, skala tipografi, spacing, radius, elevasi, dan `--target-size`.
- **`static/css/siab1-core.css`** — reset berlayer, base typography & layout (`100dvh`, `scroll-padding-bottom`, `:focus-visible`, `[inert]`, `prefers-reduced-motion`), komponen terpadu (native `<dialog>`, tombol, form, `.toggle-switch` terkonsolidasi, card, badge, alert, empty-state, toast container, `@container` responsive tables), serta utility classes (termasuk `.cv-auto`).
- **`static/css/icons.css`** — sistem ikon lokal berbasis CSS `mask-image` SVG inline yang mencakup **251/251** ikon `.fa-*` (termasuk utilitas ukuran `.fa-xs` s.d. `.fa-5x`, `.fa-4x`/`.fa-5x` tersedia penuh) di seluruh template dan 13 bundle JS aktif (`0` ketergantungan CDN Font Awesome).

### Palet 60-30-10: Warm Paper + Cheerful Tangerine (Zero Biru/Ungu)

Proporsi visual dirancang untuk keterbacaan ujian jangka panjang (60% canvas Warm Paper `#FAF8F5` / `#161513`, 30% surface & struktur `#FFFFFF` / `#F3EFE8`, 10% aksen fungsional Cheerful Tangerine `#EA580C` / `#F97316` + warna semantik). Seluruh aksen biru dan ungu legacy telah dihapus.

| Peran / Semantic Token | Light Default (Warm Paper) | Dark Opt-In (Warm Charcoal) | Catatan Penggunaan |
| :--- | :--- | :--- | :--- |
| `--bg-main` | `#FAF8F5` | `#161513` | Canvas utama halaman (`60%`). |
| `--bg-surface` | `#FFFFFF` | `#1F1D1A` | Kartu soal, panel, modal `<dialog>`, sidebar (`30%`). |
| `--bg-surface-alt` | `#F3EFE8` | `#2A2723` | Surface sekunder, header tabel, chip, area input. |
| `--bg-surface-hover` | `#ECE6DC` | `#34302B` | State hover item daftar / baris tabel. |
| `--border-subtle` / `--border-strong` | `#E8E3DA` / `#D5CCC0` | `#3A3630` / `#4E4941` | Garis pemisah struktural dan `--edge-lip`. |
| `--text-primary` | `#1E201E` | `#F5F2EC` | Teks soal, judul, label utama. |
| `--text-secondary` / `--text-muted` | `#57534E` / `#78716C` | `#B5AEA4` / `#8E877D` | Metadata, subjudul, hint. |
| `--cta-primary` / `--cta-primary-bright` | `#EA580C` / `#F97316` | `#F97316` / `#FB923C` | Aksi utama, item aktif, fokus (`10%`, hover `#C2410C` / `#EA580C`). |
| `--status-green` (Success) | `#16A34A` | `#22C55E` | Jawaban tersimpan, status aktif, lulus. |
| `--status-amber` (Warning) | `#D97706` | `#F59E0B` | Ragu-ragu, peringatan koneksi, tenggat. |
| `--status-red` (Danger) | `#DC2626` | `#EF4444` | Pelanggaran, error sinkronisasi, hapus/logout. |
| `--status-teal` (Info/Teal) | `#0D9488` | `#14B8A6` | Informasi netral & status pendukung non-biru. |

### Mekanisme Tema & Kompatibilitas WebView
- **Mode Default & Opt-in**: Light (`Warm Paper`) aktif secara default. Dark (`Warm Charcoal`) bersifat opt-in melalui `[data-theme="dark"]`, `.dark`, atau `body.dark`, dipersistensikan di `localStorage('siab1_theme')` (diinisialisasi sebelum render pertama di `<head>` agar bebas flash).
- **Platform Color Scheme**: `<meta name="color-scheme" content="light dark">`, properti CSS `color-scheme`, `accent-color: var(--cta-primary)`, dan fungsi `light-dark(...)` untuk seluruh semantic token.
- **Fallback Android WebView & Persyaratan Minimum `@layer`**: Blok `@supports not (color: light-dark(#fff, #000))` di `tokens.css` memetakan ulang seluruh semantic token untuk browser/WebView `< Chrome 123`. Namun karena `tokens.css` dan `siab1-core.css` memakai CSS `@layer`, persyaratan minimum browser yang didukung secara penuh adalah **Chrome / Android WebView 99+**.
- **Backward Compatibility Aliases**: Variabel legacy (`--primary`, `--secondary`, `--bg-card`, `--dark-bg`, dll.) dipertahankan di `tokens.css` sebagai alias ke semantic tokens agar modul CSS/JS lama tetap konsisten.

---

## 2. Tipografi, Spacing, Radius & Modern Web Platform Patterns

- **Font Stack Lokal (Zero Google Fonts CDN)**:
  - Sans (`--font-sans`, `--font-display`): `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`
  - Monospace (`--font-mono`): `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace`
  - Angka stabil: `font-variant-numeric: tabular-nums` diterapkan pada timer ujian, nomor soal, metrik monitoring, skor, dan tabel angka.
- **Skala Tipografi (`tokens.css`)**: `--text-xs` (`0.75rem`), `--text-sm` (`0.875rem`), `--text-base` (`1rem`), `--text-lg` (`1.125rem`), `--text-xl` (`1.25rem`), `--text-2xl` (`1.5rem`), `--text-3xl` (`1.875rem`).
- **Skala Spacing (basis 4px)**: `--space-1` (`0.25rem`/4px) hingga `--space-12` (`3rem`/48px).
- **Border Radius**: `--radius-sm` (`8px`), `--radius-md` (`12px`), `--radius-lg` (`16px`), `--radius-xl` (`20px`), `--radius-pill` / `--radius-full` (`9999px`).
- **Elevasi Datar**: `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`, dan `--edge-lip` (`0 2px 0 0 var(--border-strong)`) — tanpa glassmorphism.

### Modern Web Guidance Patterns Terpasang
1. **CSS `@layer`**: Urutan kaskade eksplisit `@layer reset, tokens, base, components, utilities;` mencegah konflik spesifisitas antar stylesheet halaman dan komponen inti.
2. **Native `<dialog>` Modal**: `#navigator-modal` (`templates/student/exam.html`), `#start-modal` & `#logout-modal` (`templates/student/dashboard.html`) memakai elemen `<dialog>` dengan `showModal()`/`close()`, atribut `closedby="any"` + fallback bounding-rect light-dismiss untuk browser yang belum mendukung `closedby`, serta `overscroll-behavior: contain`.
3. **Viewport Dinamis & Safe Area**: `min-block-size: 100dvh`, `--safe-top` / `--safe-bottom` (`env(safe-area-inset-*)`), dan `scroll-padding-bottom` pada `html` untuk mencegah kontrol terfokus tertutup bar navigasi WebView/mobile.
4. **Target Sentuh Adaptif**: `--target-size: 24px` untuk pointer presisi (WCAG 2.5.8) dan otomatis melebar menjadi `44px` pada `@media (pointer: coarse)` (WCAG 2.5.5).
5. **`@container` Responsive Tables**: `.table-container` / `.table-responsive` mendeklarasikan `container-type: inline-size` dengan aturan `@container (inline-size < 560px)` dan dukungan `data-label` untuk reflow tabel tanpa bergantung hanya pada viewport global.
6. **Performa Rendering & Aksesibilitas Gerak**:
   - Class utilitas `.cv-auto` (`content-visibility: auto; contain-intrinsic-size: auto 4.5rem;`) pada `siab1-core.css` dan `monitoring.css` untuk daftar/baris panjang.
   - **Zero `backdrop-filter` & Zero Hex Biru/Ungu Lama** di seluruh stylesheet, template web, maupun seluruh modul JS runtime (`static/js/`).
   - **Zero animasi `infinite` dekoratif** (partikel, pulse/float/shimmer dihapus; hanya indikator loading fungsional `.fa-spin`/`.spinner` yang tetap dibatasi oleh `@media (prefers-reduced-motion: reduce)`).
   - `[inert]` dimming dan `:focus-visible` ring (`2px solid var(--cta-primary)`).

---

## 3. Dependensi Aset & Kebijakan CDN

- **Zero UI CDN**: Bootstrap 5.3, Font Awesome CDN (`cdnjs`), dan Google Fonts CDN (`fonts.googleapis.com`) telah dihapus sepenuhnya dari seluruh **27 template web**.
- **Ikon Lokal (`static/css/icons.css`)**: 251/251 ikon `.fa-*` dirender lokal melalui SVG `data:image/svg+xml` pada CSS `mask-image` (`~66 KB` uncompressed / `~8,4 KB` gzip), mempertahankan kompatibilitas penuh dengan seluruh markup dan 13 bundle JS aktif di `scripts/frontend_bundle_registry.csv`.
- **CDN Fungsional Tersisa (Khusus Panel Admin/Analitik)**:
  - `Chart.js` — hanya dimuat di `admin/violations.html`, `admin/analytics.html`, `admin/system-monitor.html` (`4.4.0`), `admin/exam-analytics.html`, dan `admin/activity.html`.
  - `Cropper.js` (`1.6.1`) — hanya dimuat di `admin/settings.html`, `admin/exam-builder.html`, `admin/exams.html`, `admin/media.html`, `admin/violations.html`, dan `admin/exam-analytics.html`.
- **Halaman Siswa (`student/*`)**: 100% bebas CDN eksternal (aman pada jaringan ujian terisolasi / intranet / Kiosk).

---

## 4. Inventarisasi Layar Web & Android Native Kiosk

### 4.1 Template Web (`templates/` — 27 file + Konsolidasi Admin Shell & Deep Modules)
Seluruh 27 template dan 6 CSS spesifik halaman (`admin.css`, `admin/monitoring.css`, `student.css`, `exam.css`, `exam-builder.css`, `responsive.css`) telah dimigrasikan ke `tokens.css` + `siab1-core.css` + `icons.css` (`empty-state.css`, `notifications.css`, dan `utilities.css` dilebur ke `siab1-core.css`, termasuk konsolidasi komponen `.toggle-switch`):
- **Admin Shell & Deep Modules**: `templates/admin/layout.html` + partial SSR `templates/admin/_sidebar.html` + `static/js/admin-core.js` menjadi satu sumber shell admin (menggantikan `templates/base.html`, `static/components/sidebar.html`, dan `sidebar-loader.js` pada 18 halaman admin bersidebar yang mewarisi `layout.html` + 1 halaman login standalone `admin/index.html` = 19 halaman admin; ditambah `layout.html` & `_sidebar.html`). Notifikasi Toast disatukan melalui satu implementasi di `static/js/api.js` (`window.showToast`), sedangkan dialog Modal/Confirm/Prompt disatukan di `static/js/modern-modals.js`. Seluruh aset CSS/JS web (termasuk `auth.js`) dan `static/sw.js` (`CACHE_NAME = 'exam-system-v20261126-ui5'`) diseragamkan menggunakan cache-buster `?v=20261126-ui5`.
- **Student (4)**: `student/index.html` (login), `student/dashboard.html` (daftar/join ujian + native `<dialog>` `#start-modal`, `#logout-modal`), `student/exam.html` (pengerjaan ujian + native `<dialog>` `#navigator-modal`, bersih dari ~745 baris inline CSS & blok legacy `#sidebar-panel`/`#question-container`), `student/result.html` (hasil).
- **Admin/Control (21 file = 18 halaman admin bersidebar mewarisi `layout.html` + 1 halaman login standalone `admin/index.html` = 19 halaman admin; ditambah `layout.html` & `_sidebar.html`)**: `admin/layout.html`, `admin/_sidebar.html`, `admin/index.html` (login portal tanpa partikel animasi), `admin/users.html`, `admin/bulk-users.html`, `admin/system-monitor.html`, `admin/seb-builder.html`, `admin/settings.html`, `admin/dashboard.html`, `admin/exam-builder.html`, `admin/exam-templates.html`, `admin/grading.html`, `admin/analytics.html`, `admin/exam-analytics.html`, `admin/activity.html`, `admin/media.html`, `admin/monitoring.html`, `admin/exams.html`, `admin/results.html`, `admin/violations.html`, `admin/account-security.html`.
- **SEB Legacy (2)**: `seb/landing.html`, `seb/downloads.html`.

### 4.2 Layar Native Android Kiosk (`android-kiosk/app/src/main/res/`)
- `values/colors.xml` & `values/themes.xml`: diselaraskan ke palet **Warm Paper + Cheerful Tangerine** dengan `Theme.MaterialComponents.Light.NoActionBar` dan `android:windowLightStatusBar="true"` (`splash_bg #FAF8F5`, `surface #FFFFFF`, `surface_alt #F3EFE8`, `accent #F97316`, `button #EA580C`, `text_dark #1E201E`, `text_muted #57534E`, `input_border #E8E3DA`).
- Layout & Drawable: `activity_splash.xml`, `activity_login.xml`, `dialog_image_preview.xml`, serta drawable (`bg_banner.xml`, `bg_button.xml`, `bg_logo_circle.xml`, `bg_school_logo.xml`, `ic_*.xml`) diperbarui mengikuti palet Warm Paper + Tangerine.

---

## 5. Keputusan Desain Terkunci (`evolusionx3`)

- **Palet & Mode Tema**: Diseragamkan ke **Warm Paper 60-30-10 + Cheerful Tangerine** (Light default + Dark Charcoal opt-in via `localStorage('siab1_theme')`, zero biru/ungu) untuk seluruh portal siswa, admin/guru, dan Android Native Kiosk.
- **Penghapusan UI Framework & CDN UI**: Bootstrap 5.3, Font Awesome CDN, dan Google Fonts CDN dihapus total; digantikan oleh `tokens.css` + `siab1-core.css` + `icons.css` (251 ikon lokal) + system UI fonts.
- **Modern Web & Kiosk Performance**: Mengadopsi CSS `@layer`, native `<dialog>`, `light-dark()` + fallback WebView, `100dvh` + `safe-area-inset`, `--target-size` adaptif, `@container` tables, dan `content-visibility: auto`, sambil menjaga halaman bebas `backdrop-filter` dan animasi `infinite` dekoratif.
- **Catatan Lanjutan**: Self-hosting opsional untuk `Chart.js` dan `Cropper.js` dapat dipertimbangkan pada fase berikutnya jika panel admin harus beroperasi 100% tanpa internet; sisi siswa saat ini sudah 100% bebas CDN eksternal.
