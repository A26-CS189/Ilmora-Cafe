# -*- coding: utf-8 -*-
"""Evaluasi F-09 forecasting bahan baku pada data asli DS (branch `data`).

Pakai: python scripts/evaluasi_f09.py <folder-data-ds>

- Turunkan pemakaian bahan dari detail_order x BOM (ingredients.py).
- Backtest walk-forward 4 minggu terakhir (latih s.d. akhir Oktober,
  uji November) untuk kandidat docs: Holt-Winters, Ridge lag-features,
  baseline rata-rata 4 minggu.
- Stok awal DUMMY (dinyatakan terbuka) -> alert CRITICAL/WARNING.
- Uji endpoint POST /ai/forecast/ingredients via TestClient.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import forecaster, ingredients  # noqa: E402


def main() -> None:
    data_dir = sys.argv[1] if len(sys.argv) > 1 else "data"
    usage, report = ingredients.build_usage_history(data_dir)
    print(f"Baris order: {report['total_order_rows']}, "
          f"rentang {report['date_range']}, "
          f"menu tak terpetakan: {report['unmapped_menus']}")
    print(f"Titik pemakaian harian: {len(usage)}")
    for ing in report["ingredients"]:
        print(f"  {ing['name']}: total {ing['total_usage']} {ing['unit']}")

    stocks = ingredients.build_dummy_stocks(usage, report)
    series = {
        s.ingredient_id: forecaster._weekly_series(usage, s.ingredient_id)
        for s in stocks
    }
    print(f"\nMinggu per bahan: {len(next(iter(series.values())))}")

    scores = forecaster.backtest(series)
    print("\nBacktest walk-forward 4 minggu terakhir (uji November):")
    for name, s in scores.items():
        wape = f"{s['wape']:.3f}" if s["wape"] is not None else "-"
        mae = f"{s['mae']:.2f}" if s["mae"] is not None else "-"
        print(f"  {forecaster.METHOD_LABELS[name]}: WAPE {wape}, "
              f"MAE {mae}, n={s['n']}")
    method, _ = forecaster.select_method(series)
    print(f"Metode terpilih: {forecaster.METHOD_LABELS[method]}")

    print("\nStok awal DUMMY (bukan stok asli kafe):")
    for s in stocks:
        print(f"  {s.name}: {s.stock} {s.unit}")

    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    payload = {
        "usage_history": [u.model_dump() for u in usage],
        "current_stocks": [s.model_dump() for s in stocks],
        "horizon_days": 7,
    }
    resp = client.post("/ai/forecast/ingredients", json=payload)
    print(f"\nPOST /ai/forecast/ingredients -> {resp.status_code}")
    body = resp.json()
    data = body.get("data", body)
    print(f"Meta: {body.get('meta')}")
    for f in data["forecasts"]:
        print(f"  {f['name']}: butuh {f['predicted_need']} {f['unit']}/7 hari, "
              f"sisa {f['estimated_days_remaining']} hari")
    print("Alert:")
    for a in data["critical_alerts"]:
        print(f"  {a['severity']}: {a['name']} "
              f"({a['estimated_days_remaining']} hari)")
    print(f"Ringkasan: {data['manager_summary'][:300]}...")


if __name__ == "__main__":
    main()
