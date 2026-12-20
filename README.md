# SIAB1

[![Production hardening checks](https://github.com/fahmi0812/SIAB1/actions/workflows/production-hardening.yml/badge.svg)](https://github.com/fahmi0812/SIAB1/actions/workflows/production-hardening.yml)
[![License: Proprietary](https://img.shields.io/badge/license-Proprietary-red.svg)](LICENSE)

**Sistem Informasi Asesmen Berintegritas** untuk penyelenggaraan asesmen digital yang terlindungi, terpantau, dan dapat diaudit.

SIAB1 menggabungkan aplikasi kiosk Android, FastAPI untuk control/non-hot-path, Go untuk
enam rute siswa (join, start, submit-answer, auto-save, auto-save-batch, submit), PostgreSQL,
Redis, Celery, serta kontrol SEB/SXB. FastAPI tetap fallback Nginx untuk rute tersebut.

## Kemampuan Utama

- Aplikasi kiosk Android native dengan pembatasan navigasi, screenshot protection, dan origin-bound authentication.
- Manajemen peserta, bank soal, jadwal, sesi, penilaian, analitik, dan laporan.
- Autosave, answer journal, final-submit integrity, reconnect, dan recovery sesi.
- Validasi SEB/SXB, signature policy, rate limiting, CAPTCHA, account lockout, dan audit logging.
- Monitoring real-time, Prometheus, Grafana, alerting, backup, dan recovery tooling.
- Go sebagai writer produksi untuk enam rute siswa; FastAPI menangani control plane dan
  menjadi backup Nginx. Dual-write jawaban dilarang.

## Arsitektur

```text
Android kiosk / browser / Flutter fallback
                    |
             SafeLine -> Nginx
          _________|_________
         |                   |
   Go student hot-path   FastAPI lanes
   (6 routes, 100%)      + FastAPI backup
         |                   |
         +---------+---------+
                   |
            PgBouncer / Redis
                   |
         PostgreSQL / Celery workers
```

Status produksi, fallback, dan target boundary tersedia di
[ARCHITECTURE.md](ARCHITECTURE.md).

## Struktur Repository

| Path | Fungsi |
|---|---|
| `android-kiosk/` | Klien Android native utama |
| `app/` | API, policy, model, service, middleware, dan task FastAPI |
| `go/` | Runtime Go student hot-path (primary untuk enam rute) |
| `flutter_client_code/` | Klien Flutter fallback |
| `templates/`, `static/` | Antarmuka web admin dan peserta |
| `docker/`, `monitoring/` | Container, Nginx, PgBouncer, Prometheus, dan Grafana |
| `scripts/`, `bin/` | Verifikasi, maintenance, backup, recovery, dan observability |
| `tests/` | Regression dan security contract tests |
| `docs/` | Runbook dan checklist aktif |

## Pengembangan Lokal

Persyaratan utama: Python 3.11+, PostgreSQL, dan Redis.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m app.main
```

Alternatif:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## Verifikasi

```bash
python -m compileall app
python scripts/check_security.py
pytest -q
SKIP_HTTP=1 bash scripts/verify_release_gate.sh
```

Untuk Go:

```bash
cd go
go test ./...
go vet ./...
go build ./...
```

Tanpa toolchain Go terpasang, jalankan pemeriksaan yang sama di dalam container:

```bash
docker build --file docker/Dockerfile.go-test --tag siab1-go-test .
docker run --rm siab1-go-test
```

Untuk Android kiosk:

```bash
cd android-kiosk
./gradlew :app:compileDebugKotlin :app:lintDebug
```

## Deployment

Deployment production menggunakan `docker-compose.production.yml`. Database, image, dan Compose project memakai slug `siab1`.
- **IP VPS Produksi**: `103.127.98.49` (Hostname: `Siab12026`, SSH: `ssh root@103.127.98.49`)
- **Domain Publik**: `siab.man1rokanhulu.cloud` (Cloudflare DNS-only)
- **Ingress**: SafeLine CE (Port 80/443) -> Origin Nginx loopback `127.0.0.1:8080`.

Panduan lengkap koneksi SSH, port forwarding / tunneling (SafeLine 9443, Grafana 3000, Prometheus 9090), peta direktori VPS, dan operasi runtime tersedia di [DEPLOYMENT.md](DEPLOYMENT.md). Jangan menjalankan rebuild, migrasi, atau penghapusan volume ketika asesmen aktif.

## Dokumentasi

- [Arsitektur](ARCHITECTURE.md)
- [Deployment](DEPLOYMENT.md)
- [Indeks runbook](docs/README.md)
- [Riwayat ringkas](docs/HISTORY.md)

## Keamanan

Jangan commit `.env`, keystore, certificate, private key, token, hasil asesmen, upload peserta, atau credential lainnya. Laporkan kerentanan secara privat sesuai [SECURITY.md](SECURITY.md), bukan melalui issue publik.

## Lisensi

Proprietary. Hak cipta (c) 2026 fahmi0812. Seluruh hak dilindungi. Penyalinan, modifikasi, dan distribusi memerlukan izin tertulis; lihat [LICENSE](LICENSE).
