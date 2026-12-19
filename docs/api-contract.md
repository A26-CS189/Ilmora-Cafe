# API Contract & Database Design Overview — Ilmora Cafe

Dokumen ini menjadi kontrak formal antara `frontend/`, `backend-web/`, dan `backend-ai/` (FastAPI) di atas database **PostgreSQL 16 murni**.

---

## 1. Standar Format Respons & Error

Seluruh endpoint `backend-web` mengembalikan JSON terstandar melalui Global Error Middleware:

```json
// Sukses
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 45 }
}

// Gagal (Validasi Joi/Zod, Auth, Stok/Poin Kurang, Internal)
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_POINTS",
    "message": "Saldo poin tidak mencukupi untuk memutar roulette.",
    "details": []
  }
}
```

---

## 2. Arsitektur Tabel PostgreSQL (Outline Fase 3)

Skema rinci (tipe kolom, constraint, index) akan difinalisasi pada langkah **Desain Database PostgreSQL**, dengan pembagian kepemilikan tabel berikut:

### A. Tabel Auth (`users` pada `backend-web/sql/schema.sql`)
- `users` (`id`, `name`, `email`, `password_hash`, `role`: `'member' | 'kasir' | 'admin'`, `is_active`, `created_at`)

### B. Tabel Bisnis (Dikelola `pg` SQL murni di `backend-web/sql/`)
1. **Profil & Menu**:
   - `member_profiles`: `id`, `user_id` (FK -> `user.id`), `member_code` (mis. `ILM-001`), `phone`, `points_balance`, `total_xp`, `tier` (`Bronze|Silver|Gold|Platinum`), `visits_count`.
   - `menu_items`: `id`, `slug`, `category` (`coffee|non|pastry`), `name`, `description`, `price`, `point_reward`, `rating`, `image_url`, `tags` (untuk content-based AI nanti), `is_active`.
2. **Transaksi & Ledger (Sumber Leaderboard Dinamis)**:
   - `transactions`: `id`, `member_id`, `cashier_id`, `total_amount`, `points_earned`, `xp_earned`, `items_snapshot` (JSONB), `created_at`.
   - `point_logs`: `id`, `member_id`, `source_type` (`transaction|mission|pass_tier|roulette|redeem|admin_adjust`), `source_id`, `delta` (+/-), `created_at`.
   - `xp_logs`: `id`, `member_id`, `source_type` (`transaction|mission|admin_adjust`), `source_id`, `delta` (+), `created_at`.
   - *Query Leaderboard Bulanan*:
     ```sql
     SELECT m.id, m.member_code, u.name, SUM(x.delta) AS period_xp
     FROM xp_logs x
     JOIN member_profiles m ON m.id = x.member_id
     JOIN "user" u ON u.id = m.user_id
     WHERE x.created_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'
     GROUP BY m.id, m.member_code, u.name
     ORDER BY period_xp DESC
     LIMIT 20;
     ```
   - **Karakteristik *Real-Time*, Keterbatasan, & Mitigasi Leaderboard Dinamis**:
     - **100% *Real-Time* di Lapisan Data**: Begitu transaksi kasir selesai atau misi diklaim masuk ke `point_logs` / `xp_logs`, pemanggilan endpoint `/api/leaderboard` langsung menghitung total paling mutakhir. Jika tampilan UI di `frontend/` ingin diperbarui otomatis tanpa *refresh* manual, gunakan *auto-refetch/polling* berkala (misal tiap 15–30 detik) atau SSE/WebSocket.
     - **Keterbatasan Skalabilitas**: Query melakukan agregasi berulang (`SUM`, `GROUP BY`, `JOIN`, `ORDER BY`) tiap kali dipanggil; tanpa index yang tepat pada jutaan baris, PostgreSQL berisiko melakukan *Sequential Scan* dan membebani CPU.
     - **Relevansi & Mitigasi Ilmora Cafe**: Pada skala ratusan hingga ribuan transaksi per bulan, query berjalan dalam hitungan milidetik. Sebagai mitigasi baku di migrasi PostgreSQL, **wajib pasang composite index pada `(created_at, member_id)`** di tabel `point_logs` dan `xp_logs`, serta tambahkan *short-TTL cache* (15–30 detik) bila beban akses meningkat.
