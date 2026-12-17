# Agent & Developer Operating Guidelines — Ilmora Cafe

Dokumen ini menjadi aturan wajib bagi setiap **AI coding agent** maupun **anggota tim (FS, DS, AE)** yang bekerja di repositori `Ilmora-Cafe`.

---

## 1. Aturan Prinsip Utama ("Don't Build from Zero")

1. **Jangan tulis infrastruktur dari nol**:
   - Auth, session token, password hashing, dan RBAC memakai **`jsonwebtoken` + `bcryptjs` + middleware `authenticate` / `requireRole`** di `backend-web/`.
   - Validasi payload memakai **Joi** (Express) dan **Pydantic v2** (FastAPI).
   - Komponen overlay/interaktif UI (modal, dialog, tabs, dropdown, toast) memakai **shadcn/ui** / Radix UI.
   - Chart memakai **Recharts**; QR memakai `qrcode.react` / `html5-qrcode`; Roulette memakai komponen SVG hologram kustom (`CustomerRoulettePage.jsx`).
   - Output JSON dari LLM Gemini (saat fase AI) wajib memakai `google-genai` Structured Outputs (`response_schema` Pydantic) — **dilarang** melakukan `json.loads()` manual atau regex parsing pada string output LLM.
2. **Jangan buat cron job reset leaderboard bulanan**:
   - Gunakan query SQL agregasi dinamis berbasis `DATE_TRUNC('month', created_at AT TIME ZONE 'Asia/Jakarta')` pada `point_logs` / `xp_logs`.

---

## 2. Aturan Boundary Monorepo

| Sub-Folder | Siapa yang Boleh Mengubah | Aturan Penting |
| :--- | :--- | :--- |
| `frontend/` | Fullstack (`FS`) | Tidak boleh mengakses PostgreSQL langsung; seluruh data lewat REST API `backend-web/`. Hasil Roulette tidak boleh diacak di client. |
| `backend-web/` | Fullstack (`FS`) | Satu-satunya pemilik migrasi/query PostgreSQL (`backend-web/sql/`). Seluruh mutasi saldo Poin, XP, Klaim Misi, Klaim Battle Pass Tier, Stok Bahan, dan Spin Roulette **wajib** di dalam transaksi atomik `withTx` (`BEGIN`/`COMMIT`/`ROLLBACK`). |
| `backend-ai/` | AI Engineer (`AE`) & Data Science (`DS`) | Stateless microservice Python + **FastAPI**. Tidak mengakses PostgreSQL secara langsung; menerima payload terstruktur dari `backend-web/` sesuai `docs/api-contract.md`. |
| `data/` | Data Science (`DS`) | Tempat skrip SDV, `Faker('id_ID')`, notebook EDA, dan output dataset sintetis. Jangan menaruh file eksperimen/CSV besar ke dalam `backend-ai/` runtime. |
| `docs/` | Seluruh Tim (via PR / Review) | *Single Source of Truth*. Setiap perubahan kontrak API atau skema DB wajib memperbarui `docs/api-contract.md` terlebih dahulu. |

---

## 3. Aturan Keamanan & Integritas Data

1. **Server-Authoritative Gamification**:
   - Perhitungan poin transaksi, penambahan Pass XP, validasi syarat misi, pemotongan poin spin Roulette, dan penentuan hadiah (`winningIndex`) **hanya boleh terjadi di `backend-web/`**.
   - Gunakan row-level lock (`SELECT ... FOR UPDATE` di dalam `withTx`) pada baris `members` / `ingredients` saat spin Roulette, redeem reward, atau penyesuaian stok untuk mencegah *race condition* / double-spend.
2. **PostgreSQL Murni (Bukan Supabase)**:
   - Jangan menambahkan SDK atau dependensi Supabase Cloud. Gunakan driver `pg` (`pg.Pool`) ke PostgreSQL 16 standar.
3. **Resiliensi & Fallback**:
   - Panggilan `backend-web` ke `backend-ai` wajib memakai timeout singkat dan `try/catch` yang mengembalikan fallback deterministik jika AI sedang mati/timeout (`AI_ENABLED=false` pada Fase 1).
4. **Kerahasiaan & Scope**:
   - Jangan hardcode secret (`BETTER_AUTH_SECRET`, `GEMINI_API_KEY`, password DB) di repo; gunakan `.env` dan `.env.example`.
   - Jangan membuat fitur integrasi POS/PPIC/keuangan asli milik PT Saraya atau payment gateway (Out of Scope).

---

## 4. Workflow Pengembangan & Verifikasi

1. **Sebelum Menulis Kode**:
   - Baca `docs/requirement.md`, `docs/api-contract.md`, dan skill relevan di `docs/skills.md`.
   - Untuk perubahan UI, periksa token, screen ID, dan link proyek Google Stitch (https://stitch.withgoogle.com/projects/10000039357181934175) di `docs/design.md`, serta jalankan aturan `antislop` (Empty/Loading/Error states, kontras WCAG AA, keyboard accessibility).
2. **Saat Debugging Lokal**:
   - Jalankan PostgreSQL lokal (native atau `docker compose up postgres -d`), `backend-web` (`npm run dev`), dan `frontend` (`npm run dev`).
3. **Sebelum Menyatakan Tugas Selesai**:
   - Jalankan test/build terkait dan verifikasi ulang skenario positif + negatif pada fitur yang disentuh, lalu centang status progres di `docs/task.md`.
