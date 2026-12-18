from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field

from application.use_cases.diary import AddMealEntryUseCase
from domain.exceptions import DomainError
from domain.value_objects import MealType
from infrastructure.persistence.repositories import SqlUnitOfWork
from presentation.api.dependencies import get_current_user_id
from presentation.api.schemas import MacrosResponse

router = APIRouter(prefix="/diary", tags=["Diary"])


class AddMealRequest(BaseModel):
    diary_date: date
    product_id: UUID
    meal_type: MealType
    amount: float = Field(gt=0)
    unit: str = "г"


class MealEntryResponse(BaseModel):
    id: UUID
    product_id: UUID
    product_name: str
    meal_type: MealType
    amount: float
    unit: str
    macros: MacrosResponse


class DailyDiaryResponse(BaseModel):
    diary_date: date
    total: MacrosResponse
    entries: list[MealEntryResponse]


@router.get("/{diary_date}", response_model=DailyDiaryResponse)
async def get_diary(
    diary_date: date,
    user_id: UUID = Depends(get_current_user_id),
) -> DailyDiaryResponse:
    async with SqlUnitOfWork() as uow:
        diary = await uow.diaries.get_by_user_and_date(user_id, diary_date)
        if diary is None:
            return DailyDiaryResponse(
                diary_date=diary_date,
                total=MacrosResponse(calories=0, protein=0, fat=0, carbs=0),
                entries=[],
            )
        total = diary.total_macros()
        return DailyDiaryResponse(
            diary_date=diary_date,
            total=MacrosResponse(
                calories=total.calories,
                protein=total.protein,
                fat=total.fat,
                carbs=total.carbs,
            ),
            entries=[
                MealEntryResponse(
                    id=e.id,
                    product_id=e.product_id,
                    product_name=e.product_name,
                    meal_type=e.meal_type,
                    amount=e.portion.amount,
                    unit=e.portion.unit,
                    macros=MacrosResponse(
                        calories=e.macros.calories,
                        protein=e.macros.protein,
                        fat=e.macros.fat,
                        carbs=e.macros.carbs,
                    ),
                )
                for e in diary.entries
            ],
        )


@router.post("/entries", response_model=MealEntryResponse, status_code=status.HTTP_201_CREATED)
async def add_meal_entry(
    payload: AddMealRequest,
    user_id: UUID = Depends(get_current_user_id),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> MealEntryResponse:
    use_case = AddMealEntryUseCase(SqlUnitOfWork())
    try:
        entry = await use_case.execute(
            user_id=user_id,
            diary_date=payload.diary_date,
            product_id=payload.product_id,
            meal_type=payload.meal_type,
            amount=payload.amount,
            unit=payload.unit,
            idempotency_key=idempotency_key,
        )
    except DomainError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return MealEntryResponse(
        id=entry.id,
        product_id=entry.product_id,
        product_name=entry.product_name,
        meal_type=entry.meal_type,
        amount=entry.portion.amount,
        unit=entry.portion.unit,
        macros=MacrosResponse(
            calories=entry.macros.calories,
            protein=entry.macros.protein,
            fat=entry.macros.fat,
            carbs=entry.macros.carbs,
        ),
    )


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meal_entry(
    entry_id: UUID,
    diary_date: date,
    user_id: UUID = Depends(get_current_user_id),
) -> None:
    async with SqlUnitOfWork() as uow:
        diary = await uow.diaries.get_by_user_and_date(user_id, diary_date)
        if diary is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Дневник не найден")
        try:
            diary.remove_entry(entry_id)
        except DomainError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
        await uow.diaries.save(diary)
        await uow.commit()


@router.get("/export/{diary_date}", response_model=DailyDiaryResponse)
async def export_diary(
    diary_date: date,
    user_id: UUID = Depends(get_current_user_id),
) -> DailyDiaryResponse:
    return await get_diary(diary_date=diary_date, user_id=user_id)
