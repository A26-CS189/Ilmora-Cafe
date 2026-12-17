# Ilmora Cafe — Gamified Loyalty & Membership Monorepo

Capstone Project Asah 2026 — **Tim A26-CS189 (Ilmora Dev)** untuk mitra UMKM **Ilmora Cafe**.

---

## Struktur Direktori

- `docs/` — Pedoman **Spec-Driven Development (SDD)** (`requirement.md`, `architecture.md`, `api-contract.md`, `design.md`, `task.md`, `agents.md`, `skills.md`). Mulai dari [docs/README.md](./docs/README.md).
- `frontend/` — Aplikasi web React + Vite + Tailwind CSS + Recharts (UI Customer, Kasir, & Admin terhubung ke `backend-web`).
- `backend-web/` — Server Express.js + JWT + PostgreSQL 16 (auth RBAC, menu, transaksi, gamifikasi, bahan/resep, integrasi AI). Ini backend yang dijalankan `docker-compose.yml`.
- `backend-ai/` — Microservice AI Python + FastAPI (rekomendasi, forecasting bahan baku, chatbot). Stateless: payload dikirim `backend-web`.
- `data/` — Workspace Data Science: data sintetis menu, resep/BOM, dan order untuk demo/forecast.

---

## Menjalankan dengan Docker Compose (disarankan)

Prasyarat: Docker dengan plugin Compose.

```bash
# Opsional: salin .env.example menjadi .env bila ingin mengubah port/
# rahasia. Tanpa .env pun compose memakai default pengembangan lokal.
cp .env.example .env

docker compose up -d --build
```

Empat service yang naik:

| Service | Alamat lokal | Keterangan |
|---|---|---|
| `frontend` | http://localhost:5173 | UI (nginx) |
| `backend-web` | http://localhost:3000 | API Express (`GET /health` untuk cek hidup) |
| `backend-ai` | http://localhost:8000/health | FastAPI (dokumentasi di `/docs`) |
| `postgres` | localhost:5432 | PostgreSQL 16, database `ilmora_cafe` |

Saat `backend-web` dijalankan (`npm start`), `scripts/db-setup.js` otomatis
menjalankan seluruh skrip di `backend-web/sql/` (`schema.sql`, `patch-ds-view.sql`,
`seed.sql`, `migrate-002.sql`, `seed-002.sql`, `migrate-003.sql`) secara aman dan
idempoten. Untuk mulai bersih dari nol (menghapus seluruh isi database lokal):

```bash
docker compose down -v   # PERINGATAN: menghapus volume pgdata
docker compose up -d --build
```

### Seed data DS (menu, bahan, resep, riwayat order sintetis)

Setelah stack naik, isi database dengan data tim DS dari folder `data/`:

```bash
docker compose exec backend-web node scripts/seed-ds.js
```

Skrip ini mengisi 21 menu, 22 bahan, resep/BOM per menu, dan riwayat
order **sintetis** (2.782 order, 1 Agu 2026–31 Mei 2027) beserta
`stock_movements` pemakaian bahan, sehingga view
`v_ds_ingredient_usage_daily` terisi untuk forecast. Stok awal bahan yang
baru dibuat adalah stok **dummy** turunan laju pemakaian rata-rata
(bukan stok asli kafe; sebagian sengaja kritis agar alert forecast
terpicu). Skrip aman dijalankan ulang: menu/bahan/resep yang sudah ada
tidak diduplikasi dan riwayat order hanya dimasukkan sekali.

### Akun demo dan admin

Akun demo bawaan dari `backend-web/sql/seed.sql`: `admin@ilmora.id` / `admin123`, `kasir@ilmora.id` / `kasir123`, `andara@student.ac.id` / `member123`. Anda juga dapat mendaftarkan member baru lewat UI `/login` atau endpoint register:

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Demo Member","email":"demo@ilmora.local","password":"demo123456"}'
```

Register selalu menghasilkan role `member`. Untuk menjadikan akun
tersebut `admin` (atau `kasir`), ubah manual lewat SQL:

```bash
docker compose exec postgres psql -U ilmora -d ilmora_cafe \
  -c "UPDATE users SET role = 'admin' WHERE email = 'demo@ilmora.local';"
```

Setelah itu login ulang agar token JWT membawa role baru.

Catatan keamanan: default `JWT_SECRET`, `DS_API_KEY`, dan
`POSTGRES_PASSWORD` di compose/`.env.example` hanya untuk pengembangan
lokal/demo. Ganti lewat `.env` sebelum dipakai di luar mesin lokal.

### Pengembangan lokal tanpa Docker penuh

```bash
docker compose up postgres -d          # database saja
cd backend-web && npm ci              # isi backend-web/.env dari backend-web/.env.example
npm run db:setup                      # jalankan schema, migrasi, & seed di sql/
node scripts/seed-ds.js               # opsional: seed data sintetis DS (membaca ../data)
npm run dev                           # API di http://localhost:3000
cd ../frontend && npm install && npm run dev   # UI di http://localhost:5173
```

Backend-ai lokal dijalankan dari `backend-ai/` dengan
`uvicorn app.main:app --port 8000`; tanpa itu pun backend tetap jalan
dengan fallback deterministik (`AI_ENABLED=false` atau AI tak terjangkau).
