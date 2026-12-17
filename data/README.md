# Data Science Workspace (`data/`)

Folder ini dikelola oleh tim Data Science untuk membangkitkan dataset sintetis 90 hari menggunakan **Synthetic Data Vault (SDV)** dan `Faker('id_ID')`.

## Struktur
- `generators/` — Skrip generator data transaksi, member, dan pemakaian bahan baku
- `notebooks/` — Eksplorasi data (EDA) dan evaluasi kualitas data sintetis
- `seeds/` — Output dataset final (CSV/JSON) untuk dikonsumsi seeder `backend-web/` dan training `backend-ai/`
- `schemas/` — Definisi skema kolom agar sinkron dengan database PostgreSQL di `backend-web/`

## Riwayat order (diperpanjang 17 Des 2026)

Seluruh data di folder ini **sintetis**. Atas permintaan tim DS, riwayat
order diperpanjang oleh Permadi mengikuti pola data sintetis DS awal
(pangsa menu/best seller, faktor hari, jam order, pelanggan, item per
order, harga menu master), dengan asumsi volume tumbuh linear 1x→5x
laju data awal selama 1 Des 2026–31 Mei 2027:

- `daftar_order.csv`: 2.782 order (500 awal + 2.282 perpanjangan),
  1 Agu 2026–31 Mei 2027
- `detail_order.csv`: 3.930 baris, 4.066 unit, 69 pelanggan, 21 menu
- `best_seller_menu.csv`: dihitung ulang dari detail gabungan
- `menu_master_ilmora.csv` dan berkas resep/BOM: tidak berubah
- Berkas `Forecast_Bahan_Baku_Ilmora-*`: rencana pembelian berbasis
  asumsi tim DS, bukan data latih

Error forecasting F-09 pada data gabungan ini (WAPE mingguan per bahan,
backtest walk-forward): baseline rata-rata 4 minggu 0,187 (4 minggu) /
0,174 (8 minggu). Angka ini mengukur kesesuaian terhadap pola data
sintetis, bukan penjualan kafe sebenarnya.
