"""Konfigurasi backend-ai (Pydantic v2 BaseSettings).

Dibaca dari environment / file .env (lihat backend-ai/.env.example).
Nama variabel mengikuti .env.example tim: APP_ENV, PORT, GEMINI_API_KEY.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_env: str = "development"
    port: int = 8000
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    gemini_timeout_seconds: float = 3.5
    # Asal yang boleh memanggil langsung (backend-web memanggil dari dalam
    # jaringan Docker; CORS hanya relevan untuk akses browser langsung).
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
    ]
    cache_ttl_seconds: int = 300


settings = Settings()
