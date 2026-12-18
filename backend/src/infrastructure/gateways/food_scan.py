import io
import json
from dataclasses import dataclass

from PIL import Image

from config import settings
from infrastructure.resilience.circuit_breaker import CircuitBreaker, CircuitBreakerOpenError


@dataclass(frozen=True)
class ScanResult:
    name: str
    calories: float
    protein: float
    fat: float
    carbs: float
    is_fallback: bool = False


_scan_cb = CircuitBreaker(failure_threshold=3, recovery_timeout_sec=30.0)


def _compress_image(raw_bytes: bytes, max_size: int = 1024) -> bytes:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        rgb = img.convert("RGB")
        rgb.thumbnail((max_size, max_size))
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=80)
        return buf.getvalue()


async def _call_gemini(image_bytes: bytes, api_key: str) -> ScanResult:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    prompt = (
        "Определи блюдо на фото и оцени КБЖУ на 100 г. "
        'Верни строго JSON: {"name": "...", "calories": 0, "protein": 0, "fat": 0, "carbs": 0}'
    )
    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type="image/jpeg"),
            prompt,
        ],
    )
    data = json.loads(response.text.strip().removeprefix("```json").removesuffix("```").strip())
    return ScanResult(
        name=str(data["name"]),
        calories=float(data["calories"]),
        protein=float(data["protein"]),
        fat=float(data["fat"]),
        carbs=float(data["carbs"]),
        is_fallback=False,
    )


async def recognize_food(raw_bytes: bytes, api_key_override: str | None = None) -> ScanResult:
    """Распознаёт блюдо по фото с защитой через Circuit Breaker и fallback."""
    api_key = (api_key_override or "").strip() or settings.gemini_api_key
    if not api_key:
        return ScanResult(
            name="Блюдо (ручной ввод)",
            calories=0.0,
            protein=0.0,
            fat=0.0,
            carbs=0.0,
            is_fallback=True,
        )

    compressed = _compress_image(raw_bytes)
    try:
        return await _scan_cb.call(_call_gemini, compressed, api_key)
    except (CircuitBreakerOpenError, Exception):
        return ScanResult(
            name="Блюдо (ручной ввод)",
            calories=0.0,
            protein=0.0,
            fat=0.0,
            carbs=0.0,
            is_fallback=True,
        )
