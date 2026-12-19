# -*- coding: utf-8 -*-
"""Forecasting bahan baku F-09 — kandidat docs, dipilih lewat backtest.

Docs tim (docs/task.md Fase 4): kandidat model forecasting adalah
`statsmodels` Holt-Winters / `scikit-learn` lag-features, dengan alert
stok kritis <= 2 hari. Kontrak endpoint: docs/api-contract.md §4
(`POST /ai/forecast/ingredients`, severity "CRITICAL").

Implementasi ini mengikuti docs persis:
- Pemakaian harian dari `usage_history` diagregasi MINGGUAN (seri
  harian bahan sparse: ±6,2 unit menu/hari pada data DS).
- Tiga kandidat dibandingkan dengan backtest pada riwayat yang masuk:
  Holt-Winters (statsmodels ExponentialSmoothing), regresi Ridge
  lag-features (scikit-learn), dan baseline rata-rata 4 minggu
  terakhir (pengganti MA7 lama pada agregasi mingguan).
- Metode dengan WAPE agregat terendah pada backtest dipakai untuk
  forecast; bila riwayat terlalu pendek untuk backtest, dipakai
  baseline rata-rata. Pilihan metode dilaporkan di meta router.
- Alert: estimated_days_remaining <= 2 -> "CRITICAL" (requirement
  F-09), <= 7 -> "WARNING".

Angka dihitung deterministik di sini; narasi manajer dirangkai
terpisah (template, atau Gemini bila API key tersedia) — LLM tidak
pernah menghitung angka.
"""

import hashlib
import warnings
from collections import defaultdict
from datetime import date

import numpy as np

from app.schemas.forecast import (
    CriticalAlert,
    ForecastData,
    ForecastItem,
    StockItem,
    UsagePoint,
)

CRITICAL_DAYS = 2
WARNING_DAYS = 7
MIN_WEEKS_BACKTEST = 12
BACKTEST_WEEKS = 4


