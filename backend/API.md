# Ilmora Cafe — Daftar API (backend)

Semua path diawali `/api`. Login membawa `Authorization: Bearer <token>`.
Role: **member**, **kasir**, **admin** (di frontend "member" = `customer`).
Tim DS/AI memakai header `x-api-key` untuk `/api/ds/*`.

## Akun demo (dari `seed-002.sql`)
admin@ilmora.id / admin123 · kasir@ilmora.id / kasir123 · andara@student.ac.id / member123 (+5 member lain)

## Aturan
- Poin = Rp1.000 → 1 poin. XP = 2 × poin. Promo menambah bonus poin / pengali XP otomatis.
- Tier dari XP total: Bronze 0 · Silver 1.000 · Gold 2.500 · Platinum 5.000.
- Battle Pass: `pass_xp` (XP musim berjalan), 250 XP per level, maks. level 10.
- Misi: `daily` / `weekly` / `season`; hadiah bisa diklaim sekali per periode.
- Roulette: 1× spin per hari. Hadiah voucher berlaku 7 hari. Reward & tier Battle Pass menghasilkan voucher 14 hari.

## Publik
`GET /menu` · `GET /promos` · `GET /spin/prizes` · `POST /auth/register` · `POST /auth/login`

## Member
`GET /auth/me` · `GET /members/me` · `GET /members/me/transactions` · `GET /members/leaderboard`
`GET /missions` · `POST /missions/:id/claim`
`GET /battle-pass` · `POST /battle-pass/tiers/:id/claim`
`GET /rewards` · `POST /rewards/:id/redeem` · `GET /rewards/my-redemptions`
`GET /spin/status` · `POST /spin` · `GET /spin/history`
`GET /vouchers/my` · `GET /achievements`

## Kasir (dan admin)
`GET /members/lookup/:code` · `POST /transactions` · `GET /transactions`
`GET /vouchers/:code` · `POST /vouchers/:code/use`
`GET /ingredients` · `POST /ingredients/:id/stock` · `GET /ingredients/:id/movements`
`GET /recipes` · `GET /recipes/:menuId` · `POST /production` · `GET /production` · `GET /production/:id`
`GET /forecast/ingredients`

## Admin
`GET /admin/dashboard` · `GET|POST /admin/staff` · `PATCH /admin/staff/:id` · `GET /admin/members` · `PATCH /admin/members/:id`
`POST|PUT|DELETE /menu` · `GET /missions/all` · `POST|PUT|DELETE /missions` · `POST|PUT /rewards`
`POST|PUT /spin/prizes` · `PUT /battle-pass/:id` · `POST /battle-pass/:id/tiers` · `PUT /battle-pass/tiers/:tierId`
`POST|PUT|DELETE /promos` · `GET /vouchers` · `POST|PUT|DELETE /ingredients` · `PUT /recipes/:menuId`

## Tim DS / AI (header `x-api-key`)
`GET /ds/transactions` · `GET /ds/members/summary` · `GET /ds/ingredients/usage`

## Contoh body transaksi
```json
{ "member_code": "ILM-001", "payment": "qris", "promo_code": "UPNJATIM",
  "items": [{ "menu_item_id": 14, "qty": 1 }] }
```
