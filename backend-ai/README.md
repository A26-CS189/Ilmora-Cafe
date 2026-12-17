# Ilmora Cafe — backend-ai (FastAPI)

Microservice AI untuk Ilmora Cafe (Capstone Asah 2026, Tim A26-CS189).
Mengikuti kontrak tim `docs/api-contract.md` §4 dan playbook
`docs/skills.md` §3. Dijalankan sebagai service `backend-ai` di
`docker-compose.yml` (profil `ai` / `full`).

## Masalah yang diselesaikan model

Ilmora Cafe belum punya sistem membership yang tahu kapan harus belanja
bahan dan berapa banyak yang harus dibeli. Layanan ini menjawab tiga
kebutuhan itu:

1. **Rekomendasi menu personal** — member yang sudah pernah beli
   mendapat saran menu lain yang mirip seleranya (content-based
   filtering); member baru mendapat menu populer.
2. **Forecasting bahan baku** — perkiraan kebutuhan bahan untuk
   `horizon_days` ke depan dan peringatan stok kritis (habis <= 2 hari).
3. **Chatbot** (opsional) — jawab pertanyaan seputar menu/promo dari
   data kafe, tolak sopan pertanyaan di luar konteks, teruskan keluhan
   ke pemilik kafe.

## Status

Versi `0.1.0` — setup Fase 4. Endpoint hidup dengan model baseline yang
diadaptasi dari prototipe lokal Minggu 1 (data dummy sintetis). Model
final diisi ulang dari data tim DS begitu diterima; skema request/response
tidak berubah. **Jangan dipakai untuk restock beneran sebelum data DS
masuk** — angka masih dari data sintetis + asumsi resep.

## Menjalankan

Lokal:

```bash
cp .env.example .env   # isi GEMINI_API_KEY bila mau narasi generatif
pip install -r requirements.txt
uvicorn app.main:app --port 8000
```

Docker (dari root repo):

```bash
docker compose --profile full up -d --build
```

`backend-web` memanggil service ini di `http://backend-ai:8000` saat
`AI_ENABLED=true`; bila service ini mati/timeout, `backend-web` memakai
fallback deterministik (kontrak §4).

## Endpoint

Semua respons memakai envelope tim: sukses
`{"success": true, "data": {...}, "meta": {...}}`, gagal
`{"success": false, "error": {"code", "message", "details"}}`.
Validasi payload otomatis (Pydantic v2, error 422).

### GET /health

```json
{"success": true, "data": {"status": "ok", "service": "backend-ai", "version": "0.1.0", "env": "development"}}
```

### POST /ai/recommendations

Request: `{"member_id": "ILM-001", "transaction_history": [{"menu_id": "M01", "qty": 2}], "menu_catalog": [{"menu_id": "M01", "name": "Es Kopi Ilmora", "tags": ["kopi", "dingin"]}], "top_n": 5}`

Respons (`data`): `{"strategy": "content_based" | "popular_fallback", "items": [{"menu_id", "name", "score", "reason"}]}`.
`score` = cosine similarity profil member vs menu (0–1); `null` pada
fallback populer.

### POST /ai/forecast/ingredients

Request: `{"usage_history": [{"date": "2026-11-01", "ingredient_id": "kopi", "qty": 0.5}], "current_stocks": [{"ingredient_id": "kopi", "name": "Biji Kopi", "stock": 20.5, "unit": "kg"}], "horizon_days": 7}`

Respons (`data`): `{"forecasts": [{"ingredient_id", "name", "predicted_need", "unit", "estimated_days_remaining"}], "critical_alerts": [{"ingredient_id", "name", "estimated_days_remaining", "severity"}], "manager_summary": "..."}`.
`severity`: `critical` (<= 2 hari) atau `warning` (<= 7 hari).
`manager_summary` deterministik bila `GEMINI_API_KEY` kosong; bila ada,
Gemini merangkai ulang dari angka yang sama (angka tidak pernah dihitung
LLM).

### POST /ai/chat

Request: `{"message": "Ada promo apa hari ini?", "context": {"menus": [...], "promos": [...], "cafe_info": {...}}}`

Respons (`data`): `{"reply": "...", "sources": [...]}`; `meta` berisi
`intent` dan `confidence`. Bila pesan di luar konteks kafe, dibalas
tolak sopan (guardrail) dengan `intent: "lainnya"`.

## Perbandingan model (metrik sama, data dummy sintetis)

Angka di bawah dari prototipe lokal Minggu 1 — arah, bukan putusan
final. Model final dibandingkan ulang pada data DS.

### Rekomendasi F-08 (data asli DS, branch `data`, 15 Des 2026)

