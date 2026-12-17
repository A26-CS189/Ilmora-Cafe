# Backend Web Ilmora Cafe (`Express + JWT + PostgreSQL`)

API utama sistem membership gamifikasi Ilmora Cafe: autentikasi dan RBAC (member, kasir, admin),
transaksi kasir, poin/XP/tier, misi, Battle Pass, reward & voucher QR, roulette, promo, leaderboard,
analitik admin, stok bahan (forecast), serta endpoint data untuk tim Data Science dan AI.
Format respons dan nama endpoint mengikuti [../docs/api-contract.md](../docs/api-contract.md);
daftar lengkap dan selisihnya ada di [API.md](API.md).

## Menjalankan tanpa Docker
```bash
cd backend-web
cp .env.example .env        # isi DATABASE_URL (PostgreSQL lokal) dan JWT_SECRET
npm install
npm run db:setup            # schema + migrasi + data contoh (aman diulang)
npm run dev                 # http://localhost:3000
```
Akun demo: `admin@ilmora.id` / `admin123`, `kasir@ilmora.id` / `kasir123`, `andara@student.ac.id` / `member123`.

## Menjalankan dengan Docker
Dari root repo: `docker compose up -d --build` (backend otomatis menjalankan `db:setup` saat start).

## Pengujian
```bash
npm run test:api            # 73 skenario black box (server harus menyala di PORT yang sama)
```

## Struktur
- `src/routes/` — endpoint per domain (auth, me, kasir, admin, battlepass, roulette, ...)
- `src/lib/` — logika inti: poin/XP, transaksi, misi, voucher, achievement, validasi Joi, format respons
- `src/middleware/` — autentikasi JWT dan RBAC
- `sql/` — `schema.sql`, `migrate-00x.sql`, `seed*.sql` basis data PostgreSQL (dijalankan oleh `scripts/db-setup.js`)
- `scripts/smoke-test.mjs` — uji fungsional otomatis
