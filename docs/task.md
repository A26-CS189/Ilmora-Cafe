# Project Task Breakdown & Roadmap — Ilmora Cafe (A26-CS189)

Rencana eksekusi disusun bertahap dengan prinsip **Fullstack & PostgreSQL First**, dilanjutkan integrasi **Data Science (`data/`)** dan **AI Microservice (`backend-ai/` FastAPI)** setelah alur inti stabil.

---

## Fase 0: SDD & Persiapan Fondasi
- [x] Konversi Project Plan PDF ke Markdown (`capstone/docs/[Asah 2026] Project Plan - A26-CS189 (1).md`)
- [x] Audit prototipe `src/App.jsx` & referensi UI Google Stitch (`Ilmora Cafe Loyalty App`)
- [x] Finalisasi blueprint arsitektur & fitur baru **Unified Season Battle Pass (2–3 bln configurable)**
- [x] Materialisasi 8 dokumen pedoman SDD di `Ilmora-Cafe/docs/`

---

## Fase 1: Desain Database PostgreSQL & Restrukturisasi Monorepo
**Target**: Skema database final + struktur folder monorepo siap dikoding paralel.
- [ ] **[FS]** Rancang ERD & DDL rinci PostgreSQL 16 (tabel Better Auth + tabel Sequelize: `member_profiles`, `menu_items`, `transactions`, `point_logs`, `xp_logs`, `battle_passes`, `battle_pass_tiers`, `member_pass_claims`, `missions`, `member_mission_progress`, `achievements`, `rewards`, `roulette_prizes`, `vouchers`, `promos`, `ingredients`)
- [x] **[FS]** Buat `docker-compose.yml` di root untuk PostgreSQL lokal (`docker compose up postgres -d`) & setup deploy penuh
- [x] **[FS]** Restrukturisasi root saat ini menjadi folder `frontend/`, dan buat kerangka `backend-web/`, `backend-ai/`, serta `data/`
- [ ] **[FS]** Buat lightweight seed script di `backend-web/` (akun demo `customer`/`kasir`/`admin`, 18 menu, 1 Season Battle Pass aktif, misi daily/weekly, hadiah roulette/catalog, promo, stok bahan awal)

---

## Fase 2: Backend Web Core (`backend-web/` — Express + Better Auth + Sequelize)
**Target**: Seluruh API inti berjalan lokal dengan validasi Joi/Zod, Swagger `/api-docs`, dan error handler terstandar.
- [ ] **[FS]** Setup Express app, Pino logger, Global Error Middleware, CORS, & Swagger UI (`/api-docs`)
- [ ] **[FS]** Integrasi **Better Auth** ke PostgreSQL (`pg.Pool`) + role RBAC (`customer`, `kasir`, `admin`) + middleware guard per role
- [ ] **[FS]** Endpoint Kasir: lookup member (ID/QR), simulasi transaksi atomik (`sequelize.transaction`) + kalkulasi poin/XP + auto-update progres misi aktif, & redeem Voucher QR
- [ ] **[FS]** Endpoint Leaderboard Dinamis (Harian & Bulanan via `DATE_TRUNC` zona waktu `Asia/Jakarta` pada `point_logs`/`xp_logs`)
- [ ] **[FS]** Endpoint **Unified Season Battle Pass**: lihat pass aktif, progres misi daily/weekly, klaim misi (`Pass XP + Poin`), & klaim milestone level Pass (`Bonus Poin / Voucher QR`)
- [ ] **[FS]** Endpoint **Roulette (server-authoritative spin)** & **Rewards Catalog** dengan row-locking (`SELECT ... FOR UPDATE`)
- [ ] **[FS]** Endpoint CRUD Admin: Season Battle Pass (atur tanggal/durasi & level reward), Misi, Reward/Roulette, Member, Promo/Broadcast, serta agregasi Analitik Dashboard

---

