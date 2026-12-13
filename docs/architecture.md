# Architecture & Monorepo Specification — Ilmora Cafe

Dokumen ini mendefinisikan struktur monorepo, prinsip **Don't Build from Zero**, integrasi pustaka siap pakai, dan strategi lingkungan kerja lokal vs Docker.

---

## 1. Struktur Monorepo Target

```text
Ilmora-Cafe/
├── docker-compose.yml              # Orkestrasi PostgreSQL, backend-web, backend-ai, frontend
├── docs/                           # Pedoman resmi Spec-Driven Development (SDD)
├── data/                           # [DS Workspace] Synthetic Data Vault (SDV) + Faker('id_ID')
│   ├── generators/                 # Skrip pembangkit data sintetis 90 hari
│   ├── notebooks/                  # EDA & evaluasi statistik dataset
│   ├── seeds/                      # Output CSV/JSON tervalidasi untuk seeder & training
│   └── schemas/                    # Definisi kolom agar sinkron dengan Sequelize & FastAPI
├── frontend/                       # [FS] React 18 + Vite + Tailwind CSS + shadcn/ui + Recharts
├── backend-web/                    # [FS] Node.js + Express.js + Better Auth + Sequelize (PostgreSQL)
└── backend-ai/                     # [AE/DS - Fase 2] Python + FastAPI + Pydantic + ML + Gemini
```

> **Catatan Penempatan `data/`**: Folder `data/` ditempatkan sejajar di root monorepo (bukan di dalam `backend-ai/`) karena dataset sintetis DS dikonsumsi oleh **dua layanan**: seeder PostgreSQL pada `backend-web/` dan pelatihan/kalibrasi model pada `backend-ai/`. Pada fase Fullstack saat ini, pengembangan `data/` berjalan paralel oleh tim DS dan belum diwajibkan terhubung ke runtime awal.

---

## 2. Arsitektur Layanan & Prinsip "Don't Build from Zero"

### A. `frontend/` (React + Vite + Tailwind CSS)
- **UI Components**: Menggunakan **shadcn/ui** (berbasis Radix UI + Tailwind) untuk Modal, Dialog, Tabs, Dropdown, Toast, dan Form Controls — hindari membangun overlay/aksesibilitas UI manual dari nol.
- **Visual Direction**: Mengikuti Design System **Ilmora Cafe Loyalty App** di Google Stitch (`design.md`).
- **Visualisasi Data**: **Recharts** untuk grafik distribusi tier, KPI redemption/mission rate, dan kurva forecasting bahan baku.
- **QR Code**: `qrcode.react` untuk menampilkan QR Member ID & QR Voucher; `html5-qrcode` untuk scanner kamera kasir (dengan input kode manual sebagai pendamping).
- **Mini-Game Roulette**: `react-custom-roulette` untuk animasi putaran roda; **hasil hadiah wajib berasal dari response `backend-web`** (`winningIndex`), bukan diacak di browser.

### B. `backend-web/` (Node.js + Express.js + PostgreSQL Murni)
- **Database**: **PostgreSQL 16 murni** (bukan Supabase cloud).
- **Autentikasi & RBAC**: **Better Auth** (`better-auth`) terhubung langsung ke PostgreSQL melalui `pg.Pool` untuk register, login, session/cookie/token, dan manajemen role (`customer`, `kasir`, `admin`). Tidak menulis autentikasi atau hashing password manual.
- **ORM & Transaksi Bisnis**: **Sequelize** terhubung ke database PostgreSQL yang sama untuk seluruh domain bisnis (member profile, transaksi, `point_logs`, `xp_logs`, `battle_passes`, `missions`, `vouchers`, `promos`, `ingredients_stock`).
  - *Boundary Auth vs Bisnis*: Tabel auth dikelola Better Auth (`user`, `session`, `account`, `verification`), sedangkan `member_profiles` dan tabel bisnis mereferensikan `user_id` sebagai foreign key.
- **Leaderboard Dinamis**: Tidak menggunakan cron job reset bulanan. Ranking harian & bulanan dihitung langsung melalui query agregasi SQL pada `point_logs` / `xp_logs` dengan `DATE_TRUNC('month', created_at AT TIME ZONE 'Asia/Jakarta')` dan `DATE_TRUNC('day', ...)`.
- **Validasi, Docs & Error Handling**:
  - `Joi` (atau `Zod`) pada middleware validasi request.
  - `swagger-ui-express` + `swagger-jsdoc` pada `/api-docs`.
  - `pino` / `morgan` untuk HTTP request logging + satu **Global Error Middleware** terpusat.

