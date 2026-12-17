# Design System & UI Reference — Ilmora Cafe

**Single Source of Truth Visual**: Proyek Google Stitch **Ilmora Cafe Loyalty App**  
- **Link Proyek Google Stitch (Web)**: https://stitch.withgoogle.com/projects/10000039357181934175  
- **Stitch Project Resource**: `projects/10000039357181934175`  
- **Stitch Design System ID**: `assets/41cfddbce1d14e6eb75346ebfb24d70d` (*Ilmora Gamified Loyalty*)  
- **Panduan untuk AI Agent Rekan Tim**: Jika menggunakan Stitch MCP saat implementasi kode di `frontend/`, panggil `get_screen` / `download_file` menggunakan `projectId: "10000039357181934175"` dan `screenId` pada tabel di bawah (atau buka tautan proyek di atas). Seluruh layar Customer telah dilokalisasikan ke **Bahasa Indonesia**, satuan **Poin/XP**, mata uang **Rupiah (`Rp`)**, dan diperbarui dengan **Unified Season Battle Pass**.

---

## 1. Design Tokens Resmi (Stitch Theme)

> **Catatan Migrasi**: Prototipe awal di `tailwind.config.js` masih memakai palet lama (`espresso: #6F4E37`, `peri: #2B92C4`). Saat migrasi ke `frontend/`, seluruh token diselaraskan ke palet resmi Google Stitch di bawah ini.

### A. Palet Warna
| Token | Hex | Penggunaan |
| :--- | :--- | :--- |
| `primary` | `#286B80` (base) / `#005367` | Tombol aksi utama (Claim, Spin, Submit), indikator tab aktif, highlight utama |
| `secondary` | `#5CAAC4` (brand cyan) / `#00677F` | Track XP progress bar, badge tier, ring milestone, aksen gamifikasi |
| `tertiary` | `#E8D2B5` (warm cream) / `#584933` | Chip saldo poin/koin, aksen pencapaian, pill tag hangat |
| `espresso` | `#2C1810` / `#3D2314` | Teks kontras tinggi, surface gelap VIP/footer, tampilan QR card |
| `canvas` | `#F7FAFB` / `#FFF8F6` | Latar belakang utama halaman |
| `surface-soft` | `#EAF5F8` / `#FFE9E2` | Kartu lembut, bagian bawah voucher card, toast streak |
| `surface-card` | `#FFFFFF` | Kartu katalog menu, dialog, bottom navigation dock |
| `error` | `#BA1A1A` | Validasi input gagal, peringatan stok kritis `<= 2 hari` |

### B. Tipografi
- **Headings, Angka Poin/XP, & Labels**: `Plus Jakarta Sans` (weight `600`–`800`, tight tracking `-0.01em` s.d. `-0.03em` untuk headline).
- **Body Copy, Deskripsi Menu, & Tabel**: `Inter` (weight `400`–`500`, `14px` default body).

### C. Bentuk & Elevasi
- **Standard Cards**: `rounded-2xl` (`16px`) dengan border tipis `rgba(40, 107, 128, 0.08)`.
- **Hero / Tier Passport**: `rounded-3xl` (`24px`).
- **Buttons, Pills & XP Bars**: `rounded-full` (`9999px`).
- **Mobile-First & Responsive**: Target mobile canvas `390px` (dengan bottom navigation dock) dan desktop `1280px+` (container max-width `1200px`).

---

## 2. Pemetaan Screen Referensi Google Stitch

