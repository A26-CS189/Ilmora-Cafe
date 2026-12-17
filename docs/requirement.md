# Product Requirements & Acceptance Criteria — Ilmora Cafe

**ID Tim**: A26-CS189 (Ilmora Dev)  
**Mitra UMKM**: Ilmora Cafe (F&B, rebranding Ijo Cafe sejak 1 Sep 2026, di bawah PT Saraya; 1 cabang)  
**PIC UMKM**: Karno Wijoyo (Manajer Keuangan) & Pak Faisal (Manajer Operasional)  
**Target Pengguna Utama**: Pelajar, mahasiswa, dan pekerja WFA

---

## 1. Tujuan Bisnis & Masalah yang Diselesaikan

Ilmora Cafe sudah memiliki sistem operasional internal (POS, stok, dan keuangan) dari induk perusahaan (PT Saraya), tetapi **belum memiliki sistem membership loyalitas yang interaktif** untuk mendorong *repeat order*, membedakan diri dari kompetitor, serta menyampaikan promo, menu baru, dan event secara langsung selain Instagram.

**Tujuan Aplikasi Web:**
1. Meningkatkan *customer retention* & *repeat order* melalui mekanisme gamifikasi (**Battle Pass**, **Poin/XP**, **Tier**, **Leaderboard**, dan **Roulette**).
2. Menyediakan saluran terpusat informasi promo, menu baru, dan pengumuman kafe.
3. Menyiapkan fondasi analitik, rekomendasi menu personal, dan forecasting bahan baku (diintegrasikan pada fase AI/DS).

---

## 2. Role & Hak Akses (RBAC)

| Role | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| `customer` | Pelanggan / Member Ilmora Cafe | Register/Login, QR Member ID, Profil, Riwayat Transaksi, Progress **Battle Pass** & Klaim Misi (Daily/Weekly) + Level Reward, Putar **Roulette**, Tukar **Rewards Catalog**, Klaim/Lihat **Voucher QR**, **Leaderboard**, **Promo Inbox**, & Rekomendasi Menu. |
| `kasir` | Staf kasir kafe | Staff Login, Scan QR / Cari Member ID, Input **Simulasi Transaksi Kasir** (otomatis tambah Poin, XP, & progress misi), Verifikasi/Redeem **Voucher QR** member. |
| `admin` | Manajer / Pengelola Ilmora Cafe | Semua kapabilitas manajemen: CRUD **Season Battle Pass** (durasi & reward level), CRUD Misi, CRUD Katalog Reward & Roulette, CRUD Member, CRUD Promo & Broadcast Info, Dashboard Analitik Engagement, & Monitoring Forecasting Bahan Baku. |

---

## 3. Daftar Kebutuhan Fungsional

### A. Fitur Wajib (Main Quest — Prioritas Fase Fullstack)

#### F-01: Autentikasi, RBAC, QR Member ID & Profil
- Customer dapat mendaftar akun baru dan login; Staff (`kasir`, `admin`) login dengan otorisasi berbasis role via **JWT (`jsonwebtoken`) + `bcryptjs`**.
- Setiap member mendapat **Member ID unik** dan **QR Code** untuk dipindai kasir.
- Member dapat melihat dan memperbarui profil dasar.
- *Negative Case*: Email tidak valid, field kosong, password salah, atau akses endpoint admin oleh role `customer` harus ditolak dengan pesan tervalidasi (`400`/`401`/`403`).

#### F-02: Simulasi Transaksi Kasir & Riwayat Transaksi
- Kasir mencari member (ketik ID atau scan QR) lalu menginput item/nominal transaksi simulasi.
- Sistem menyimpan transaksi secara atomik di PostgreSQL, otomatis menambah **Poin** dan **XP** member secara real-time, serta memicu update progres misi terkait transaksi.
- Member dapat melihat seluruh riwayat transaksi beserta rincian poin/XP yang diperoleh.
- *Negative Case*: Nominal `<= 0`, item kosong, atau Member ID tidak ditemukan wajib ditolak.

#### F-03: Poin, XP, Tier Membership & Leaderboard (Harian & Bulanan)
- Tier Membership berdasarkan akumulasi XP:
  - `Bronze`: `0 – 999 XP`
  - `Silver`: `1.000 – 2.499 XP`
  - `Gold`: `2.500 – 4.999 XP`
  - `Platinum`: `>= 5.000 XP`
- Leaderboard menampilkan peringkat **Harian** dan **Bulanan** berdasarkan agregasi `point_logs`/`xp_logs` (menggunakan `DATE_TRUNC` zona waktu `Asia/Jakarta`, tanpa perlu menghapus histori bulan sebelumnya), dengan penyamaran nama privasi bila diperlukan pada tampilan publik.

#### F-04: Unified Season Battle Pass (Misi Daily/Weekly & Level Rewards)
- **Season Battle Pass**: Berjalan dalam satu periode aktif (default **2–3 bulan**, tanggal mulai/deadline dan konfigurasi level fleksibel diatur oleh Admin).
- **Misi Terpadu dalam Pass**:
  - **Daily Missions**: reset setiap hari pukul `00:00 WIB` (contoh: transaksi harian, scan member).
  - **Weekly Missions**: reset setiap Senin pukul `00:00 WIB` (contoh: kunjungan berulang mingguan, beli kombinasi menu).
  - *Fleksibilitas*: Secara skema database, `pass_id` pada `missions` bersifat *nullable* agar tetap mendukung misi event khusus di luar season jika diperlukan nanti.
