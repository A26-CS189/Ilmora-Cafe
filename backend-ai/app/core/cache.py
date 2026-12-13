"""Cache backend-ai (TTLCache, cachetools).

Dipakai untuk hasil pemanggilan Gemini supaya permintaan yang sama dalam
waktu singkat tidak memanggil LLM berulang kali (playbook §3).
"""

from cachetools import TTLCache

from app.core.config import settings

cache: TTLCache = TTLCache(maxsize=256, ttl=settings.cache_ttl_seconds)