### A. Customer Journey (Desktop — Versi Terlokalisasi & Updated di Stitch)
| No | Screen di Stitch | Stitch Screen ID Aktif (`projects/10000039357181934175/screens/<id>`) | Mapping Fitur | Catatan Implementasi Frontend |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `1. Login & Register` | `bf0b9ebcfda3410c90dfdb49b1701d01` *(edited in-place)* | F-01 | Hubungkan ke endpoint `POST /api/auth/login` & `POST /api/auth/register` (JWT Bearer) + validasi error inline (tanpa Google/SMS OTP). |
| 2 | `2. Home Dashboard` | `a74ec6d1223e42d7a440ea14bab94cd8` *(v2 ID/Rp)* | F-01, F-03, F-04 | Kartu QR Member (`qrcode.react`), saldo Poin, Level/Tier, ringkasan **Season Battle Pass**, & preview menu `Rp`. |
| 3 | `3. Leaderboard` | `9503be1c055342d380f576d23d8e0d0c` *(v2 ID/Poin)* | F-03 | Tab toggle **Harian** & **Bulanan** (`Poin` / `XP`); panggil `GET /api/leaderboard?period=...`. |
| 4 | `4. Season Battle Pass & Misi` | `2c06157fe8f24e67bdc8b94f00a00ea4` *(v2 Battle Pass)* | **F-04 (Unified Battle Pass)** | Header **Season 1: Seduh Kampus** (2–3 bln fleksibel), track **Pass Level Rewards** (Level 1–10+), tab **Misi Harian** & **Misi Mingguan** (dual reward `XP Pass + Poin`), & **Pencapaian**. |
| 5 | `5. Roulette Mini-Game` | `00bc7590d10c468bb9070fcb230de0fe` *(v2 ID/Poin)* | F-05 | Roda hologram SVG kustom (`CustomerRoulettePage.jsx`) dengan proyeksi 3D; tombol `Putar Roda (50 Poin)` memanggil `POST /api/roulette/spin`, putar ke `winningIndex` dari server. |
| 6 | `6. Rewards Catalog` | `9b86b3f3f76f4a0d8302781cffc3706d` *(v2 ID/Rp)* | F-05 | Katalog tukar `Poin` berhadiah `Rp`/menu + dompet Voucher QR (`ILMORA-VOUCHER:<CODE>`). |
| 7 | `7. Personalized Recommendations` | `c76542f05d8a4bacad2a9fbb8cbbd5bc` *(v2 ID/Rp)* | F-08 | Fase 1 tampilkan menu terpopuler (`Rp`); Fase 2 sambungkan ke `backend-ai` (FastAPI). |
| 8 | `8. Transaction History` | `c5241d41f2b744adb28787bfd0f66ab5` *(v2 ID/Rp)* | F-02 | Daftar riwayat transaksi kasir (`Rp`) & perolehan `Poin`/`XP`. |
| 9 | `9. Profile & Settings` | `3fb542d50f0c4a75b5a2803efab81684` *(v2 ID/Poin)* | F-01 | Edit nama/no HP via `PATCH /api/me/profile` (JWT). |
| 10 | `10. Promo & Announcements Inbox` | `f55543013bfa492da1af4ca1cafe9387` *(v2 ID/Poin)* | F-07 | Daftar pengumuman, event, dan kode promo aktif kafe. |

### B. Staff, Kasir & Admin Journey (Desktop)
| No | Screen di Stitch | Stitch Screen ID (`projects/10000039357181934175/screens/<id>`) | Mapping Fitur | Catatan Implementasi Frontend |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `1. Staff Login` | `d72d0dfe1947452480af0705e39c1674` | F-01 | Login staff dengan redirect otomatis sesuai role (`kasir` / `admin`). |
| 2 | `2. Transaksi Kasir` & `3. Konfirmasi Transaksi Sukses` | `2a8af5255b3749fc822744d92a3697ed`, `ea5552baccb341f7b000c20d46968dbe` | F-02, F-05 | Scan QR via `html5-qrcode` atau input manual ID Member/Voucher; input item menu & tampilkan struk poin/XP. |
| 3 | `4. Manajemen Gamifikasi & Member` | `92c5c70aba6040c1a0c2567a8b1ca585` | F-06 | Tabel member, edit status/poin, & overview tier. |
| 4 | `5. Analitik Dashboard` | `52a7cb3888464a0ca6784b472663d5eb` | F-10 | Grafik `Recharts`: redemption rate, mission completion rate, distribusi tier. |
| 5 | `6. Forecasting Bahan Baku` | `246c65ba9b4f4f7fa480226583376450` | F-09 | Grafik `Recharts` prediksi 7 hari + alert badge merah stok kritis `1–2 hari`. |
| 6 | `7. Manajemen Promo & Broadcast` | `26c3b04fa0c14d82b7ebb443acd2657f` | F-07 | Form CRUD promo/pengumuman dengan validasi tanggal kedaluwarsa. |
| 7 | `8. Konfigurasi Reward & Misi` (*+ Season Battle Pass*) | `6e685af9c7d44a659aa6faa65bf7bb28` | **F-04, F-06** | Sudah mencakup panel CRUD **Manajemen Season Battle Pass** (nama season, `start_date`/`end_date` 2–3 bln fleksibel, reward per level) + Misi + Katalog Reward + Roulette + Tier. |

