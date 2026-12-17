# Panduan Penggunaan Aplikasi Ilmora Cafe

Tim Capstone Asah A26-CS189. Aplikasi dibuka lewat browser (termasuk
browser ponsel) tanpa instalasi, setelah stack dijalankan
(`docker compose up --build`, lihat README root): frontend di
`http://localhost:5173`, backend-web di `http://localhost:3000`,
backend-ai di `http://localhost:8000`.

Catatan data: riwayat order yang dipakai model adalah data sintetis
tim DS yang diperpanjang atas permintaan DS (lihat `data/README.md`);
stok awal bahan untuk demo adalah stok dummy berlabel terbuka, bukan
stok asli kafe.

## Pelanggan / member

1. Buka aplikasi, masuk lewat halaman login member.
2. **Rekomendasi menu** (`/app/rekomendasi`): halaman ini menampilkan
   rekomendasi dari API backend (F-08, content-based kategori +
   penyajian; member baru mendapat menu terlaris). Bila token backend
   belum ada, isi form "Login backend" di halaman tersebut dengan akun
   member yang terdaftar di backend. Bila API tidak terjangkau,
   halaman menampilkan menu populer lokal dan menyatakan sumbernya.
3. **Chat asisten AI** (`/app/chat`): tanyakan seputar menu Ilmora
   Cafe. Chatbot menjawab dari katalog menu; pertanyaan di luar
   konteks kafe ditolak guardrail. Membutuhkan login backend member.

## Staff / admin

1. Masuk lewat `/staff/login`.
2. **Forecasting bahan** (`/staff/admin/forecasting`): isi form login
   backend dengan akun admin, lalu halaman menampilkan perkiraan
   kebutuhan bahan 7 hari dari API (F-09; metode dipilih otomatis
   lewat backtest — pada data sintetis gabungan terpilih baseline
   rata-rata 4 minggu, WAPE 0,187), ringkasan manajer, dan peringatan
   bahan kritis (stok <= 2 hari) / waspada (<= 7 hari). Bila API
   tidak terjangkau, halaman menampilkan simulasi lokal berlabel
   sumber simulasi.

## Bila AI mati

Backend mempunyai fallback deterministik: rekomendasi menu populer,
alert stok dari database, dan balasan chat baku. Aplikasi tetap bisa
didemokan; halaman menyatakan sumber data yang sedang tampil.
