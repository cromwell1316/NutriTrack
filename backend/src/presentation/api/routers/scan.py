from uuid import UUID

from fastapi import APIRouter, Depends, File, Header, UploadFile
from pydantic import BaseModel

from infrastructure.gateways.food_scan import recognize_food
from presentation.api.dependencies import get_current_user_id

router = APIRouter(prefix="/scan", tags=["Scan"])


class ScanResponse(BaseModel):
    name: str
    calories: float
    protein: float
    fat: float
    carbs: float
    is_fallback: bool


@router.post("", response_model=ScanResponse)
async def scan_food(
    file: UploadFile = File(...),
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
    _: UUID = Depends(get_current_user_id),
) -> ScanResponse:
    raw_bytes = await file.read()
    result = await recognize_food(raw_bytes, api_key_override=x_gemini_api_key)
    return ScanResponse(
        name=result.name,
        calories=result.calories,
        protein=result.protein,
        fat=result.fat,
        carbs=result.carbs,
        is_fallback=result.is_fallback,
    )
