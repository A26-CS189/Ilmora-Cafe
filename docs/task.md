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
- [x] **[FS]** Rancang ERD & DDL PostgreSQL 16 (`backend-web/sql/schema.sql`, `migrate-002.sql`..`migrate-004.sql`) untuk tabel auth (`users`), member, transaksi, ledger poin/XP, Battle Pass, misi, voucher, promo, bahan baku, resep, & `operational_closings`
- [x] **[FS]** Buat `docker-compose.yml` di root untuk PostgreSQL lokal (`docker compose up postgres -d`) & setup deploy penuh
- [x] **[FS]** Restrukturisasi root menjadi folder `frontend/`, `backend-web/`, `backend-ai/`, serta `data/`
- [x] **[FS]** Buat seed script di `backend-web/scripts/db-setup.js` (`sql/seed*.sql`) & `seed-ds.js` (akun demo `customer`/`kasir`/`admin`, menu, Season Battle Pass, misi daily/weekly, hadiah roulette/catalog, promo, stok bahan, & data sintetis DS)

---

## Fase 2: Backend Web Core (`backend-web/` — Express + JWT + `pg`)
**Target**: Seluruh API inti berjalan lokal dengan validasi Joi, `envelope.js`, dan error handler terstandar.
- [x] **[FS]** Setup Express app (`server.js`), Global Error Middleware, CORS, & `envelope.js`
- [x] **[FS]** Integrasi autentikasi **JWT (`jsonwebtoken` + `bcryptjs`)** ke PostgreSQL (`pg.Pool`) + role RBAC (`member`, `kasir`, `admin`) + middleware guard per role
- [x] **[FS]** Endpoint Kasir: lookup member (ID/QR), transaksi atomik (`withTx`) + kalkulasi poin/XP + auto-update progres misi & potong stok resep, & redeem Voucher QR
- [x] **[FS]** Endpoint Leaderboard Dinamis (Harian & Bulanan via `DATE_TRUNC` zona waktu `Asia/Jakarta`)
- [x] **[FS]** Endpoint **Unified Season Battle Pass**: lihat pass aktif, progres misi daily/weekly, klaim misi (`Pass XP + Poin`), & klaim milestone level Pass (`Bonus Poin / Voucher QR`)
- [x] **[FS]** Endpoint **Roulette (server-authoritative spin)** & **Rewards Catalog** dengan row-locking (`SELECT ... FOR UPDATE`)
- [x] **[FS]** Endpoint CRUD Admin, Bahan Baku, Resep, Produksi, & **Tutup Operasional (`operational_closings`)**, serta agregasi Analitik Dashboard & proxy AI (`recommendations`, `forecast`, `chat`)

---

## Fase 3: Migrasi Frontend & Integrasi Fullstack (`frontend/`)
**Target**: UI sesuai Stitch `Ilmora Cafe Loyalty App`, modular, responsif, dan terhubung ke `backend-web/`.
- [x] **[FS]** Sinkronkan `tailwind.config.js` & CSS tokens ke Design System Google Stitch (`#286B80`, `#5CAAC4`, `#E8D2B5`, `#2C1810`, `Plus Jakarta Sans` + `Inter`)
- [x] **[FS]** Pasang `shadcn/ui` primitives (Dialog, Tabs, Button, Card, Badge, Input) & pisahkan seluruh modul dari prototipe lama (file prototipe lama sudah dihapus)
- [x] **[FS]** Integrasikan client autentikasi JWT (`api.js` + `loyaltyStore.jsx`) untuk Customer Login/Register & Staff Login ke `backend-web/`
- [x] **[FS]** Bangun UI portal Customer sesuai Stitch: Landing Page Publik `/`, Home Dashboard + QR (`qrcode.react`), **Season Battle Pass & Misi (Daily/Weekly)**, Roulette Hologram 3D, Rewards Catalog + Voucher QR, Leaderboard (Harian/Bulanan), Rekomendasi & Chat AI, Transaction History, Promo Inbox, & Profil
- [x] **[FS]** Bangun UI portal Kasir & Admin sesuai Stitch: Staff Login RBAC, Transaksi Kasir + QR Scanner (`html5-qrcode`), Redeem Voucher QR, Bahan Baku & Resep (`StaffIngredientsPage`), Tutup Operasional (`StaffClosingPage`), CRUD Member & Staff, CRUD Season Battle Pass/Misi/Reward/Roulette/Promo, Analitik (`Recharts`), & Forecasting Bahan Baku
- [x] **[FS]** Hubungkan seluruh aksi Customer/Kasir/Admin dari `loyaltyStore.jsx` ke endpoint REST `backend-web/`

---

## Fase 4: Data Science (`data/`) & Backend AI (`backend-ai/` FastAPI) — *Incoming / Phase 2*
**Target**: Mengaktifkan `backend-ai` setelah alur Fullstack & PostgreSQL stabil.
- [x] **[DS]** Kembangkan dataset sintetis & notebook di `data/` (`menu_master_ilmora.csv`, `daftar_order.csv`, `detail_order.csv`, bahan & resep)
- [x] **[DS & AE]** Eksplorasi & bangun model **Forecasting Bahan Baku** (F-09) + logika alert stok kritis `<= 2 hari` & skrip evaluasi (`evaluasi_f09.py`)
- [x] **[DS & AE]** Bangun **Sistem Rekomendasi Menu** (F-08: `scikit-learn` Cosine Similarity + popular cold-start fallback) & skrip evaluasi (`evaluasi_f08.py`)
- [x] **[AE]** Implementasi server **FastAPI** di `backend-ai/` (`/ai/recommendations`, `/ai/forecast/ingredients`, `/ai/chat`)
- [x] **[FS & AE]** Hubungkan `backend-web/` <-> `backend-ai/` (`AI_ENABLED=true/false` dengan fallback deterministik) & tampilkan di `frontend/`

---

## Fase 5: Pengujian Menyeluruh, UAT & Demonstrasi UMKM
- [x] **[FS]** Verifikasi regresi riwayat POS dengan impor DS, struk ke-100, promo member, dan voucher gratis menu.
- [x] **[FS]** Verifikasi grafik forecasting 7 hari, opname Air dalam liter dan Es batu dalam kilogram, serta riwayat POS berpaginasi di portal admin.
- [x] **[FS]** Verifikasi restok dari kasir muncul di Bahan Baku dan di Analitik Engagement admin beserta jumlah, catatan, dan petugas.
- [ ] **[Seluruh Tim]** Uji kasus positif & negatif sesuai skenario uji Project Plan (Auth, Transaksi Kasir, Roulette saldo cukup/kurang, Leaderboard real-time, Promo valid/kedaluwarsa, Rekomendasi member baru vs lama, Alert stok kritis)
- [ ] **[Seluruh Tim]** Gladi resik end-to-end dengan `docker compose --profile full up -d --build`
- [ ] **[Seluruh Tim]** Demonstrasi prototype kepada PIC UMKM Ilmora Cafe (Karno Wijoyo / Pak Faisal) & pencatatan feedback UAT