def _weekly_series(
    usage_history: list[UsagePoint], ingredient_id: str
) -> list[float]:
    """Agregasi pemakaian harian menjadi total per minggu (7 hari).

    Minggu dihitung dari tanggal pertama riwayat bahan tersebut agar
    tidak ada minggu parsial di awal; minggu tanpa pemakaian = 0.
    """
    daily: dict[date, float] = defaultdict(float)
    for u in usage_history:
        if u.ingredient_id == ingredient_id:
            daily[date.fromisoformat(u.date)] += float(u.qty)
    if not daily:
        return []
    start, end = min(daily), max(daily)
    n_weeks = (end - start).days // 7 + 1
    weekly = [0.0] * n_weeks
    for d, q in daily.items():
        weekly[(d - start).days // 7] += q
    return weekly


def _forecast_mean4(weekly: list[float]) -> float:
    window = weekly[-4:]
    return float(np.mean(window)) if window else 0.0


def _forecast_holt_winters(weekly: list[float]) -> float:
    from statsmodels.tsa.holtwinters import ExponentialSmoothing

    if len(weekly) < 4 or float(np.sum(weekly)) == 0.0:
        return _forecast_mean4(weekly)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model = ExponentialSmoothing(
            np.asarray(weekly, dtype=float),
            trend="add",
            damped_trend=True,
            seasonal=None,
            initialization_method="estimated",
        ).fit(optimized=True)
        pred = float(model.forecast(1)[0])
    return max(pred, 0.0)


def _lag_features(weekly: list[float], idx: int) -> list[float]:
    lags = [weekly[idx - k] if idx - k >= 0 else 0.0 for k in (1, 2, 3, 4)]
    rolling4 = float(np.mean(weekly[max(0, idx - 4):idx])) if idx > 0 else 0.0
    return lags + [rolling4]


def _forecast_lag_ridge(weekly: list[float]) -> float:
    from sklearn.linear_model import Ridge

    if len(weekly) < 8 or float(np.sum(weekly)) == 0.0:
        return _forecast_mean4(weekly)
    x = [_lag_features(weekly, i) for i in range(4, len(weekly))]
    y = weekly[4:]
    model = Ridge(alpha=1.0).fit(np.asarray(x), np.asarray(y))
    pred = float(model.predict([_lag_features(weekly, len(weekly))])[0])
    return max(pred, 0.0)


METHODS = {
    "holt_winters": _forecast_holt_winters,
    "lag_ridge": _forecast_lag_ridge,
    "mean4": _forecast_mean4,
}
METHOD_LABELS = {
    "holt_winters": "Holt-Winters (statsmodels)",
    "lag_ridge": "Ridge lag-features (scikit-learn)",
    "mean4": "Rata-rata 4 minggu terakhir (baseline)",
}


def backtest(
    series_by_ingredient: dict[str, list[float]],
    test_weeks: int = BACKTEST_WEEKS,
) -> dict[str, dict]:
    """Backtest walk-forward: latih s.d. minggu t-1, ramal minggu t.

    Mengembalikan per metode: WAPE agregat (total |error| / total
    aktual, semua bahan) dan MAE rata-rata per bahan-minggu.
    """
    totals = {m: [0.0, 0.0, 0] for m in METHODS}  # abs_err, aktual, n
    for weekly in series_by_ingredient.values():
        if len(weekly) < MIN_WEEKS_BACKTEST:
            continue
        for t in range(len(weekly) - test_weeks, len(weekly)):
            train, actual = weekly[:t], weekly[t]
            for name, fn in METHODS.items():
                pred = fn(train)
                totals[name][0] += abs(pred - actual)
                totals[name][1] += actual
                totals[name][2] += 1
    result = {}
    for name, (abs_err, actual_sum, n) in totals.items():
        result[name] = {
            "wape": (abs_err / actual_sum) if actual_sum > 0 else None,
            "mae": (abs_err / n) if n else None,
            "n": n,
        }
    return result


_select_cache: dict[str, tuple[str, dict]] = {}


def select_method(series_by_ingredient: dict[str, list[float]]) -> tuple[str, dict]:
    # Backtest Holt-Winters (100 fit untuk 25 bahan) mahal di STB dan
    # hasilnya hanya berubah bila riwayat berubah: cache per isi seri.
    key = hashlib.sha256(
        repr(sorted((k, tuple(v)) for k, v in series_by_ingredient.items())).encode()
    ).hexdigest()
    if key in _select_cache:
        return _select_cache[key]
    scores = backtest(series_by_ingredient)
    candidates = {m: s for m, s in scores.items() if s["wape"] is not None}
    if not candidates:
        result = ("mean4", scores)
    else:
        best = min(candidates, key=lambda m: candidates[m]["wape"])
        result = (best, scores)
    if len(_select_cache) >= 8:
        _select_cache.clear()
    _select_cache[key] = result
    return result


def forecast(
    usage_history: list[UsagePoint],
    current_stocks: list[StockItem],
    horizon_days: int = 7,
    method_override: str | None = None,
) -> ForecastData:
    grouped: dict[str, list[UsagePoint]] = defaultdict(list)
    for u in usage_history:
        grouped[u.ingredient_id].append(u)
    series = {
        s.ingredient_id: _weekly_series(grouped.get(s.ingredient_id, []), s.ingredient_id)
        for s in current_stocks
    }
    method = method_override or select_method(series)[0]
    predict_week = METHODS[method]

    forecasts: list[ForecastItem] = []
    alerts: list[CriticalAlert] = []
    for s in current_stocks:
        weekly_need = predict_week(series[s.ingredient_id])
        daily_use = weekly_need / 7.0
        need = round(daily_use * horizon_days, 2)
        stock = float(s.stock)
        days_left = round(stock / daily_use, 1) if daily_use > 0 else None
        forecasts.append(
            ForecastItem(
                ingredient_id=s.ingredient_id,
                name=s.name,
                predicted_need=need,
                unit=s.unit,
                estimated_days_remaining=days_left,
            )
        )
        if days_left is not None and days_left <= WARNING_DAYS:
            alerts.append(
                CriticalAlert(
                    ingredient_id=s.ingredient_id,
                    name=s.name,
                    estimated_days_remaining=days_left,
                    severity=(
                        "CRITICAL" if days_left <= CRITICAL_DAYS else "WARNING"
                    ),
                )
            )

    alerts.sort(key=lambda a: a.estimated_days_remaining)
    summary = build_manager_summary(forecasts, alerts, horizon_days)
    data = ForecastData(
        forecasts=forecasts, critical_alerts=alerts, manager_summary=summary
    )
    data.method = method  # dilaporkan router di meta
    return data


def build_manager_summary(
    forecasts: list[ForecastItem],
    alerts: list[CriticalAlert],
    horizon_days: int,
) -> str:
    """Ringkasan manajer deterministik dari angka yang sudah dihitung."""
    if not forecasts:
        return "Belum ada data stok untuk diramal."
    parts = []
    if alerts:
        kritis = [a for a in alerts if a.severity == "CRITICAL"]
        if kritis:
            daftar = ", ".join(
                f"{a.name or a.ingredient_id} ({a.estimated_days_remaining} hari)"
                for a in kritis
            )
            parts.append(f"Segera restock: {daftar}.")
        warning = [a for a in alerts if a.severity == "WARNING"]
        if warning:
            daftar = ", ".join(
                f"{a.name or a.ingredient_id} ({a.estimated_days_remaining} hari)"
                for a in warning
            )
            parts.append(f"Perhatikan stok: {daftar}.")
    butuh = ", ".join(
        f"{f.name or f.ingredient_id} {f.predicted_need} {f.unit}".strip()
        for f in forecasts
    )
    parts.append(
        f"Perkiraan kebutuhan {horizon_days} hari ke depan: {butuh}."
    )
    return " ".join(parts)
