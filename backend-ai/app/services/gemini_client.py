# -*- coding: utf-8 -*-
"""Klien Gemini (google-genai) — HANYA untuk narasi teks.

Aturan playbook §3: angka TIDAK PERNAH diminta ke LLM; semua angka
dihitung dulu oleh service (forecaster/recommender), Gemini hanya
merangkai kalimat dari angka tersebut. Endpoint pemanggil wajib async,
pakai response_schema Pydantic, @retry tenacity, TTLCache, dan fallback
deterministik bila LLM gagal / API key tidak diisi.

Bila GEMINI_API_KEY kosong atau SDK tidak tersedia, fungsi mengembalikan
None dan pemanggil memakai ringkasan/template deterministik.
"""

import hashlib
import logging

from pydantic import BaseModel
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.cache import cache
from app.core.config import settings

log = logging.getLogger(__name__)


class SummaryOutput(BaseModel):
    summary: str


class ChatOutput(BaseModel):
    reply: str


def _cache_key(model: str, prompt: str) -> str:
    return hashlib.sha256(f"{model}|{prompt}".encode("utf-8")).hexdigest()


def _get_client():
    try:
        from google import genai
    except ImportError:
        return None
    if not settings.gemini_api_key:
        return None
    return genai.Client(api_key=settings.gemini_api_key)


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=8),
    reraise=True,
)
async def _generate(model: str, prompt: str, schema: type[BaseModel]):
    from google.genai import types

    client = _get_client()
    response = await client.aio.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
        ),
    )
    return response.parsed


async def generate_summary(prompt: str) -> str | None:
    """Ringkasan manajer dari angka forecast (sudah dihitung service)."""
    key = _cache_key("summary", prompt)
    if key in cache:
        return cache[key]
    if _get_client() is None:
        return None
    try:
        parsed = await _generate(settings.gemini_model, prompt, SummaryOutput)
        text = parsed.summary if parsed else None
    except Exception as exc:  # noqa: BLE001 — fallback deterministik
        log.warning("Gemini gagal (summary): %s", exc)
        return None
    if text:
        cache[key] = text
    return text


async def generate_chat_reply(prompt: str) -> str | None:
    """Balasan RAG chatbot dari konteks kafe yang dikirim backend-web."""
    key = _cache_key("chat", prompt)
    if key in cache:
        return cache[key]
    if _get_client() is None:
        return None
    try:
        parsed = await _generate(settings.gemini_model, prompt, ChatOutput)
        text = parsed.reply if parsed else None
    except Exception as exc:  # noqa: BLE001 — fallback deterministik
        log.warning("Gemini gagal (chat): %s", exc)
        return None
    if text:
        cache[key] = text
    return text
