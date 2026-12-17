# Integrasi backend-web -> backend-ai

Menghubungkan backend Express (`backend-web/`) ke `backend-ai` (FastAPI) sesuai kontrak `docs/api-contract.md` §3B, §3D, dan §4.

## Endpoint Terintegrasi di `backend-web/`

| Endpoint | Route File | Auth | Perilaku |
| :--- | :--- | :--- | :--- |
| `GET /api/recommendations?top_n=4` | `src/routes/recommendations.js` | member | Ambil `member_code`, riwayat transaksi, dan katalog menu dari PostgreSQL, kirim ke `POST /ai/recommendations`. Fallback: menu terlaris 30 hari dari DB. |
| `GET /api/admin/forecast` | `src/routes/admin.js` | admin | Ambil pemakaian bahan & stok dari PostgreSQL, kirim ke `POST /ai/forecast/ingredients`. Fallback: baseline harian + alert stok minimum. |
| `POST /api/chat` `{ "message": "..." }` | `src/routes/chat.js` | login | Kirim pesan + konteks menu ke `POST /ai/chat`. Fallback: balasan sopan AI tidak aktif. |

Respons seluruh endpoint mengikuti format kontrak §1 melalui middleware `src/lib/envelope.js`: `{ "success": true, "data": { ... } }`.

## Konfigurasi (`backend-web/.env`)

```env
AI_ENABLED=true
AI_SERVICE_URL=http://localhost:8000
AI_TIMEOUT_MS=5000
```

- `AI_ENABLED=false` (default): `backend-ai` tidak dipanggil, fallback deterministik langsung jalan.
- `AI_SERVICE_URL`: lokal `http://localhost:8000`; di Docker Compose `http://backend-ai:8000`.
- `backend-ai` mati/timeout/error: otomatis fallback, endpoint tetap responsif.

## Uji

```bash
cd backend-web && npm test
```

Menguji klien AI (`src/lib/ai.js`) menggunakan mock fetch: mode nonaktif, unwrap `{ success, data }`, serta kondisi `backend-ai` mati/error.
