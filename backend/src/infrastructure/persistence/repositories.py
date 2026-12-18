from datetime import date
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from domain.entities import DailyDiary, MealEntry, Product
from domain.value_objects import Macros, MealType, Portion
from infrastructure.persistence.database import async_session_factory
from infrastructure.persistence.models import MealEntryModel, ProductModel


class SqlDiaryRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_user_and_date(self, user_id: UUID, diary_date: date) -> DailyDiary | None:
        stmt = select(MealEntryModel).where(
            MealEntryModel.user_id == user_id,
            MealEntryModel.diary_date == diary_date,
        )
        rows = (await self._session.scalars(stmt)).all()
        if not rows:
            return None

        entries = [
            MealEntry(
                id=row.id,
                product_id=row.product_id,
                product_name=row.product_name,
                meal_type=MealType(row.meal_type),
                portion=Portion(amount=row.amount, unit=row.unit),
                macros=Macros(
                    calories=row.calories,
                    protein=row.protein,
                    fat=row.fat,
                    carbs=row.carbs,
                ),
                idempotency_key=row.idempotency_key,
            )
            for row in rows
        ]
        return DailyDiary(user_id=user_id, diary_date=diary_date, entries=entries)

    async def save(self, diary: DailyDiary) -> None:
        existing_stmt = select(MealEntryModel).where(
            MealEntryModel.user_id == diary.user_id,
            MealEntryModel.diary_date == diary.diary_date,
        )
        existing_rows = {row.id: row for row in (await self._session.scalars(existing_stmt)).all()}
        current_ids = {entry.id for entry in diary.entries}

        # Удаляем записи, которых больше нет в агрегате
        for row_id, row in existing_rows.items():
            if row_id not in current_ids:
                await self._session.delete(row)

        # Добавляем новые записи
        for entry in diary.entries:
            if entry.id not in existing_rows:
                self._session.add(
                    MealEntryModel(
                        id=entry.id,
                        user_id=diary.user_id,
                        diary_date=diary.diary_date,
                        product_id=entry.product_id,
                        product_name=entry.product_name,
                        meal_type=entry.meal_type.value,
                        amount=entry.portion.amount,
                        unit=entry.portion.unit,
                        calories=entry.macros.calories,
                        protein=entry.macros.protein,
                        fat=entry.macros.fat,
                        carbs=entry.macros.carbs,
                        idempotency_key=entry.idempotency_key,
                    )
                )


class SqlProductRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, product_id: UUID) -> Product | None:
        row = await self._session.scalar(select(ProductModel).where(ProductModel.id == product_id))
        if row is None:
            return None
        return Product(
            id=row.id,
            name=row.name,
            macros_per_100=Macros(
                calories=row.calories,
                protein=row.protein,
                fat=row.fat,
                carbs=row.carbs,
            ),
            is_verified=row.is_verified,
            owner_id=row.owner_id,
        )


class SqlUnitOfWork:
    def __init__(self) -> None:
        self._session: AsyncSession | None = None

    async def __aenter__(self) -> "SqlUnitOfWork":
        self._session = async_session_factory()
        self.diaries = SqlDiaryRepository(self._session)
        self.products = SqlProductRepository(self._session)
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        if self._session is None:
            return
        if exc_type is not None:
            await self.rollback()
        await self._session.close()

    async def commit(self) -> None:
        if self._session is not None:
            await self._session.commit()

    async def rollback(self) -> None:
        if self._session is not None:
            await self._session.rollback()
