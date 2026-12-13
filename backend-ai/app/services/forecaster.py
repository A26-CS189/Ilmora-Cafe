# -*- coding: utf-8 -*-
"""Forecasting bahan baku — MA7 + regresi linear, alert stok kritis.

Diadaptasi dari prototipe lokal Minggu 1 (forecaster_prototype.py) ke
bentuk kontrak tim: data masuk lewat badan request (usage_history dan
current_stocks), bukan file CSV. Angka dihitung di sini (deterministik);
narasi manajer dibuat terpisah — template di sini, atau Gemini lewat
gemini_client bila API key tersedia (playbook: jangan minta LLM
menghitung angka).

Metode utama: rata-rata bergerak 7 hari (MA7). Pada data dummy prototipe,
MA7 dan regresi linear seri pada total porsi (MAE 3,41 keduanya); MA7
dipilih karena lebih stabil dan tidak mengekstrapolasi tren acak.
Perbandingan lengkap ada di README backend-ai.

Alert: estimated_days_remaining <= 2 hari -> "critical" (requirement
F-09); <= 7 hari -> "warning".
"""

from collections import defaultdict
from datetime import date, timedelta

from app.schemas.forecast import (
    CriticalAlert,
    ForecastData,
    ForecastItem,
    StockItem,
    UsagePoint,
)

CRITICAL_DAYS = 2
WARNING_DAYS = 7


def _daily_series(
    usage_history: list[UsagePoint], ingredient_id: str
) -> tuple[list[date], list[float]]:
    daily: dict[date, float] = defaultdict(float)
    for u in usage_history:
        if u.ingredient_id == ingredient_id:
            daily[date.fromisoformat(u.date)] += float(u.qty)
    if not daily:
        return [], []
    start, end = min(daily), max(daily)
    days, vals = [], []
    d = start
    while d <= end:
        days.append(d)
        vals.append(daily.get(d, 0.0))
        d += timedelta(days=1)
    return days, vals


def _ma7_daily(vals: list[float]) -> float:
    window = vals[-7:]
    return sum(window) / len(window) if window else 0.0


def _linreg_daily(vals: list[float]) -> float:
    """Regresi linear atas indeks hari — dipakai sebagai pembanding MA7."""
    n = len(vals)
    if n == 0:
        return 0.0
    if n < 2:
        return vals[-1]
    xs = list(range(n))
    mx = sum(xs) / n
    my = sum(vals) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, vals))
    sxx = sum((x - mx) ** 2 for x in xs)
    slope = sxy / sxx if sxx else 0.0
    intercept = my - slope * mx
    return intercept + slope * n


def forecast(
    usage_history: list[UsagePoint],
    current_stocks: list[StockItem],
    horizon_days: int = 7,
) -> ForecastData:
    forecasts: list[ForecastItem] = []
    alerts: list[CriticalAlert] = []

    for s in current_stocks:
        _days, vals = _daily_series(usage_history, s.ingredient_id)
        daily_use = _ma7_daily(vals)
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
        if days_left is not None:
            if days_left <= CRITICAL_DAYS:
                alerts.append(
                    CriticalAlert(
                        ingredient_id=s.ingredient_id,
                        name=s.name,
                        estimated_days_remaining=days_left,
                        severity="critical",
                    )
                )
            elif days_left <= WARNING_DAYS:
                alerts.append(
                    CriticalAlert(
                        ingredient_id=s.ingredient_id,
                        name=s.name,
                        estimated_days_remaining=days_left,
                        severity="warning",
                    )
                )

    summary = build_manager_summary(forecasts, alerts, horizon_days)
    return ForecastData(
        forecasts=forecasts, critical_alerts=alerts, manager_summary=summary
    )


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
        kritis = [a for a in alerts if a.severity == "critical"]
        if kritis:
            daftar = ", ".join(
                f"{a.name or a.ingredient_id} ({a.estimated_days_remaining} hari)"
                for a in kritis
            )
            parts.append(f"Segera restock: {daftar}.")
        warning = [a for a in alerts if a.severity == "warning"]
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