3. **Unified Season Battle Pass & Misi**:
   - `battle_passes`: `id`, `name`, `description`, `start_date`, `end_date` (default 2–3 bulan, fleksibel diubah Admin), `is_active`.
   - `battle_pass_tiers`: `id`, `pass_id`, `level_number`, `required_xp`, `reward_type` (`points|voucher`), `reward_points`, `reward_id` (FK opsional ke `rewards`).
   - `member_pass_claims`: `id`, `member_id`, `pass_id`, `tier_id`, `claimed_at` (unique `(member_id, tier_id)`).
   - `missions`: `id`, `pass_id` (**nullable** — terikat ke Pass aktif atau `NULL` untuk event khusus), `cadence` (`daily|weekly|special`), `title`, `description`, `rule_type` (`tx_count|min_spend|category_combo|checkin`), `target_value`, `reward_points`, `reward_xp`, `is_active`.
   - `member_mission_progress`: `id`, `member_id`, `mission_id`, `period_key` (mis. `2026-12-06` untuk daily, `2026-W49` untuk weekly), `current_value`, `is_completed`, `claimed_at`.
   - `achievements` & `member_achievements`: lencana milestone jangka panjang.
4. **Roulette, Rewards Catalog & Voucher QR**:
   - `rewards`: `id`, `name`, `description`, `points_cost`, `discount_type`, `discount_value`, `valid_days`, `is_active`.
   - `roulette_prizes`: `id`, `label`, `subtitle`, `color_hex`, `weight`, `prize_type` (`points|voucher|none`), `points_value`, `reward_id`, `is_active`.
   - `vouchers`: `id`, `member_id`, `code` (unik, untuk `ILMORA-VOUCHER:<CODE>`), `label`, `source_type` (`redeem|roulette|battle_pass|promo`), `status` (`active|used|expired`), `expires_at`, `used_at`, `redeemed_by_staff_id`.
5. **Promo Broadcast, Bahan Baku, & Tutup Operasional**:
   - `promos`: `id`, `title`, `code`, `description`, `bonus_points`, `start_date`, `end_date`, `is_active`.
   - `ingredients`, `recipes`, `stock_movements`, `production_batches`, & `operational_closings` (`migrate-004.sql`).

---

## 3. Kontrak Endpoint `frontend/` <-> `backend-web/`

### A. Auth (JWT `jsonwebtoken` + `bcryptjs`)
- `POST /api/auth/register` — Daftar member baru (`role: 'member'`), kembalikan `{ token, user, bonus_points }`.
- `POST /api/auth/login` — Login member/kasir/admin, kembalikan `{ token, user }`.
- `GET /api/auth/me` — Validasi Bearer token JWT & kembalikan profil ringkas pengguna aktif.

### B. Customer Endpoints (`role: customer`)
| Method & Path | Fungsi | Catatan Validasi |
| :--- | :--- | :--- |
| `GET /api/me/dashboard` | Ringkasan profil, saldo poin, XP, tier, active Battle Pass progress, & notifikasi promo | Auth required |
| `GET /api/me/transactions` | Riwayat transaksi & log poin/XP | Pagination `page`, `limit` |
| `GET /api/leaderboard?period=daily\|monthly` | Papan peringkat harian / bulanan | Agregasi dinamis `Asia/Jakarta` |
| `GET /api/battle-pass/active` | Detail Season Pass aktif, daftar level & status klaim, serta misi daily/weekly & progresnya | - |
| `POST /api/missions/:id/claim` | Klaim reward misi selesai -> tambah `Pass XP` & `Points` secara atomik | Tolak jika belum selesai atau sudah diklaim di `period_key` ini |
| `POST /api/battle-pass/tiers/:tierId/claim` | Klaim reward milestone level Pass (Bonus Poin atau terbit Voucher QR) | Tolak jika `pass_xp < required_xp` atau sudah diklaim |
| `GET /api/rewards` | Katalog reward & konfigurasi hadiah roulette | - |
| `POST /api/rewards/:id/redeem` | Tukar poin dengan voucher katalog | Transaksi atomik + cek saldo |
| `POST /api/roulette/spin` | Putar roulette: cek & potong poin di server, pilih hadiah berbobot, kembalikan `winningIndex` + `prize` + `voucher` (jika dapat) | `SELECT ... FOR UPDATE` pada `member_profiles` |
| `GET /api/me/vouchers` | Daftar voucher aktif, terpakai, dan kedaluwarsa beserta payload QR | - |
| `GET /api/promos` | Daftar pengumuman & promo aktif kafe | - |
| `GET /api/recommendations` | Rekomendasi menu personal (proxy ke `backend-ai` jika aktif, atau fallback menu populer) | Graceful fallback wajib |

