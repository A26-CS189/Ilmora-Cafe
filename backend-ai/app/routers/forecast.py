"""Router POST /ai/forecast/ingredients (kontrak tim §4).

Angka dihitung service forecaster (deterministik). Narasi manajer:
bila GEMINI_API_KEY tersedia, Gemini merangkai ringkasan dari angka
yang sudah dihitung; bila tidak, dipakai ringkasan deterministik.
"""

import asyncio
import hashlib
import json

from cachetools import TTLCache
from fastapi import APIRouter

from app.schemas.common import ok
from app.schemas.forecast import ForecastData, ForecastRequest
from app.services import forecaster, gemini_client

router = APIRouter()

# Hasil forecast di-cache 30 menit per isi permintaan: hitungan backtest
# di STB belasan detik, sedangkan stok/riwayat demo berubah perlahan.
_forecast_cache: TTLCache = TTLCache(maxsize=32, ttl=1800)
# Single-flight: satu hitungan backtest pada satu waktu; permintaan
# bersamaan menerima baseline cepat, bukan menumpuk thread hitungan.
_inflight: dict[str, asyncio.Task] = {}


@router.post("/forecast/ingredients")
async def post_forecast_ingredients(body: ForecastRequest) -> dict:
    cache_key = hashlib.sha256(
        json.dumps(body.model_dump(), sort_keys=True).encode()
    ).hexdigest()
    cached = _forecast_cache.get(cache_key)
    if cached is not None:
        return ok(
            cached.model_dump(),
            meta={"model": forecaster.METHOD_LABELS.get(cached.method, cached.method), "cache": True},
        )
    if cache_key in _inflight:
        data = await asyncio.to_thread(
            forecaster.forecast,
            usage_history=body.usage_history,
            current_stocks=body.current_stocks,
            horizon_days=body.horizon_days,
            method_override="mean4",
        )
        return ok(
            data.model_dump(),
            meta={"model": forecaster.METHOD_LABELS["mean4"], "cache": False},
        )
    task = asyncio.create_task(_compute(body, cache_key))
    _inflight[cache_key] = task
    try:
        return await task
    finally:
        _inflight.pop(cache_key, None)


async def _compute(body: ForecastRequest, cache_key: str) -> dict:
    # Hitungan sinkron berat: jalankan di thread agar event loop
    # backend-ai (chat/rekomendasi) tidak ikut terblokir.
    data: ForecastData = await asyncio.to_thread(
        forecaster.forecast,
        usage_history=body.usage_history,
        current_stocks=body.current_stocks,
        horizon_days=body.horizon_days,
    )

    # Narasi generatif (opsional) — hanya merangkai angka yang ada.
    angka = (
        f"Perkiraan kebutuhan {body.horizon_days} hari ke depan: "
        + "; ".join(
            f"{f.name or f.ingredient_id}: butuh {f.predicted_need} "
            f"{f.unit}, stok {next((s.stock for s in body.current_stocks if s.ingredient_id == f.ingredient_id), '?')} "
            f"{f.unit}, sisa {f.estimated_days_remaining} hari"
            for f in data.forecasts
        )
        + ". Alert kritis: "
        + (
            ", ".join(
                f"{a.name or a.ingredient_id} ({a.estimated_days_remaining} hari, {a.severity})"
                for a in data.critical_alerts
            )
            or "tidak ada"
        )
        + "."
    )
    prompt = (
        "Kamu asisten pemilik Ilmora Cafe. Buat ringkasan manajer singkat "
        "(1-2 kalimat, Bahasa Indonesia) dari data berikut. Jangan ubah "
        "angka, jangan tambah angka baru.\n\n" + angka
    )
    generated = await gemini_client.generate_summary(prompt)
    if generated:
        data.manager_summary = generated
    _forecast_cache[cache_key] = data

    return ok(
        data.model_dump(),
        meta={"model": forecaster.METHOD_LABELS.get(data.method, data.method)},
    )
