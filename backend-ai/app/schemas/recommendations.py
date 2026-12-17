"""Skema POST /ai/recommendations (kontrak tim §4).

Request membawa data yang dibutuhkan di badan permintaan (backend-web
yang mengambilnya dari PostgreSQL), jadi service ini stateless: tidak
membaca database langsung.
"""

from pydantic import BaseModel, ConfigDict, Field


class TransactionItem(BaseModel):
    model_config = ConfigDict(extra="allow")

    menu_id: str
    qty: int = 1


class MenuItem(BaseModel):
    model_config = ConfigDict(extra="allow")

    menu_id: str
    name: str = ""
    # Kategori menu (Coffee/Non-Coffee/Pastry) dan popularitas resmi
    # (total_qty best seller) dari data DS; opsional agar request lama
    # tanpa field ini tetap valid. Lihat app/services/catalog.py.
    category: str = ""
    tags: list[str] = []
    popularity: float = 0.0


class RecommendationsRequest(BaseModel):
    member_id: str
    transaction_history: list[TransactionItem] = []
    menu_catalog: list[MenuItem] = []
    top_n: int = Field(default=5, ge=1, le=20)


class RecommendedItem(BaseModel):
    menu_id: str
    name: str = ""
    score: float | None = None
    reason: str = ""


class RecommendationsData(BaseModel):
    strategy: str  # "content_based" | "popular_fallback"
    items: list[RecommendedItem]
