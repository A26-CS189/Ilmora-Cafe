# -*- coding: utf-8 -*-
"""Evaluasi F-08 dengan data asli DS (branch `data`) + uji endpoint.

Metode mengikuti docs/task.md: hybrid lightweight scikit-learn Cosine
Similarity + popular cold-start fallback. Evaluasi leave-last-order-out:
riwayat = semua order pelanggan kecuali order terakhir; relevan = menu
pada order terakhir yang belum pernah dibeli sebelumnya. Hanya
pelanggan yang order terakhirnya memuat menu baru yang dinilai.

Jalankan dari folder backend-ai:
    python scripts/evaluasi_f08.py <folder-data-ds>
"""

import csv
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.schemas.recommendations import MenuItem, TransactionItem  # noqa: E402
from app.services import recommender  # noqa: E402
from app.services.catalog import build_catalog  # noqa: E402

TOP_N = 5


def load_orders(data_dir: Path):
    """detail_order -> {pelanggan: [(tgl, order_id, [(menu_id, qty)])]}"""
    per_order = defaultdict(list)
    with open(data_dir / "detail_order.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            per_order[(r["Pesanan"], r["No. Order"], r["Tgl Order"])].append(
                (r["Product ID"], int(r["Qty"]))
            )
    customers = defaultdict(list)
    for (name, order_id, tgl), items in per_order.items():
        dt = datetime.strptime(tgl, "%m/%d/%Y %H:%M")
        customers[name].append((dt, order_id, items))
    for name in customers:
        customers[name].sort()
    return customers


def evaluate(catalog, customers, label):
    hits, rr_sum, n = 0, 0.0, 0
    for name, orders in customers.items():
        if len(orders) < 2:
            continue
        history_items = [it for _, _, items in orders[:-1] for it in items]
        bought = {mid for mid, _ in history_items}
        relevant = {mid for mid, _ in orders[-1][2]} - bought
        if not relevant:
            continue
        n += 1
        result = recommender.recommend(
            member_id=name,
            transaction_history=[
                TransactionItem(menu_id=mid, qty=qty) for mid, qty in history_items
            ],
            menu_catalog=catalog,
            top_n=TOP_N,
        )
        ranked = [i.menu_id for i in result.items]
        for rank, mid in enumerate(ranked, start=1):
            if mid in relevant:
                hits += 1
                rr_sum += 1 / rank
                break
    print(
        f"{label:34s} n={n}  hit@{TOP_N}={hits / n:.1%}  MRR={rr_sum / n:.3f}"
    )
    return hits / n, rr_sum / n


def main():
    data_dir = Path(sys.argv[1])
    catalog, report = build_catalog(data_dir)
    print("Katalog:", report["total_menu"], "menu | belum terpetakan:", report["unmapped"])
    print("ID tidak selaras (dipetakan via nama):", len(report["id_mismatch"]))
    for m in report["id_mismatch"]:
        print("  ", m)

    customers = load_orders(data_dir)
    print("Pelanggan:", len(customers))

    print("\n== Evaluasi leave-last-order-out ==")
    evaluate(catalog, customers, "kategori + penyajian (final)")
    cat_only = [
        MenuItem(menu_id=m.menu_id, name=m.name, category=m.category,
                 tags=[m.category], popularity=m.popularity)
        for m in catalog
    ]
    evaluate(cat_only, customers, "kategori saja")
    # Baseline populer: riwayat kosong -> popular_fallback untuk semua.
    hits, rr_sum, n = 0, 0.0, 0
    popular = recommender.recommend("baru", [], catalog, TOP_N)
    ranked_pop = [i.menu_id for i in popular.items]
    for name, orders in customers.items():
        if len(orders) < 2:
            continue
        bought = {mid for _, _, items in orders[:-1] for mid, _ in items}
        relevant = {mid for mid, _ in orders[-1][2]} - bought
        if not relevant:
            continue
        n += 1
        for rank, mid in enumerate(ranked_pop, start=1):
            if mid in relevant:
                hits += 1
                rr_sum += 1 / rank
                break
    print(f"{'populer saja (best seller)':34s} n={n}  hit@{TOP_N}={hits / n:.1%}  MRR={rr_sum / n:.3f}")

    print("\n== Contoh rekomendasi pelanggan nyata ==")
    names = {m.menu_id: m.name for m in catalog}
    for name in ["Dani", "Farhan", "Nisa"]:
        if name not in customers:
            continue
        items = [it for _, _, its in customers[name] for it in its]
        fav = max({mid: sum(q for m2, q in items if m2 == mid) for mid, _ in items},
                  key=lambda k: sum(q for m2, q in items if m2 == k))
        result = recommender.recommend(
            name,
            [TransactionItem(menu_id=mid, qty=qty) for mid, qty in items],
            catalog, TOP_N,
        )
        print(f"{name} (favorit: {names[fav]}) ->",
              [(i.name, i.score) for i in result.items])

    print("\n== Fallback member baru ==")
    print([(i.name, i.reason) for i in popular.items])

    print("\n== Uji endpoint POST /ai/recommendations (kontrak docs §4) ==")
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    dani_items = [it for _, _, its in customers.get("Dani", []) for it in its]
    payload = {
        "member_id": "ILM-001",
        "transaction_history": [
            {"menu_id": mid, "qty": qty} for mid, qty in dani_items
        ],
        "menu_catalog": [m.model_dump() for m in catalog],
        "top_n": 4,
    }
    resp = client.post("/ai/recommendations", json=payload)
    print("status:", resp.status_code)
    print(resp.json())
    resp2 = client.post(
        "/ai/recommendations",
        json={"member_id": "ILM-BARU", "transaction_history": [],
              "menu_catalog": payload["menu_catalog"], "top_n": 4},
    )
    print("member baru status:", resp2.status_code)
    print(resp2.json())


if __name__ == "__main__":
    main()
