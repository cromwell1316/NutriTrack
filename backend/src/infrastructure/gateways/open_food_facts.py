import json
from dataclasses import asdict, dataclass
from uuid import NAMESPACE_URL, UUID, uuid5

import httpx
import redis.asyncio as aioredis

from config import settings
from infrastructure.resilience.circuit_breaker import CircuitBreaker, CircuitBreakerOpenError


@dataclass(frozen=True)
class ExternalProduct:
    id: str
    name: str
    calories: float
    protein: float
    fat: float
    carbs: float


_off_cb = CircuitBreaker(failure_threshold=3, recovery_timeout_sec=60.0)


def _parse_off_products(raw_products: list[dict], limit: int) -> list[ExternalProduct]:
    results: list[ExternalProduct] = []
    seen_names: set[str] = set()
    for item in raw_products:
        name = str(item.get("product_name") or "").strip()
        if not name or name.lower() in seen_names:
            continue
        nutriments = item.get("nutriments") or {}
        kcal = nutriments.get("energy-kcal_100g")
        if kcal is None:
            continue
        try:
            calories = max(0.0, float(kcal))
            protein = max(0.0, float(nutriments.get("proteins_100g") or 0.0))
            fat = max(0.0, float(nutriments.get("fat_100g") or 0.0))
            carbs = max(0.0, float(nutriments.get("carbohydrates_100g") or 0.0))
        except (TypeError, ValueError):
            continue

        code = str(item.get("code") or name)
        prod_id: UUID = uuid5(NAMESPACE_URL, f"off:{code}")
        results.append(
            ExternalProduct(
                id=str(prod_id),
                name=name,
                calories=round(calories, 1),
                protein=round(protein, 1),
                fat=round(fat, 1),
                carbs=round(carbs, 1),
            )
        )
        seen_names.add(name.lower())
        if len(results) >= limit:
            break
    return results


async def _fetch_off(query: str, limit: int) -> list[ExternalProduct]:
    url = "https://world.openfoodfacts.org/cgi/search.pl"
    params = {
        "search_terms": query,
        "search_simple": 1,
        "action": "process",
        "json": 1,
        "page_size": limit * 2,
    }
    async with httpx.AsyncClient(timeout=3.5) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()
    return _parse_off_products(data.get("products") or [], limit)


async def search_open_food_facts(query: str, limit: int = 10) -> list[ExternalProduct]:
    """Ищет продукты в Open Food Facts с кэшированием в Redis и защитой Circuit Breaker."""
    norm_q = query.strip().lower()
    if not norm_q:
        return []

    cache_key = f"off:search:{norm_q}:{limit}"
    redis_client: aioredis.Redis | None = None
    try:
        redis_client = aioredis.from_url(settings.redis_url, decode_responses=True)
        cached = await redis_client.get(cache_key)
        if cached:
            raw = json.loads(cached)
            return [ExternalProduct(**item) for item in raw]
    except Exception:
        redis_client = None

    try:
        items = await _off_cb.call(_fetch_off, norm_q, limit)
    except (CircuitBreakerOpenError, Exception):
        return []

    if redis_client is not None and items:
        try:
            await redis_client.setex(cache_key, 3600, json.dumps([asdict(i) for i in items]))
        except Exception:
            pass
    if redis_client is not None:
        await redis_client.aclose()

    return items