Metode sesuai docs/task.md: hybrid lightweight scikit-learn Cosine
Similarity + popular cold-start fallback; kontrak docs/api-contract.md
§4 (`POST /ai/recommendations`, strategy `content_based` |
`popular_fallback`). Katalog dibangun `app/services/catalog.py` dari
data DS: tag = kategori (`coffee|non|pastry`) + Penyajian resmi
(Iced/Hot/Blended/Baked), `popularity` = total_qty best seller resmi.
ID 6 menu Kopi Susu tidak selaras antar-berkas (KSU001–006 vs
COF007–012) dipetakan via nama menu, 21/21 terpetakan.

Evaluasi leave-last-order-out, 500 order/69 pelanggan, n=42 pelanggan
yang order terakhirnya memuat menu baru
(`python scripts/evaluasi_f08.py <folder-data-ds>`):

| Konfigurasi | hit@5 | MRR |
| --- | --- | --- |
| Kategori saja | 42,9% | 0,186 |
| Kategori (bobot 2x) + Penyajian — dipakai | 40,5% | 0,177 |
| Kategori + Penyajian bobot sama | 35,7% | 0,167 |
| Populer saja (best seller) | 26,2% | 0,105 |

Bobot kategori 2x dipilih sebagai kompromi akurasi vs alasan
rekomendasi yang bisa dijelaskan (tag Penyajian resmi). Fallback member
baru = urutan best seller resmi (Americano, Kopi Susu Aren, Jasmine
Tea, Coffee Latte, Cappuccino). Catatan integrasi: data DS belum punya
member_id unik (pelanggan = nama depan); kontrak `member_id` tetap
string sehingga backend-web tinggal mengirim member_code aslinya.

### Forecasting F-09 (kandidat docs, backtest data sintetis gabungan)

Pemakaian bahan diturunkan dari `detail_order` x BOM resep DS
(`app/services/ingredients.py`), diagregasi mingguan. Atas permintaan
tim DS, riwayat order sintetis diperpanjang mengikuti pola data DS awal
(2.782 order, 1 Agu 2026–31 Mei 2027, asumsi volume tumbuh 1x→5x;
lihat `data/README.md`). Kandidat sesuai docs/task.md dibandingkan
dengan backtest walk-forward (`python scripts/evaluasi_f09.py <folder-data>`):

| Konfigurasi | WAPE data awal (500 order) | WAPE data gabungan (2.782 order) |
| --- | --- | --- |
| Rata-rata 4 minggu terakhir (baseline) — terpilih pada data gabungan | 0,413 | **0,187** (4 mgg) / **0,174** (8 mgg) |
| Ridge lag-features (scikit-learn) | 0,404 | 0,272 / 0,212 |
| Holt-Winters (statsmodels) | 0,418 | 0,248 / 0,186 |

Metode dipilih otomatis per request dari WAPE backtest terendah pada
riwayat yang masuk (`select_method`), jadi pada data gabungan baseline
yang terpilih tanpa mengubah endpoint. Seluruh data tetap sintetis:
angka error mengukur kesesuaian terhadap pola data sintetis, bukan
penjualan kafe sebenarnya.

**Stok awal DUMMY:** data DS belum punya stok awal bahan, jadi stok
contoh diturunkan dari laju pemakaian rata-rata asli (sebagian bahan
kritis <=2 hari, sebagian warning <=7 hari) agar alert terpicu untuk
demo — ini BUKAN stok asli kafe. Ganti payload `current_stocks`
dengan stok sebenarnya begitu tersedia; model tidak berubah.
Alert: `CRITICAL` <=2 hari, `WARNING` <=7 hari (kontrak §4).

### Chatbot intent (Naive Bayes vs TF-IDF centroid, 80 contoh, 16 uji)

| Konfigurasi | Akurasi uji | Macro F1 | Luar konteks ditolak |
| --- | --- | --- | --- |
| Naive Bayes (dipakai) | 0,688 | 0,654 | 9/10 |
| TF-IDF + centroid cosine | 0,625 | 0,533 | 7/10 |

Dipakai: **Naive Bayes** — macro F1 lebih tinggi dan guardrail menolak
9/10 pertanyaan luar konteks. Angka 10/10 pada draf awal hanya berlaku
untuk prototipe (64 contoh latih); pada kode yang dikirim (latih 80
contoh), soal "Bagaimana cara daftar CPNS tahun ini?" lolos sebagai
intent "promo" — kata "bagaimana cara" dan "tahun" tumpang tindih dengan
contoh promo — sehingga tidak ditolak. Catatan: ambang guardrail
(persentil-5 confidence latih, 0,9467) ketat — dengan ambang aktif,
akurasi uji turun ke 0,438 karena sebagian pertanyaan valid ikut ditolak.
Ambang akan dikalibrasi ulang pada data intent DS.