### C. Kasir Endpoints (`role: kasir` atau `admin`)
| Method & Path | Fungsi | Catatan Validasi |
| :--- | :--- | :--- |
| `GET /api/kasir/members/lookup?q=<code_or_qr>` | Cari member berdasarkan `member_code` atau hasil scan QR | - |
| `GET /api/kasir/transactions` | Riwayat transaksi, diurutkan dari yang terbaru | `source=pos` mengecualikan impor DS dan transaksi bertanggal mendatang. Gunakan `page` dan `limit` untuk navigasi. |
| `POST /api/kasir/transactions` | Catat transaksi simulasi dan hitung poin, XP membership, serta `pass_xp_earned` | Member dapat mengisi `promo_code` dan `voucher_code`. Promo diperiksa berdasarkan tanggal, hari, jam WIB, dan kategori menu. Promo otomatis yang memenuhi syarat ikut berlaku. Bonus poin dijumlahkan dan pengganda Pass XP tertinggi berlaku. |
| `POST /api/kasir/vouchers/redeem` | Validasi & tandai voucher (`code` / `ILMORA-VOUCHER:<CODE>`) menjadi `used` | Tolak jika sudah `used` atau `NOW() > expires_at` |
| `GET /api/ingredients/restocks` | Riwayat pembelian dan restok dari catatan stok masuk staf | Kasir dan admin. Terima `page` dan `limit`, kembalikan `items` dan `has_more`. |

### D. Admin Endpoints (`role: admin`)
| Method & Path | Fungsi |
| :--- | :--- |
| `GET/POST/PATCH /api/admin/battle-passes` | Kelola Season Battle Pass (nama, `start_date`, `end_date` fleksibel 2–3 bln atau custom, aktif/nonaktif) & tier rewards |
| `GET/POST/PATCH/DELETE /api/admin/missions` | CRUD misi harian/mingguan/spesial |
| `GET/POST/PATCH/DELETE /api/admin/rewards` & `/api/admin/roulette-prizes` | CRUD katalog reward & bobot hadiah roulette |
| `GET/POST/PATCH/DELETE /api/admin/promos` | CRUD pusat informasi & promo broadcast (validasi tanggal kedaluwarsa >= hari ini) |
| `GET /api/admin/members` & `PATCH /api/admin/members/:id` | Kelola data member & penyesuaian manual jika diperlukan |
| `GET /api/admin/analytics` | Metrik engagement, termasuk `transactions_pos_total` dan `revenue_pos_total` untuk seluruh transaksi POS tercatat. |
| `GET /api/admin/forecast` | Prediksi stok 7 hari dan alert. `items[].daily_series` berisi tanggal, hari, dan estimasi dari pemakaian 28 hari terakhir. Seri kosong bila belum ada riwayat pemakaian. `unit` dan `factor` menentukan konversi satuan tampilan ke stok dasar. |

---

## 4. Kontrak Internal `backend-web/` <-> `backend-ai/` (FastAPI)

*Diaktifkan pada Fase 2 (`AI_ENABLED=true`). Selama `AI_ENABLED=false`, `backend-web` langsung menjalankan fallback deterministik.*

1. **`POST /ai/recommendations`**
   - **Request**: `{ "member_id": "ILM-001", "transaction_history": [...], "menu_catalog": [...], "top_n": 4 }`
   - **Response**: `{ "strategy": "content_based" | "popular_fallback", "items": [{ "menu_id": "...", "score": 0.91, "reason": "..." }] }`
2. **`POST /ai/forecast/ingredients`**
   - **Request**: `{ "usage_history": [{ "date": "2026-11-01", "ingredient_id": "oat-milk", "qty": 12.5 }], "current_stocks": [{ "ingredient_id": "oat-milk", "name": "Oat Milk", "stock": 18, "unit": "L" }], "horizon_days": 7 }`
   - **Response**: `{ "forecasts": [...], "critical_alerts": [{ "ingredient_id": "oat-milk", "estimated_days_remaining": 1.4, "severity": "CRITICAL" }], "manager_summary": "..." }`
3. **`POST /ai/chat`** *(Fitur Tambahan Opsional)*
   - **Request**: `{ "message": "Apakah ada ruang WFA indoor?", "context": { "menus": [...], "promos": [...], "cafe_info": {...} } }`
   - **Response**: `{ "reply": "...", "sources": [...] }`
