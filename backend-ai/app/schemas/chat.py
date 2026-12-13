"""Skema POST /ai/chat (kontrak tim §4, opsional).

Context (menus, promos, cafe_info) diisi backend-web dari database, jadi
jawaban RAG selalu berdasar data kafe yang dikirim — bukan hafalan model.
"""

from pydantic import BaseModel, ConfigDict, Field


class ChatContext(BaseModel):
    model_config = ConfigDict(extra="allow")

    menus: list[dict] = []
    promos: list[dict] = []
    cafe_info: dict = {}


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    context: ChatContext = ChatContext()


class ChatData(BaseModel):
    reply: str
    sources: list[str] = []
