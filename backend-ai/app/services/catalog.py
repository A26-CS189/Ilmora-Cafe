# -*- coding: utf-8 -*-
"""Pembangun katalog menu F-08 dari berkas data resmi tim DS (branch `data`).

Kontrak tim (docs/api-contract.md §4) membuat service ini stateless:
backend-web mengirim `menu_catalog` di badan request. Modul ini adalah
acuan bagaimana katalog itu dibangun dari data DS yang ada, sekaligus
dipakai skrip evaluasi dan demo lokal:

- `menu_master_ilmora.csv`     : 21 menu (ID kanonis, kategori, nama).
- `...-Menu_Dan_Resep.csv`     : kolom Penyajian resmi (Iced/Hot/Blended/
                                 Baked) — dipakai sebagai tag.
- `best_seller_menu.csv`       : total_qty resmi — dipakai sebagai
                                 `popularity` untuk fallback member baru.

ID menu tidak selaras antar-berkas: 6 menu Kopi Susu memakai KSU001–
KSU006 di menu_master/best_seller tetapi COF007–COF012 di berkas resep.
Join dilakukan lewat nama menu (cocok 21/21) dan ID menu_master yang
dipakai sebagai ID kanonis, sesuai detail_order. Pemetaan yang tidak
cocok dilaporkan lewat `id_mapping_report`, bukan hilang diam-diam.

Tag menu = kategori + penyajian (keduanya resmi dari DS). Tag rasa
belum tersedia di data; bila DS menambahkannya, cukup tambahkan ke
`tags` tanpa mengubah kontrak.
"""

import csv
from pathlib import Path

from app.schemas.recommendations import MenuItem

MENU_MASTER = "menu_master_ilmora.csv"
MENU_DAN_RESEP = "Daftar Bahan dan Resep Ilmora-Menu_Dan_Resep.csv"
BEST_SELLER = "best_seller_menu.csv"


def _read_csv(path: Path) -> list[dict]:
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


# Enum kategori persis docs/api-contract.md: coffee|non|pastry.
CATEGORY_ENUM = {"Coffee": "coffee", "Non-Coffee": "non", "Pastry": "pastry"}


def _penyajian_tag(raw: str) -> str:
    """'Baked/ready-to-serve' -> 'baked'; 'Iced' -> 'iced'."""
    return raw.split("/")[0].strip().lower()


def build_catalog(data_dir: str | Path) -> tuple[list[MenuItem], dict]:
    """Bangun katalog MenuItem dari folder data DS.

    Mengembalikan (katalog, laporan) — laporan berisi pemetaan ID yang
    tidak selaras dan menu yang gagal terpetakan (harus kosong).
    """
    data_dir = Path(data_dir)
    master = _read_csv(data_dir / MENU_MASTER)
    resep = _read_csv(data_dir / MENU_DAN_RESEP)
    best_seller = _read_csv(data_dir / BEST_SELLER)

    penyajian_by_name = {r["Nama_Menu"]: r["Penyajian"] for r in resep}
    resep_id_by_name = {r["Nama_Menu"]: r["Menu_ID"] for r in resep}
    popularity_by_id = {
        r["Product ID"]: float(r["total_qty"]) for r in best_seller
    }

    catalog: list[MenuItem] = []
    id_mismatch: list[dict] = []
    unmapped: list[str] = []
    for row in master:
        menu_id = row["Product ID"]
        name = row["Nama Menu Lengkap"]
        category = CATEGORY_ENUM.get(row["Kategori"], row["Kategori"].lower())
        penyajian = penyajian_by_name.get(name)
        if penyajian is None:
            unmapped.append(name)
            tags = [category]
        else:
            tags = [category, _penyajian_tag(penyajian)]
            resep_id = resep_id_by_name[name]
            if resep_id != menu_id:
                id_mismatch.append(
                    {"name": name, "menu_master_id": menu_id, "resep_id": resep_id}
                )
        catalog.append(
            MenuItem(
                menu_id=menu_id,
                name=name,
                category=category,
                tags=tags,
                popularity=popularity_by_id.get(menu_id, 0.0),
            )
        )

    report = {
        "total_menu": len(catalog),
        "id_mismatch": id_mismatch,
        "unmapped": unmapped,
    }
    return catalog, report