- **Dual-Reward Misi & Tier**:
  - Menyelesaikan misi memberikan **Pass XP** (menaikkan Level Battle Pass) **dan** **Poin** (masuk saldo poin member).
  - Mencapai level tertentu pada Battle Pass membuka **Pass Level Reward** yang didaftarkan Admin (berupa **Bonus Poin** atau **Voucher Diskon / Free Menu**).
- **Achievement**: Lencana pencapaian khusus yang terbuka otomatis ketika syarat milestone tertentu tercapai.

#### F-05: Mini-Game Roulette & Penukaran Rewards Catalog (Voucher QR)
- Saldo **Poin** (dari transaksi kasir, misi, dan milestone Pass) dapat digunakan untuk:
  1. **Putar Mini-Game Roulette**: Memotong poin sesuai biaya spin (misal `50 poin`). Penentuan hadiah dilakukan **di server (`backend-web`)** terlebih dahulu sebelum mengirim indeks target ke animasi frontend.
  2. **Rewards Catalog**: Menukar poin secara langsung menjadi **Voucher Diskon** atau **Free Menu**.
- Hadiah berupa voucher menerbitkan kode unik + **QR Code (`ILMORA-VOUCHER:<CODE>`)** lengkap dengan tanggal kedaluwarsa (`expires_at`).
- *Negative Case*: Saldo poin kurang -> tombol nonaktif & ditolak server (`400`); voucher sudah dipakai atau melewati `expires_at` -> ditolak kasir saat scan/klaim.

#### F-06: CRUD Manajemen Gamifikasi, Battle Pass & Member (Admin)
- Admin dapat mengelola data member, aturan konversi poin/XP, katalog reward, bobot/hadiah roulette, **Season Battle Pass** (nama, start/end date, daftar level & reward), serta daftar misi harian/mingguan.

#### F-07: CRUD Pusat Informasi & Broadcast Promo (Admin -> Member)
- Admin membuat, mengedit, dan menerbitkan pengumuman kafe, info menu baru, event, serta kode/campaign promo beserta masa berlakunya.
- Informasi langsung muncul di **Promo & Announcements Inbox** seluruh member.
- *Negative Case*: Field wajib kosong atau tanggal kedaluwarsa lebih awal dari tanggal mulai/hari ini ditolak sistem.

---

### B. Fitur AI & Data Science (Fase Integrasi Berikutnya / Deferred Setelah Fullstack Stabil)

| Kode | Fitur | Prioritas Project Plan | Status Saat Ini |
| :--- | :--- | :--- | :--- |
| F-08 | **Sistem Rekomendasi Pintar** | Wajib (Main Quest AI/DS) | Fase 2 (`backend-ai` FastAPI); Fase 1 Fullstack memakai fallback menu terpopuler dari PostgreSQL. |
| F-09 | **Forecasting Bahan Baku & Peringatan Stok Kritis (1–2 Hari)** | Wajib (Main Quest AI/DS) | Fase 2 (`backend-ai` FastAPI + `Recharts` di Admin); Fase 1 Fullstack menyiapkan tabel stok bahan & UI mock/fallback aman. |
| F-10 | **Dashboard Analitik & Engagement** | Tambahan (Opsional/Pelengkap) | Agregasi metrik PostgreSQL (redemption rate, mission completion rate, distribusi tier) di panel Admin. |
| F-11 | **Chatbot Informasi Ilmora Cafe** | Tambahan (Opsional/Pelengkap) | Fase 2 (`backend-ai` FastAPI + Gemini); dikerjakan hanya jika seluruh alur utama sudah stabil. |

---

## 4. Batasan Ketat (Out of Scope MVP)

Fitur berikut **TIDAK** dikerjakan dalam capstone MVP:
- Integrasi langsung ke software POS, stok, keuangan, atau PPIC milik induk perusahaan (PT Saraya).
- Payment gateway / pembayaran digital online.
- Aplikasi mobile native (Android/iOS).
- Gateway notifikasi WhatsApp atau Push Notification eksternal.
- Penggunaan data pelanggan/keuangan asli milik PT Saraya (seluruh transaksi dan histori menggunakan simulasi kasir & data sintetis).
- Fitur multi-cabang (scope leaderboard & operasional hanya 1 cabang Ilmora Cafe).

---

## 5. Non-Functional Requirements (NFR)
- **Keamanan & Validasi**: Password hashing memakai `bcryptjs` dan otorisasi sesi memakai JWT (`jsonwebtoken`); seluruh payload mutasi divalidasi dengan `Joi` di Express; penentuan hasil Roulette dan pemotongan poin wajib *server-authoritative* di dalam database transaction (`withTx`) dengan row-locking (`FOR UPDATE`).
- **Responsivitas & Aksesibilitas**: Seluruh halaman Customer wajib nyaman di layar mobile (`390px`) dan desktop (`1280px+`), kontras teks minimal WCAG AA, dan navigasi keyboard berfungsi pada seluruh kontrol interaktif.
- **Resiliensi Layanan**: Jika `backend-ai` (FastAPI) offline atau timeout, `backend-web` wajib tetap beroperasi normal dengan graceful fallback (tidak menyebabkan crash halaman Customer/Admin).
