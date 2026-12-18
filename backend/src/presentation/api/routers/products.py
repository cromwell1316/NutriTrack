from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from infrastructure.gateways.open_food_facts import search_open_food_facts
from infrastructure.persistence.database import get_db_session
from infrastructure.persistence.models import ProductModel
from presentation.api.dependencies import get_current_user_id
from presentation.api.schemas import MacrosResponse

router = APIRouter(prefix="/products", tags=["Products"])


class ProductCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    calories: float = Field(ge=0)
    protein: float = Field(ge=0)
    fat: float = Field(ge=0)
    carbs: float = Field(ge=0)
    category: str = "Свои продукты"
    tags: list[str] = []


class ProductResponse(BaseModel):
    id: UUID
    name: str
    macros_per_100: MacrosResponse
    is_verified: bool
    category: str = "Другое"
    tags: list[str] = []


@router.get("", response_model=list[ProductResponse])
async def search_products(
    q: str = Query(default="", max_length=100),
    category: str = Query(default="", max_length=64),
    limit: int = Query(default=50, ge=1, le=200),
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> list[ProductResponse]:
    stmt = select(ProductModel).where(
        or_(ProductModel.owner_id.is_(None), ProductModel.owner_id == user_id)
    )
    if q.strip():
        stmt = stmt.where(ProductModel.name.ilike(f"%{q.strip()}%"))
    if category.strip():
        stmt = stmt.where(ProductModel.category == category.strip())
    stmt = stmt.limit(limit)

    rows = (await session.scalars(stmt)).all()
    results = [
        ProductResponse(
            id=r.id,
            name=r.name,
            macros_per_100=MacrosResponse(
                calories=r.calories,
                protein=r.protein,
                fat=r.fat,
                carbs=r.carbs,
            ),
            is_verified=r.is_verified,
            category=r.category,
            tags=[t for t in r.tags.split(",") if t],
        )
        for r in rows
    ]

    if q.strip() and len(results) < 5:
        seen = {r.name.lower() for r in results}
        ext_items = await search_open_food_facts(q, limit=limit - len(results))
        for item in ext_items:
            if item.name.lower() in seen:
                continue
            results.append(
                ProductResponse(
                    id=UUID(item.id),
                    name=item.name,
                    macros_per_100=MacrosResponse(
                        calories=item.calories,
                        protein=item.protein,
                        fat=item.fat,
                        carbs=item.carbs,
                    ),
                    is_verified=False,
                )
            )
            seen.add(item.name.lower())

    return results


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreateRequest,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> ProductResponse:
    product = ProductModel(
        name=payload.name.strip(),
        calories=payload.calories,
        protein=payload.protein,
        fat=payload.fat,
        carbs=payload.carbs,
        is_verified=False,
        category=payload.category,
        tags=",".join(payload.tags),
        owner_id=user_id,
    )
    session.add(product)
    await session.commit()
    await session.refresh(product)
    return ProductResponse(
        id=product.id,
        name=product.name,
        macros_per_100=MacrosResponse(
            calories=product.calories,
            protein=product.protein,
            fat=product.fat,
            carbs=product.carbs,
        ),
        is_verified=product.is_verified,
        category=product.category,
        tags=[t for t in product.tags.split(",") if t],
    )
