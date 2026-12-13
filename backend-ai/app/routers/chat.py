"""Router POST /ai/chat (kontrak tim §4, opsional).

Klasifikasi intent + guardrail dikerjakan chatbot.py; balasan RAG
disusun dari context yang dikirim backend-web (menus/promos/cafe_info).
"""

from fastapi import APIRouter

from app.schemas.chat import ChatData, ChatRequest
from app.schemas.common import ok
from app.services import chatbot

router = APIRouter()


@router.post("/chat")
async def post_chat(body: ChatRequest) -> dict:
    result = await chatbot.reply(body.message, body.context)
    data = ChatData(reply=result["reply"], sources=result["sources"])
    return ok(
        data.model_dump(),
        meta={
            "intent": result["intent"],
            "confidence": result["confidence"],
            "model": "naive-bayes intent (4 intent) + RAG",
        },
    )
