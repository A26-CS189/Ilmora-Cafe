"""Router POST /ai/recommendations (kontrak tim §4)."""

from fastapi import APIRouter

from app.schemas.common import ok
from app.schemas.recommendations import (
    RecommendationsData,
    RecommendationsRequest,
)
from app.services import recommender

router = APIRouter()


@router.post("/recommendations")
async def post_recommendations(
    body: RecommendationsRequest,
) -> dict:
    data: RecommendationsData = recommender.recommend(
        member_id=body.member_id,
        transaction_history=body.transaction_history,
        menu_catalog=body.menu_catalog,
        top_n=body.top_n,
    )
    return ok(
        data.model_dump(),
        meta={"model": "content-based cosine similarity (scikit-learn)"},
    )
