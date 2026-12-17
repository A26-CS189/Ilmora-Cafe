# -*- coding: utf-8 -*-
"""Pembangun riwayat pemakaian bahan F-09 dari data resmi tim DS.

Kontrak tim (docs/api-contract.md §4) membuat service stateless:
backend-web mengirim `usage_history` dan `current_stocks` di badan
request. Modul ini adalah acuan bagaimana kedua payload itu dibangun
dari data DS branch `data`, sekaligus dipakai skrip evaluasi/demo:

- `detail_order.csv`   : 3.930 baris order, 1 Agu 2026–31 Mei 2027
  (data sintetis DS diperpanjang atas permintaan tim DS, lihat data/README.md).
- `...-Resep_Per_Menu.csv` : BOM 21 menu x 22 bahan (qty per porsi).
- `...-Master_Bahan.csv`   : satuan standar per bahan.

Riwayat pemakaian bahan diturunkan persis: qty order x qty BOM,
dijumlahkan per tanggal per bahan. Join menu lewat nama (ID Kopi Susu
KSU001–006 vs COF007–012 tidak selaras antar-berkas, lihat catalog.py).

STOK AWAL DUMMY: data DS belum punya stok awal bahan. Untuk demo,
`build_dummy_stocks` membuat stok contoh yang DITURUNKAN dari laju
pemakaian rata-rata asli (setara sekian hari pemakaian), dengan
sebagian bahan sengaja kritis (<=2 hari), sebagian warning (<=7 hari),
sisanya aman, agar alert F-09 terpicu. Ini BUKAN stok asli kafe.
Begitu DS/kafe memberi stok sebenarnya, ganti payload `current_stocks`
di request — model dan endpoint tidak berubah.
"""

import csv
import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path

from app.schemas.forecast import StockItem, UsagePoint

DETAIL_ORDER = "detail_order.csv"
RESEP_PER_MENU = "Daftar Bahan dan Resep Ilmora-Resep_Per_Menu.csv"
MASTER_BAHAN = "Daftar Bahan dan Resep Ilmora-Master_Bahan.csv"

# Target stok dummy dalam hari pemakaian rata-rata, per bahan.
# DUMMY — dinyatakan terbuka, bukan stok asli Ilmora Cafe.
DUMMY_STOCK_DAYS = {
    "es-batu": 1.0,          # kritis
    "susu-segar": 1.5,       # kritis
    "biji-kopi": 2.0,        # kritis (batas <=2 hari)
    "sirup-gula-aren": 4.0,  # warning
    "teh-melati-kering": 5.0,  # warning
    "bubuk-matcha": 6.0,     # warning
    "puree-alpukat": 7.0,    # warning (batas <=7 hari)
}
DUMMY_STOCK_DAYS_DEFAULT = 14.0  # aman


def _read_csv(path: Path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def build_usage_history(data_dir: str | Path) -> tuple[list[UsagePoint], dict]:
    """Turunkan pemakaian bahan harian dari detail_order x BOM.

    Mengembalikan (usage_history, laporan). Laporan berisi menu yang
    tidak terpetakan ke BOM (harus kosong) dan total pemakaian per bahan.
    """
    data_dir = Path(data_dir)
    bom_rows = _read_csv(data_dir / RESEP_PER_MENU)
    master_rows = _read_csv(data_dir / MASTER_BAHAN)
    detail_rows = _read_csv(data_dir / DETAIL_ORDER)

    unit_by_ingredient = {
        slugify(r["Nama_Bahan"]): r["Satuan_Standar"] for r in master_rows
    }
    name_by_ingredient = {
        slugify(r["Nama_Bahan"]): r["Nama_Bahan"] for r in master_rows
    }
    bom_by_menu: dict[str, list[tuple[str, float]]] = defaultdict(list)
    for r in bom_rows:
        bom_by_menu[r["Nama_Menu"]].append(
            (slugify(r["Bahan_Master"]), float(r["Qty_per_Porsi"]))
        )

    daily: dict[tuple[str, str], float] = defaultdict(float)
    unmapped: set[str] = set()
    dates: list[str] = []
    for r in detail_rows:
        menu = r["Nama Menu Lengkap"]
        if menu not in bom_by_menu:
            unmapped.add(menu)
            continue
        # Format tanggal DS: m/d/Y H:M (mis. 8/1/2026 = 1 Agustus).
        day = datetime.strptime(r["Tgl Order"].strip(), "%m/%d/%Y %H:%M")
        iso = day.date().isoformat()
        dates.append(iso)
        qty = float(r["Qty"])
        for ingredient_id, per_porsi in bom_by_menu[menu]:
            daily[(iso, ingredient_id)] += qty * per_porsi

    usage = [
        UsagePoint(date=d, ingredient_id=i, qty=round(q, 3))
        for (d, i), q in sorted(daily.items())
    ]
    totals: dict[str, float] = defaultdict(float)
    for (_d, i), q in daily.items():
        totals[i] += q
    report = {
        "total_order_rows": len(detail_rows),
        "date_range": [min(dates), max(dates)] if dates else [],
        "unmapped_menus": sorted(unmapped),
        "ingredients": [
            {
                "ingredient_id": i,
                "name": name_by_ingredient.get(i, i),
                "unit": unit_by_ingredient.get(i, ""),
                "total_usage": round(totals[i], 2),
            }
            for i in sorted(totals)
        ],
    }
    return usage, report


def build_dummy_stocks(
    usage_history: list[UsagePoint], report: dict
) -> list[StockItem]:
    """Stok awal DUMMY dari laju pemakaian rata-rata asli.

    stock = rata-rata pemakaian harian x target hari (DUMMY_STOCK_DAYS).
    Label dummy ada di nama modul/konstanta ini dan README; payload
    `current_stocks` sendiri mengikuti kontrak apa adanya.
    """
    if not usage_history:
        return []
    days = (max(u.date for u in usage_history), min(u.date for u in usage_history))
    span = (
        datetime.fromisoformat(days[0]) - datetime.fromisoformat(days[1])
    ).days + 1
    stocks: list[StockItem] = []
    for ing in report["ingredients"]:
        daily_avg = ing["total_usage"] / span
        target_days = DUMMY_STOCK_DAYS.get(
            ing["ingredient_id"], DUMMY_STOCK_DAYS_DEFAULT
        )
        stocks.append(
            StockItem(
                ingredient_id=ing["ingredient_id"],
                name=ing["name"],
                stock=round(daily_avg * target_days, 2),
                unit=ing["unit"],
            )
        )
    return stocks
