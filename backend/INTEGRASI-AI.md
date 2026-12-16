# Integrasi backend-web -> backend-ai

Menghubungkan backend Express (`backend/`) ke backend-ai FastAPI sesuai
kontrak `docs/api-contract.md` §3B, §3D, dan §4.

## Endpoint baru di backend-web

| Endpoint | Auth | Perilaku |
| :--- | :--- | :--- |
| `GET /api/recommendations?top_n=5` | member | Ambil `member_code`, riwayat transaksi, dan katalog menu dari PostgreSQL, kirim ke `POST /ai/recommendations`. Fallback: menu terlaris dari DB. |
| `GET /api/admin/forecast?horizon_days=7` | admin | Ambil pemakaian bahan (`v_ds_ingredient_usage_daily`) dan stok (`ingredients`), kirim ke `POST /ai/forecast/ingredients`. Fallback: alert stok minimum dari DB. |
| `POST /api/chat` `{ "message": "..." }` | login | Kirim pesan + konteks menu ke `POST /ai/chat`. Fallback: balasan sopan AI tidak aktif. |

Respons mengikuti format kontrak §1: `{ "success": true, "data": { ... } }`.

## Konfigurasi (`backend/.env`)

```env
AI_ENABLED=true
AI_SERVICE_URL=http://localhost:8000
AI_TIMEOUT_MS=5000
```

- `AI_ENABLED=false` (default): backend-ai tidak dipanggil sama sekali,
  fallback deterministik langsung jalan.
- `AI_SERVICE_URL`: lokal `http://localhost:8000`; di docker-compose
  `http://backend-ai:8000` (sudah disiapkan di `docker-compose.yml`,
  tinggal set `AI_ENABLED=true` dan jalankan profile `ai`/`full`).
- Backend-ai mati/timeout/error: otomatis fallback, endpoint tetap 200.

## Menjalankan untuk demo

```bash
# 1) backend-ai (terminal 1)
cd backend-ai && uvicorn app.main:app --port 8000

# 2) backend-web (terminal 2) — PostgreSQL harus jalan & schema.sql terpasang
cd backend && npm install && AI_ENABLED=true npm start
```

Catatan: folder `backend-web/` di repo masih kerangka kosong; backend
Express yang berjalan ada di `backend/`. Integrasi ini dipasang di
`backend/` agar langsung bisa didemokan. Bila tim memindahkan backend
ke `backend-web/`, berkas `src/services/aiClient.js`,
`src/services/aiFallback.js`, dan `src/routes/ai.js` tinggal dipindah
apa adanya.

Katalog menu yang dikirim ke backend-ai memakai `category` sebagai tag
awal karena `menu_items` belum punya kolom `tags` (kontrak §2B);
popularitas dihitung dari total qty `transaction_items`.

## Uji

```bash
cd backend && npm test
```

Menguji klien AI (mock fetch: nonaktif, sukses, backend-ai mati) dan
fallback deterministik. Uji endpoint penuh butuh PostgreSQL + backend-ai
berjalan.
