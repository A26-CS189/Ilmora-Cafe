# Backend Web Ilmora Cafe — Daftar API

Semua respons: sukses `{ "success": true, "data": ..., "meta"?: ... }`, gagal
`{ "success": false, "error": { "code", "message", "details": [] } }`.
Autentikasi: header `Authorization: Bearer <token>` (JWT dari `/api/auth/login`). Peran: **member**, **kasir**, **admin**.

## Aturan gamifikasi (mengikuti frontend dan Project Plan)
| Aturan | Nilai |
|---|---|
| Poin | Rp1.000 → 1 poin (default; admin dapat mengubah rasio) |
| XP | 2 XP per unit Rp1.000 (default) |
| Tier (XP total) | Bronze 0 · Silver 1.000 · Gold 2.500 · Platinum 5.000 |
| Bonus member baru | +100 poin |
| Roulette | 50 poin per putaran; hadiah dipilih berbobot di server; voucher berlaku 14 hari |
| Battle Pass | Pass XP musim berjalan, 250 XP per level, maks. level 10; voucher hadiah berlaku 21 hari |
| Misi | `daily` / `weekly` / `special`; klaim sekali per periode (WIB); aturan `tx_count`, `min_spend`, `category_combo`, `spend_total` |
| Voucher | `ILM-CAT-XXXX` (reward), `ILM-WHL-XXXX` (roulette), `ILM-BP3-XXXX` (Battle Pass); QR `ILMORA-VOUCHER:<kode>` |

## Publik
`POST /api/auth/register` · `POST /api/auth/login` · `GET /api/menu` · `GET /api/promos` · `GET /api/settings`
`GET /api/battle-pass/active` · `GET /api/roulette/prizes` · `GET /api/leaderboard?period=daily|monthly|all` (nama disamarkan)

## Member
`GET /api/auth/me` · `GET /api/me/dashboard` · `GET /api/me/transactions` · `GET /api/me/vouchers` · `GET /api/me/achievements` · `PATCH /api/me/profile`
`POST /api/missions/:id/claim` · `POST /api/battle-pass/tiers/:tierId/claim`
`GET /api/rewards` · `POST /api/rewards/:id/redeem`
`POST /api/roulette/spin` · `GET /api/roulette/history` · `GET /api/recommendations`

## Kasir (dan admin)
`GET /api/kasir/members?q=` · `GET /api/kasir/members/lookup?q=` · `POST /api/kasir/transactions` · `GET /api/kasir/transactions`
`GET /api/kasir/vouchers` · `GET /api/kasir/vouchers/:code` · `POST /api/kasir/vouchers/redeem`
`GET /api/ingredients` · `POST /api/ingredients/:id/stock` · `GET /api/recipes` · `POST /api/production`

## Admin
`/api/admin/staff` · `/api/admin/members` (PATCH: penyesuaian poin/XP, aktif/nonaktif)
`/api/admin/battle-passes` (+ `/:id/tiers`, `/tiers/:tierId`) · `/api/admin/missions` · `/api/admin/rewards`
`/api/admin/roulette-prizes` · `/api/admin/promos` · `PUT /api/admin/settings/conversion`
`GET /api/admin/analytics` · `GET /api/admin/forecast`

## Tim DS / AI (header `x-api-key`)
`GET /api/ds/transactions` · `GET /api/ds/members/summary` · `GET /api/ds/ingredients/usage`

## Selisih dengan docs/api-contract.md (perlu disepakati tim)
1. **Autentikasi** memakai JWT (`/api/auth/login|register|me`), bukan Better Auth (`/api/auth/sign-in/email`, sesi cookie).
2. **Akses data** memakai `pg` + SQL langsung dan `schema.sql`/migrasi, bukan Sequelize.
3. **Ledger** poin dan XP berada dalam satu tabel `point_ledger` (kolom `points_delta`, `xp_delta`), bukan `point_logs` dan `xp_logs` terpisah.
4. **Validasi** memakai Joi; dokumentasi Swagger belum dibuat (daftar ini sebagai gantinya).
5. Endpoint stok bahan (`/api/ingredients`, `/api/recipes`, `/api/production`) adalah tambahan di luar kontrak.
6. Rekomendasi: `GET /api/recommendations` memakai backend-ai bila `AI_ENABLED=true`; bila tidak aktif atau gagal, fallback menu terpopuler.
