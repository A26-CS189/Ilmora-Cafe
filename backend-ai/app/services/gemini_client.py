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

import asyncio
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
    stop=stop_after_attempt(1),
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


async def _call_gemini(
    namespace: str, prompt: str, schema: type[BaseModel]
) -> BaseModel | None:
    """Panggil Gemini dengan cache dan batas waktu agar tidak memicu timeout di backend-web."""
    key = _cache_key(namespace, prompt)
    if key in cache:
        return cache[key]
    if _get_client() is None:
        return None
    try:
        parsed = await asyncio.wait_for(
            _generate(settings.gemini_model, prompt, schema),
            timeout=settings.gemini_timeout_seconds,
        )
    except Exception as exc:  # noqa: BLE001 — fallback deterministik
        log.warning("Gemini gagal (%s): %s", namespace, exc)
        # Negative-cache: key tidak valid/kuota habis tidak dicoba ulang
        # pada setiap permintaan selama TTL cache (5 menit).
        cache[key] = None
        return None
    if parsed:
        cache[key] = parsed
    return parsed


async def generate_summary(prompt: str) -> str | None:
    """Ringkasan manajer dari angka forecast (sudah dihitung service)."""
    parsed = await _call_gemini("summary", prompt, SummaryOutput)
    return parsed.summary if parsed else None


async def generate_chat_reply(prompt: str) -> str | None:
    """Balasan RAG chatbot dari konteks kafe yang dikirim backend-web."""
    parsed = await _call_gemini("chat", prompt, ChatOutput)
    return parsed.reply if parsed else None
