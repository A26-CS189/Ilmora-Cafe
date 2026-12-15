"""Skema POST /ai/forecast/ingredients (kontrak tim §4).

Perkiraan kebutuhan bahan memakai pemakaian harian (usage_history) dan
stok saat ini (current_stocks). Alert kritis: stok diprediksi habis
dalam <= 2 hari (sesuai requirement F-09); <= 7 hari jadi "WARNING".
"""

from pydantic import BaseModel, ConfigDict, Field


class UsagePoint(BaseModel):
    model_config = ConfigDict(extra="allow")

    date: str  # YYYY-MM-DD
    ingredient_id: str
    qty: float


class StockItem(BaseModel):
    model_config = ConfigDict(extra="allow")

    ingredient_id: str
    name: str = ""
    stock: float
    unit: str = ""


class ForecastRequest(BaseModel):
    usage_history: list[UsagePoint] = []
    current_stocks: list[StockItem] = []
    horizon_days: int = Field(default=7, ge=1, le=30)


class ForecastItem(BaseModel):
    ingredient_id: str
    name: str = ""
    predicted_need: float
    unit: str = ""
    estimated_days_remaining: float | None = None


class CriticalAlert(BaseModel):
    ingredient_id: str
    name: str = ""
    estimated_days_remaining: float
    severity: str  # "CRITICAL" (<=2 hari) | "WARNING" (<=7 hari), kontrak §4


class ForecastData(BaseModel):
    forecasts: list[ForecastItem]
    critical_alerts: list[CriticalAlert]
    manager_summary: str
    method: str = ""  # metode terpilih hasil backtest, dilaporkan di meta