### C. Pemetaan Rute URL Frontend Aktif (`frontend/src/App.jsx`)
| URL Path | Halaman / Komponen | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `/` | `CustomerLandingPage.jsx` | Publik | Landing page publik Ilmora Cafe: showcase menu unggulan, info & promo (`#promo`), ringkasan Battle Pass (`#battle-pass`), katalog menu berpaginasi (`#menu`), & pratinjau peringkat (`#peringkat`). |
| `/login` | `CustomerAuthPage.jsx` | Publik | Masuk & daftar akun member customer. |
| `/app/beranda` | `CustomerHomePage.jsx` | Customer | Dashboard member, QR ID, saldo Poin/XP, & ringkasan Season Battle Pass. |
| `/app/battle-pass` | `CustomerBattlePassPage.jsx` | Customer | Track hadiah level Season Battle Pass, Misi Harian/Mingguan, & Pencapaian. |
| `/app/roulette` | `CustomerRoulettePage.jsx` | Customer | Mini-game Roda Keberuntungan hologram 3D & riwayat putaran terakhir. |
| `/app/rewards` | `CustomerRewardsPage.jsx` | Customer | Katalog tukar poin & Dompet Voucher QR. |
| `/app/leaderboard` | `CustomerLeaderboardPage.jsx` | Customer | Papan peringkat Harian & Bulanan. |
| `/app/rekomendasi` | `CustomerRecommendationsPage.jsx` | Customer | Katalog menu & rekomendasi personalisasi. |
| `/app/riwayat` | `CustomerHistoryPage.jsx` | Customer | Riwayat transaksi kasir & perolehan Poin/XP. |
| `/app/inbox` | `CustomerInboxPage.jsx` | Customer | Kotak masuk promo & pengumuman kafe. |
| `/app/profil` | `CustomerProfilePage.jsx` | Customer | Profil member, pengaturan akun, & logout. |
| `/staff/login` | `StaffLoginPage.jsx` | Publik | Login portal staf (Kasir & Admin). |
| `/staff/kasir` | `CashierPosPage.jsx` | Kasir & Admin | Input transaksi POS, scan QR member & redeem voucher. |
| `/staff/admin/*` | `Admin*Page.jsx` | Admin | Analitik, forecasting bahan baku, manajemen member, gamifikasi, & promo. |

---

## 3. Aturan Kualitas UI (Anti-Slop & Aksesibilitas)
- Setiap halaman berdata wajib menangani 3 state: **Loading** (skeleton/spinner), **Empty** (pesan informatif), dan **Error** (pesan jelas + tombol coba lagi).
- Kontras teks wajib memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3:1` teks besar).
- Semua tombol/modal/tabs harus dapat dioperasikan via keyboard (`Tab`, `Enter`, `Escape` pada dialog dari `shadcn/ui`) dan minimum target sentuh `44px` di mobile.
- Bersihkan seluruh label sisa prototipe lama (`aurora.id`) saat migrasi dari `src/App.jsx`.