### C. `backend-ai/` (Python + FastAPI — Fase Integrasi AI/DS)
- **Framework**: **FastAPI** + Uvicorn + **Pydantic v2** (otomatis menyediakan `/docs` OpenAPI dan validasi JSON ketat serta mendukung `async/await`).
- **Gen AI (Jika digunakan)**: SDK resmi `google-genai` dengan **Structured Outputs (`response_schema` berbasis Pydantic)**, dibungkus `cachetools.TTLCache` dan `tenacity` (auto-retry exponential backoff).
- **ML & Forecasting (Kandidat Fase 2 / Incoming)**: `scikit-learn`, `statsmodels`, `pandas`, `numpy`.

---

## 3. Alur Komunikasi Antar-Layanan

```text
[Browser / Mobile Web]
        │  HTTPS / JSON + Session/Bearer (Better Auth)
        ▼
[frontend/ (React + Vite)]
        │  REST API (/api/* & /api/auth/*)
        ▼
[backend-web/ (Express + Better Auth + Sequelize)] ──► [PostgreSQL 16 Murni]
        │
        │  Internal HTTP REST (hanya saat AI_ENABLED=true; fallback jika off/error)
        ▼
[backend-ai/ (FastAPI + ML + Gemini)]
```

---

## 4. Rencana Migrasi dari Prototipe Saat Ini ke Monorepo

Saat ini kode prototipe berada di root repositori (`src/App.jsx` ~3.327 baris, `package.json`, `tailwind.config.js`, `public/`, `images/`). Saat fase restrukturisasi dimulai:
1. Pindahkan aplikasi React/Vite beserta aset `public/`, `images/`, `css/`, `src/`, `index.html`, `package.json`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js` ke dalam `frontend/`.
2. Pecah monolitik `src/App.jsx` menjadi struktur modular: `src/pages/` (Customer, Kasir, Admin), `src/components/ui/` (`shadcn/ui`), `src/services/api.js`, `src/hooks/`, dan `src/lib/auth-client.js` (`better-auth/react`).
3. Bersihkan mock data & label legacy (`aurora.id`) yang masih tersisa di `src/App.jsx` dan sinkronkan seluruh state ke endpoint `backend-web/`.

---

## 5. Strategi Pengembangan Lokal vs Docker

### A. Daily Development & Debugging (Lokal Masing-Masing)
Setiap developer menjalankan kode secara lokal untuk kecepatan HMR & debugging IDE:
- `frontend/`: `npm run dev` (Vite HMR di port `5173`).
- `backend-web/`: `npm run dev` (`node --watch` / `nodemon` di port `3000`).
- `backend-ai/` (Fase 2): `uvicorn app.main:app --reload --port 8000` di virtual environment Python.
- **Database PostgreSQL**: Gunakan PostgreSQL native lokal **atau** jalankan hanya service database via Docker agar versi seragam antar anggota tim:
  ```bash
  docker compose up postgres -d
  ```

### B. Rancangan `docker-compose.yml` (Server Deploy & Pre-Demo Rehearsal)
```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: ilmora-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${POSTGRES_DB:-ilmora_cafe}
      POSTGRES_USER: ${POSTGRES_USER:-ilmora}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-ilmora_dev_pass}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-ilmora} -d ${POSTGRES_DB:-ilmora_cafe}"]
      interval: 5s
      timeout: 5s
      retries: 5

  backend-web:
    build:
      context: ./backend-web
    container_name: ilmora-backend-web
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      NODE_ENV: ${NODE_ENV:-production}
      PORT: 3000
      DATABASE_URL: postgres://${POSTGRES_USER:-ilmora}:${POSTGRES_PASSWORD:-ilmora_dev_pass}@postgres:5432/${POSTGRES_DB:-ilmora_cafe}
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET}
      BETTER_AUTH_URL: ${BETTER_AUTH_URL:-http://localhost:3000}
      AI_SERVICE_URL: http://backend-ai:8000
      AI_ENABLED: ${AI_ENABLED:-false}
    ports:
      - "${BACKEND_WEB_PORT:-3000}:3000"

  backend-ai:
    build:
      context: ./backend-ai
    container_name: ilmora-backend-ai
    restart: unless-stopped
    profiles: ["ai", "full"]
    environment:
      APP_ENV: ${APP_ENV:-production}
      PORT: 8000
      GEMINI_API_KEY: ${GEMINI_API_KEY:-}
    ports:
      - "${BACKEND_AI_PORT:-8000}:8000"

  frontend:
    build:
      context: ./frontend
      args:
        VITE_API_BASE_URL: ${VITE_API_BASE_URL:-http://localhost:3000}
    container_name: ilmora-frontend
    restart: unless-stopped
    depends_on:
      - backend-web
    ports:
      - "${FRONTEND_PORT:-5173}:80"

volumes:
  pgdata:
```

- **Deploy Fullstack saja (Fase 1)**: `docker compose up -d --build`
- **Deploy Full Stack + FastAPI AI (Server / Demo Akhir)**: `docker compose --profile full up -d --build`
