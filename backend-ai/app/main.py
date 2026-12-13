"""Ilmora Cafe backend-ai — FastAPI microservice (Fase 4, A26-CS189).

Mengikuti kontrak tim docs/api-contract.md §4 dan playbook
docs/skills.md §3. Dijalankan via Dockerfile tim:
    uvicorn app.main:app --host 0.0.0.0 --port 8000

Endpoint:
    GET  /health
    POST /ai/recommendations
    POST /ai/forecast/ingredients
    POST /ai/chat
"""

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.core.config import settings
from app.core.logging import setup_logging
from app.routers import chat, forecast, recommendations
from app.schemas.common import fail

setup_logging()

app = FastAPI(
    title="Ilmora Cafe backend-ai",
    version=__version__,
    description=(
        "Microservice AI Ilmora Cafe: rekomendasi menu, forecasting "
        "bahan baku, dan chatbot (kontrak tim docs/api-contract.md §4)."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(recommendations.router, prefix="/ai", tags=["recommendations"])
app.include_router(forecast.router, prefix="/ai", tags=["forecast"])
app.include_router(chat.router, prefix="/ai", tags=["chat"])


@app.get("/health")
async def health() -> dict:
    return {
        "success": True,
        "data": {
            "status": "ok",
            "service": "backend-ai",
            "version": __version__,
            "env": settings.app_env,
        },
    }


@app.exception_handler(HTTPException)
async def http_exception_handler(
    request: Request, exc: HTTPException
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=fail("http_error", str(exc.detail)),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content=fail(
            "validation_error",
            "Payload tidak valid (Pydantic).",
            details=exc.errors(),
        ),
    )
