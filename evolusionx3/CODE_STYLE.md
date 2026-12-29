# Standar Gaya Kode: SIAB1 (evolusionx3)

Dokumen ini menetapkan konvensi penulisan kode lintas stack di SIAB1 agar perubahan tetap seragam, aman bagi performa perangkat ujian, dan mudah diaudit.

## 1. Status Linter & Konfigurasi Root

Secara jujur dicatat bahwa repositori SIAB1 saat ini **tidak memiliki** file konfigurasi linter/formatter terpusat di root (`pyproject.toml`, `ruff.toml`, `.flake8`, `.eslintrc*`, maupun `Makefile` tidak ada di repo).

Penjagaan kualitas kode dilakukan melalui alat verifikasi aktual yang terpasang di CI dan `scripts/`:
- **Python:** `python3 -m pytest -q tests`, `python3 -m py_compile ...`, `python3 scripts/check_security.py`
- **Frontend JS:** `bash scripts/verify_frontend_bundles.sh`, `node --check ...`
- **Go:** `gofmt`, `go vet ./...`, `go test ./...`
- **Android Kotlin:** `./gradlew :app:compileDebugKotlin :app:lintDebug --no-daemon`
- **Shell:** `bash -n ...`, `shellcheck -S error ...`

## 2. Tabel Naming Convention per Stack

| Stack | Lokasi | Konvensi Penamaan | Aturan Struktural |
| :--- | :--- | :--- | :--- |
| **Python (FastAPI)** | `app/` | Fungsi/variabel/file: `snake_case`; kelas ORM & Pydantic: `PascalCase`; konstanta: `UPPER_SNAKE` | Indentasi 4 spasi; explicit return type pada fungsi/endpoint publik; urutan import: `stdlib` → `third-party` → `app.*` |
| **Database (PostgreSQL)** | `app/models/`, `docker/init.sql`, `app/migrations/` | Tabel: jamak `snake_case`; FK: `<table>_id`; timestamp: `*_at` (UTC); index: `idx_<table>_<cols>`; unique: `uq_<table>_<cols>` | Setiap perubahan skema wajib tercatat di `DATA_MODEL.md` & migrasi (jangan alter manual di produksi) |
| **Frontend JS/CSS** | `static/js/`, `static/css/` | File modul: `kebab-case.js` / `kebab-case.css`; variabel/fungsi JS: `camelCase`; konstanta: `UPPER_SNAKE`; CSS token: `--kebab-case` | **DILARANG** mengedit 28 file bundle hasil generate langsung; edit modul sumber lalu rebuild + verifikasi |
| **Go (Hot-Path)** | `go/internal/{admin,audit,auth,config,exam,httpserver,persistence,security,student}/` | Idiomatik Go (`gofmt` + `go vet`); export `PascalCase`, internal `camelCase`; file `snake_case.go` & `*_test.go` | Dependency injection lewat struct `deps` / constructor eksplisit; paritas payload JSON wajib sama dengan FastAPI |
| **Kotlin (Android Kiosk)** | `android-kiosk/app/src/main/java/id/siab1/kiosk/{ui,web,kiosk,net,util}/` | Kelas: `PascalCase`; fungsi/properti: `camelCase`; konstanta: `UPPER_SNAKE`; resource XML: `snake_case` | Target Java 17, ViewBinding aktif; **dilarang** menjalankan I/O disk/enkripsi/jaringan berat di UI thread |

## 3. Aturan Modular Bundle JS (`frontend_bundle_registry.csv`)

SIAB1 menggunakan **28 bundle deterministik** yang terdaftar di `scripts/frontend_bundle_registry.csv` (contoh: `static/js/exam-system.js` dibangun dari `static/js/exam/*.js` lewat `scripts/build_exam_system_bundle.sh`).

- **Selalu** ubah file sumber di `static/js/<feature>/modules/*.js` (atau `static/js/exam/*.js` untuk halaman ujian).
- **Selalu** jalankan `bash scripts/build_<feature>_bundle.sh` lalu `bash scripts/verify_frontend_bundles.sh`.
- **Jangan pernah** mengedit file bundle hasil *concatenate/generate* secara langsung karena akan tertimpa dan menggagalkan `test_frontend_bundle_sync.py`.

## 4. Do & Don't

