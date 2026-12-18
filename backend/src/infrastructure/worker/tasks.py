from arq.connections import RedisSettings

from config import settings
from infrastructure.gateways.food_scan import recognize_food


async def scan_food_task(ctx: dict, raw_bytes: bytes) -> dict:
    """Фоновая задача распознавания блюда по фото."""
    result = await recognize_food(raw_bytes)
    return {
        "name": result.name,
        "calories": result.calories,
        "protein": result.protein,
        "fat": result.fat,
        "carbs": result.carbs,
        "is_fallback": result.is_fallback,
    }


class WorkerSettings:
    functions = [scan_food_task]
    redis_settings = RedisSettings.from_dsn(settings.redis_url)