## Fase 3: Migrasi Frontend & Integrasi Fullstack (`frontend/`)
**Target**: UI sesuai Stitch `Ilmora Cafe Loyalty App`, modular, responsif, dan terhubung ke `backend-web/`.
- [x] **[FS]** Sinkronkan `tailwind.config.js` & CSS tokens ke Design System Google Stitch (`#286B80`, `#5CAAC4`, `#E8D2B5`, `#2C1810`, `Plus Jakarta Sans` + `Inter`)
- [x] **[FS]** Pasang `shadcn/ui` primitives (Dialog, Tabs, Button, Card, Badge, Input) & pisahkan modul Staff/Admin/Kasir dari `LegacyCustomerPreview.jsx`
- [ ] **[FS]** Integrasikan Better Auth client (`better-auth/react`) untuk Customer Login/Register & Staff Login ke `backend-web/` (UI Login Customer & Staff sudah siap dengan simulasi lokal)
- [x] **[FS]** Bangun UI portal Customer sesuai Stitch: Home Dashboard + QR (`qrcode.react`), **Season Battle Pass & Misi (Daily/Weekly)**, Roulette (`react-custom-roulette`), Rewards Catalog + Voucher QR, Leaderboard (Harian/Bulanan), Rekomendasi Populer (Fallback), Transaction History, Promo Inbox, & Profil
- [x] **[FS]** Bangun UI portal Kasir & Admin sesuai Stitch: Staff Login RBAC, Transaksi Kasir + QR Scanner (`html5-qrcode`), Redeem Voucher QR, CRUD Member & Staff, CRUD Season Battle Pass/Misi/Reward/Roulette/Promo, Analitik (`Recharts`), & Simulasi Forecasting Bahan Baku
- [ ] **[FS]** Hubungkan seluruh aksi Customer/Kasir/Admin dari `loyaltyStore.jsx` ke endpoint REST `backend-web/` setelah database PostgreSQL siap

---

## Fase 4: Data Science (`data/`) & Backend AI (`backend-ai/` FastAPI) — *Incoming / Phase 2*
**Target**: Mengaktifkan `backend-ai` setelah alur Fullstack & PostgreSQL stabil.
- [ ] **[DS]** Kembangkan generator data sintetis 90 hari menggunakan **Synthetic Data Vault (SDV)** + `Faker('id_ID')` di `data/generators/` & ekspor ke `data/seeds/`
- [ ] **[DS & AE]** Eksplorasi & bangun model **Forecasting Bahan Baku** (kandidat: `statsmodels` Holt-Winters / `scikit-learn` lag-features) + logika alert stok kritis `<= 2 hari`
- [ ] **[DS & AE]** Bangun **Sistem Rekomendasi Menu** (hybrid lightweight `scikit-learn` Cosine Similarity + popular cold-start fallback)
- [ ] **[AE]** Implementasi server **FastAPI** di `backend-ai/` (`/ai/recommendations`, `/ai/forecast/ingredients`, dan opsional `/ai/chat`) dengan Pydantic, `google-genai` Structured Outputs, `TTLCache`, & `tenacity`
- [ ] **[FS & AE]** Aktifkan `AI_ENABLED=true` di `backend-web/` & tampilkan kurva forecasting + rekomendasi personal di `frontend/`

---

## Fase 5: Pengujian Menyeluruh, UAT & Demonstrasi UMKM
- [ ] **[Seluruh Tim]** Uji kasus positif & negatif sesuai skenario uji Project Plan (Auth, Transaksi Kasir, Roulette saldo cukup/kurang, Leaderboard real-time, Promo valid/kedaluwarsa, Rekomendasi member baru vs lama, Alert stok kritis)
- [ ] **[Seluruh Tim]** Gladi resik end-to-end dengan `docker compose --profile full up -d --build`
- [ ] **[Seluruh Tim]** Demonstrasi prototype kepada PIC UMKM Ilmora Cafe (Karno Wijoyo / Pak Faisal) & pencatatan feedback UAT
