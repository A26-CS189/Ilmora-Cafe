# Ilmora Cafe — Gamified Loyalty & Membership Monorepo

Capstone Project Asah 2026 — **Tim A26-CS189 (Ilmora Dev)** untuk mitra UMKM **Ilmora Cafe**.

---

## Struktur Direktori

- `docs/` — Pedoman **Spec-Driven Development (SDD)** (`requirement.md`, `architecture.md`, `api-contract.md`, `design.md`, `task.md`, `agents.md`, `skills.md`). Mulai dari [docs/README.md](./docs/README.md).
- `frontend/` — Aplikasi web React + Vite + Tailwind CSS (prototipe UI aktif, akan diselaraskan ke Google Stitch & `shadcn/ui`).
- `backend-web/` — Server Express.js + Better Auth + Sequelize di atas PostgreSQL 16 murni.
- `backend-ai/` — Microservice AI Python + FastAPI (Fase 2: Rekomendasi, Forecasting Bahan Baku, Chatbot opsional).
- `data/` — Workspace Data Science untuk pembangkitan data sintetis menggunakan Synthetic Data Vault (SDV) + `Faker('id_ID')`.

---

## Menjalankan Lingkungan Pengembangan Lokal

1. Salin `.env.example` menjadi `.env` di root (dan per service bila diperlukan).
2. Jalankan PostgreSQL lokal melalui Docker (opsional jika belum install PostgreSQL native):
   ```bash
   docker compose up postgres -d
   ```
3. Jalankan `frontend/` secara lokal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. Untuk deploy full-stack atau gladi resik server:
   - Fullstack (`postgres`, `backend-web`, `frontend`): `docker compose up -d --build`
   - Full Stack + AI (`backend-ai` FastAPI): `docker compose --profile full up -d --build`
