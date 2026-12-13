# Data Science Workspace (`data/`)

Folder ini dikelola oleh tim Data Science untuk membangkitkan dataset sintetis 90 hari menggunakan **Synthetic Data Vault (SDV)** dan `Faker('id_ID')`.

## Struktur
- `generators/` — Skrip generator data transaksi, member, dan pemakaian bahan baku
- `notebooks/` — Eksplorasi data (EDA) dan evaluasi kualitas data sintetis
- `seeds/` — Output dataset final (CSV/JSON) untuk dikonsumsi seeder `backend-web/` dan training `backend-ai/`
- `schemas/` — Definisi skema kolom agar sinkron dengan database PostgreSQL di `backend-web/`
