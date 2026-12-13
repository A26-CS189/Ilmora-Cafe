# Backend Web (`Express.js + Better Auth + Sequelize + PostgreSQL`)

Layanan API utama dan manajemen database PostgreSQL untuk Ilmora Cafe.

## Struktur Lapisan (`src/`)
- `config/` — Konfigurasi environment, Sequelize, Better Auth (`pg.Pool`), dan Swagger
- `models/` — Model Sequelize & relasi bisnis
- `middlewares/` — Validasi request (`Joi`/`Zod`), auth/RBAC guard, Global Error Handler
- `validators/` — Skema validasi input per domain
- `services/` — Logika bisnis atomik (`sequelize.transaction`), query leaderboard, dan AI client fallback
- `controllers/` — Handler tipis pemanggil service
- `routes/` — Router Express & anotasi Swagger JSDoc
- `seeders/` — Lightweight seed script untuk development & demo

Lihat kontrak lengkap di [../docs/api-contract.md](../docs/api-contract.md) dan aturan penulisan di [../docs/skills.md](../docs/skills.md).
