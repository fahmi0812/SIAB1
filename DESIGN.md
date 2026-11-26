# DESIGN.md — SIAB1 (ui6 Charcoal Lime)
Arah: Charcoal Lime — Instrumen Ujian Gelap
Karakter: tegas, fokus, taktis
Dunia: konsol instrumen ruang kontrol ujian malam hari
Momen: kartu metrik angka condensed + aksen pil lime/oranye pada aksi & status aktif
Rasa: fokus tinggi tanpa silau dan cepat dipindai
Palet: merek sendiri (referensi user: Charcoal #0B0B0B + Lime #C6F36B + Orange #F7941D; gelap default, terang opsional)
- Dominan 60% — #0B0B0B — ground utama gelap (mode terang opsional: #F4F4F0)
- Sekunder 30% — #1A1A1A — permukaan kartu, sidebar, modal (mode terang opsional: #FFFFFF)
- Aksen 10% — #C6F36B — CTA primer, item navigasi aktif, status valid/sukses (mode terang opsional: #3F6212)
Field: gelap #0B0B0B / ink #F5F5F2; kartu #1A1A1A / ink #F5F5F2; pil lime #C6F36B / ink #111111; pil oranye #F7941D / ink #111111; mode terang #F4F4F0 / ink #111111
Ruang: margin luar lega di sekitar grid kartu 20px, tanpa drop-shadow dekoratif atau gradien latar; badge/ikon dekoratif dikurangi sehingga angka & aksi primer langsung menonjol
Token:
- #0B0B0B — ground utama gelap (`--bg-canvas`)
- #1A1A1A — permukaan kartu/sidebar/modal gelap (`--bg-surface`)
- #242424 — permukaan naik/input/pil sekunder gelap (`--bg-surface-elevated`)
- #F5F5F2 — teks primer gelap & pil netral (`--text-primary`)
- #C6F36B — aksen primer lime (CTA, nav aktif, status sukses/valid gelap) (`--accent`)
- #F7941D — aksen sekunder oranye (peringatan, seri data sekunder, badge) (`--accent-secondary`)
- #FF5A4E — status merah bahaya/pelanggaran gelap (`--danger`)
- #111111 — teks kontras di atas aksen gelap & teks primer terang (`--on-accent` / `--text-primary-light`)
- #F4F4F0 — ground utama mode terang opsional (`--bg-canvas-light`)
- #FFFFFF — permukaan kartu mode terang opsional & teks di atas aksen terang (`--bg-surface-light`)
- #3F6212 — aksen primer lime-gelap mode terang (kontras >= 4.5:1 di atas putih & surface-alt) (`--accent-light`)
- #92400E — aksen oranye-gelap mode terang (kontras >= 4.5:1 di atas putih & surface-alt) (`--accent-secondary-light`)
- #B91C1C — status merah mode terang (kontras >= 4.5:1) (`--danger-light`)
Netral:
- --text-muted: tint #F5F5F2 62% (efektif #9A9A96)
- --border: tint #F5F5F2 18% (efektif #2E2E2E)
- --surface-alt-light: tint #111111 6% (efektif #EAEAE4)
- --border-light: tint #111111 16% (efektif #D6D6CE)
- --text-muted-light: tint #111111 65% (efektif #5A5A55)
Tipografi: Oswald (display; self-hosted OFL), system-ui (body)
Signature: Kartu permukaan arang #1A1A1A ber-radius 20px tanpa shadow dengan heading condensed uppercase Oswald, ikon sidebar dalam lingkaran, dan tombol/filter berbentuk pil

## Kontrak Interaksi

```behavior-contract
{
  "initial": [
    {
      "id": "admin-sidebar-present",
      "label": "dashboard admin memuat #main-sidebar",
      "kind": "exists",
      "selector": "#main-sidebar",
      "expected": true
    },
    {
      "id": "mobile-toggle-closed",
      "label": "toggle menu mobile tertutup saat dimuat (aria-expanded=false)",
      "kind": "attr-equals",
      "selector": "#mobile-menu-toggle",
      "attr": "aria-expanded",
      "expected": "false"
    },
    {
      "id": "exam-navigator-present",
      "label": "halaman ujian memuat #navigator-modal atau tombol primer .btn-primary",
      "kind": "exists",
      "selector": "#navigator-modal, .btn-primary",
      "expected": true
    }
  ],
  "actions": [
    {
      "id": "theme-toggle-changes-data-theme",
      "label": "klik #sidebar-theme-toggle mengubah data-theme pada html ke mode terang",
      "kind": "click-then-attr",
      "click": "#sidebar-theme-toggle",
      "selector": "html",
      "attr": "data-theme",
      "expected": "light"
    },
    {
      "id": "mobile-menu-toggle-opens-sidebar",
      "label": "klik #mobile-menu-toggle membuka sidebar (aria-expanded=true)",
      "kind": "click-then-attr",
      "click": "#mobile-menu-toggle",
      "selector": "#mobile-menu-toggle",
      "attr": "aria-expanded",
      "expected": "true"
    }
  ]
}
```

## Pre-mortem: 3 Jebakan AI-Slop Spesifik SIAB1

1. **Aksen lime meluber >10% layar atau dipakai sebagai teks di mode terang sehingga kontras hancur.**
   - *Pencegahan:* Batasi `#C6F36B` hanya untuk CTA primer, item navigasi aktif, dan indikator status valid/sukses di mode gelap dengan tinta `#111111`. Di mode terang, wajib beralih ke `#3F6212` dengan tinta `#FFFFFF` (kontras >= 4.5:1) — jangan pernah memakai `#C6F36B` sebagai warna teks atau latar kartu penuh. Terapkan struktur komponen nyata (pil aksi/badge status) dari pola shadcn/ui pill button & badge varian tunggal.
2. **Residual Warm Paper atau hex hardcoded di inline `<style>` dan konfigurasi Chart.js sehingga mode gelap belang.**
   - *Pencegahan:* Audit seluruh inline `<style>` pada template `admin/`, `student/`, dan `seb/`, serta `Chart.js` palette di script admin, agar membaca token CSS `--bg-*`, `--text-*`, `--border`, dan `--accent*` dari `tokens.css` (bukan hex statis Warm Paper atau Bootstrap). Gunakan pola card container tanpa shadow (`border: 1px solid var(--border)`, `border-radius: 20px`) agar transisi gelap/terang seragam.
3. **Efek glow, `backdrop-filter`, atau animasi berat merusak performa Android WebView low-RAM saat ujian.**
   - *Pencegahan:* Nol `backdrop-filter`, nol `box-shadow` berlapis/glow, dan nol animasi `infinite` dekoratif di seluruh CSS maupun template siswa/kiosk (`DESIGN_SYSTEM.md` & Android WebView constraint). Gunakan komponen statis datar dengan kontras solid dan `<dialog>` native ringan.

### Modern Web Guidance

- **Sumber konsultasi:** `cli` (`node /home/fahmi/.lumitome/src/harness/mwg-consult.mjs consult ...`) — runtime saja, tanpa mengimpor file MWG ke repositori.
- **Query 1 (`dark mode color-scheme`):**
  - `component-specific-light-dark-theme` — *Component-specific light/dark themes*
  - `dark-mode-toggle` — *Dark mode toggles*
  - `dark-mode` — *Dark mode*
  - *Jebakan yang dihindari:* tidak memaksa `color-scheme` pada elemen tanpa background (berisiko mencampur pasangan warna teks/latar antar skema), tidak mengandalkan class `.dark` JS semata untuk branching awal (pakai `<meta name="color-scheme">` + skrip inline anti-FOUC sinkron di `<head>`), dan menjaga state `light-dark()` / token agar tidak ter-snapshot ke anak lewat `@property` bertipe `<color>`.
- **Query 2 (`font loading`):**
  - `performance` — *Performance* (Critical Rendering Path & Web Fonts Optimization)
  - `visually-stable-font-fallbacks` — *Visually Stable Font Fallbacks*
  - `visually-stable-mixed-fonts` — *Visually Stable Mixed Fonts*
  - *Jebakan yang dihindari:* self-host `static/fonts/oswald-600.woff2` (12.7 KB, subset `latin`, OFL 1.1) tanpa CDN eksternal; gunakan `<link rel="preload" href="/static/fonts/oswald-600.woff2" as="font" type="font/woff2" crossorigin>` (wajib `crossorigin` meski same-origin) dan `font-display: swap` + `font-size-adjust: from-font` (dengan fallback `Arial`/`sans-serif`) agar tidak terjadi FOIT maupun CLS saat heading condensed Oswald dimuat.