### Do (Lakukan)
- Pisahkan akses baca dan tulis DB pada FastAPI menggunakan `get_db_read()` untuk query `SELECT` dan `get_db_write()` untuk `INSERT`/`UPDATE`/`DELETE`.
- Jaga fungsi tetap ringkas dan *early return* untuk kondisi error atau otorisasi.
- Offload penulisan state Android (`Prefs`) dan operasi jaringan ke background executor (`submitIo { ... }`) dengan guard status sesi (`examClosed`).
- Gunakan design tokens warna solid dan kontras tinggi dari `DESIGN_SYSTEM.md`.
- Tulis komentar hanya untuk menjelaskan **alasan (*why*)** dan batasan non-trivial, bukan mengulang isi baris kode.

### Don't (Hindari)
- **Jangan** menambahkan `backdrop-filter: blur(...)` atau animasi CSS `infinite` di halaman siswa (`exam.css` / template siswa) karena menyebabkan *lag* GPU dan panas berlebih pada HP Android entry-level.
- **Jangan** menggunakan `EncryptedSharedPreferences` (`siab1_secure`) untuk state runtime yang sering berubah (`answerJournal`, `examState`, `timerSync`); gunakan store non-kripto `siab1_runtime_state`.
- **Jangan** menonaktifkan *security guard*, *rate limit*, atau validasi JWT/SXB demi meloloskan tes.
- **Jangan** menambah dependensi eksternal baru (Python/Go/Android/CDN frontend) tanpa persetujuan eksplisit dan pertimbangan mode offline sekolah.
- **Jangan** meninggalkan `print()` debug, `console.log()` debug, atau kode mati di diff.

## 5. Contoh Before / After dari Kode SIAB1

### Contoh 1 — Python FastAPI: Pemisahan `get_db_write()` vs `get_db_read()` (`app/database.py`)
```python
# BEFORE: Semua endpoint read-only memakai sesi write ke primary/master
@router.get("/api/exams/list")
async def list_exams(db: AsyncSession = Depends(get_db_write)):
    return await fetch_exams(db)

# AFTER: Endpoint SELECT memakai get_db_read() agar dapat diarahkan ke read replica
@router.get("/api/exams/list")
async def list_exams(db: AsyncSession = Depends(get_db_read)):
    return await fetch_exams(db)
```

### Contoh 2 — Android Kotlin: Offload Bridge I/O & Guard `examClosed` (`ExamActivity.kt`)
```kotlin
// BEFORE: Menulis JSONArray ke disk langsung di UI/WebView bridge thread
private fun handleExamState(args: JSONArray) {
    val payload = args.optJSONObject(0) ?: return
    Prefs.examState = payload.toString()
}

// AFTER: Offload ke executor `io` + guard `examClosed` agar UI thread bebas jank
private fun handleExamState(args: JSONArray) {
    if (args.length() == 0 || examClosed || io.isShutdown) return
    val payload = args.optJSONObject(0) ?: return
    submitIo {
        if (examClosed) return@submitIo
        Prefs.examState = payload.toString()
    }
}
```

### Contoh 3 — CSS Halaman Siswa: Token Solid Tanpa `backdrop-filter` (`static/css/exam.css`)
```css
/* BEFORE: Blur GPU-heavy yang membuat Android entry-level panas dan patah-patah */
.exam-modal-overlay {
    background: rgba(15, 23, 42, 0.55);
    backdrop-filter: blur(10px);
}

/* AFTER: Permukaan solid berbasis design token tanpa blur, sesuai DESIGN_SYSTEM.md */
.exam-modal-overlay {
    background: var(--bg-card);
    border: 1px solid var(--border-color);
}
```

## 6. Pemeriksaan Sebelum Commit

Jalankan pemeriksaan berikut sesuai area yang diubah sebelum membuat commit:

```bash
# 1. Wajib jika menyentuh JS frontend
bash scripts/verify_frontend_bundles.sh
node --check static/js/exam-system.js

# 2. Wajib untuk perubahan backend Python (minimal kontrak terkait + full sebelum merge)
python3 -m pytest -q tests/test_native_kiosk_contract.py tests/test_frontend_bundle_sync.py
python3 -m pytest -q tests

# 3. Wajib jika menyentuh folder go/
(cd go && gofmt -l . && go vet ./... && go test ./...)

# 4. Wajib jika menyentuh folder android-kiosk/
(cd android-kiosk && ./gradlew :app:compileDebugKotlin :app:lintDebug --no-daemon)
```