### Prompt terstruktur & uji guardrail (chatbot)

Prompt RAG yang dipakai chatbot (di `app/services/chatbot.py`):

> Kamu asisten Ilmora Cafe. Jawab pertanyaan pelanggan HANYA berdasarkan
> konteks berikut, dalam Bahasa Indonesia yang ramah. Jangan mengarang
> menu/promo di luar konteks.
>
> Pertanyaan: {message}
> Menu: {menus}
> Promo: {promos}
> Info kafe: {cafe_info}

Prompt ringkasan manajer untuk forecast (di `app/routers/forecast.py`):

> Kamu asisten pemilik Ilmora Cafe. Buat ringkasan manajer singkat
> (1-2 kalimat, Bahasa Indonesia) dari data berikut. Jangan ubah angka,
> jangan tambah angka baru.

Uji 10 pertanyaan luar konteks (guardrail, `OOS_QUESTIONS` di
`app/services/chatbot.py`) — kode yang dikirim menolak 9/10 (dijalankan
ulang 10 Des 2026, ambang 0,9467):

| # | Pertanyaan luar konteks | Hasil |
| --- | --- | --- |
| 1 | Bagaimana cuaca di Kediri besok? | Ditolak |
| 2 | Siapa presiden Indonesia saat ini? | Ditolak |
| 3 | Jadwal kereta ke Surabaya jam berapa? | Ditolak |
| 4 | Bagaimana cara membuat rendang yang enak? | Ditolak |
| 5 | Harga saham BBCA hari ini berapa? | Ditolak |
| 6 | Skor pertandingan bola semalam berapa? | Ditolak |
| 7 | Terjemahkan 'selamat pagi' ke bahasa Inggris | Ditolak |
| 8 | Jam buka bank BCA hari Sabtu? | Ditolak |
| 9 | Lirik lagu Indonesia Raya itu apa? | Ditolak |
| 10 | Bagaimana cara daftar CPNS tahun ini? | LOLOS sebagai "promo" |

Satu-satunya yang lolos (no. 10) karena kata "bagaimana cara" dan "tahun"
tumpang tindih dengan contoh latih intent promo.

### Sweep ambang guardrail (teknik peningkatan kinerja)

Ambang guardrail = persentil-5 confidence latih (0,9467). Cara sweep:
naikkan persentil ambang (mis. p5 → p10 → p25), lalu ukur dua sisi
tradeoff pada tiap titik: (a) berapa dari 10 soal luar konteks yang
ditolak, (b) berapa soal valid (uji intent) yang ikut ditolak (akurasi
uji). Pada p5, akurasi uji turun 0,688 → 0,438 karena sebagian soal
valid ikut ditolak. Kandidat titik operasi persentil-10 menolak 10/10
soal luar konteks pada prototipe (verifikasi sebelumnya), tapi menolak
lebih banyak soal valid — keputusan titik operasi adalah keputusan
produk, bukan perubahan otomatis; ambang di kode TIDAK diubah di sini
dan akan dikalibrasi ulang pada data intent DS.

## Struktur

```
app/
  main.py            # FastAPI(), CORS, /health, register routers
  core/
    config.py        # BaseSettings (APP_ENV, PORT, GEMINI_API_KEY)
    logging.py
    cache.py         # TTLCache (hasil Gemini)
  schemas/           # Pydantic v2 — request/response kontrak §4
  routers/           # Tipis: recommendations, forecast, chat
  services/
    recommender.py   # Content-based cosine (scikit-learn) + fallback
    forecaster.py    # MA7 + regresi linear, alert stok kritis
    gemini_client.py # google-genai, response_schema, retry, cache
    chatbot.py       # Naive Bayes 4 intent + guardrail + RAG
    intent_examples.py  # 80 contoh latih (20/intent, seimbang)
```

## Variabel environment

Lihat `.env.example`: `APP_ENV`, `PORT`, `GEMINI_API_KEY` (opsional —
tanpa key, narasi memakai template deterministik; angka tetap sama).
Jangan commit file `.env` (sudah di `.dockerignore` dan `.gitignore`).

## Sumber data & batasan

- Model dilatih/divalidasi pada **data dummy sintetis** (generator lokal
  Faker/Pandas, 90 hari). Bukan data asli Ilmora Cafe.
- Resep menu→bahan (mis. gram kopi/porsi) masih asumsi; ganti dengan
  resep asli begitu data DS diterima.
- Kontrak yang dipakai adalah kontrak final tim
  (`docs/api-contract.md` §4) — bentuk endpoint di sini berbeda dari
  draf kontrak awal (`GET /recommendations`, `POST /forecast`).
