from datetime import date
from uuid import UUID

from domain.entities import DailyDiary, MealEntry
from domain.exceptions import DomainError
from domain.value_objects import MealType, Portion
from application.ports.repositories import UnitOfWork


class AddMealEntryUseCase:
    """Сценарий добавления продукта в приём пищи с идемпотентностью."""

    def __init__(self, uow: UnitOfWork) -> None:
        self._uow = uow

    async def execute(
        self,
        user_id: UUID,
        diary_date: date,
        product_id: UUID,
        meal_type: MealType,
        amount: float,
        unit: str = "г",
        idempotency_key: str | None = None,
    ) -> MealEntry:
        async with self._uow:
            product = await self._uow.products.get_by_id(product_id)
            if product is None:
                raise DomainError(f"Продукт {product_id} не найден.")

            portion = Portion(amount=amount, unit=unit)
            scaled_macros = product.macros_per_100.scale(portion.amount / 100.0)

            diary = await self._uow.diaries.get_by_user_and_date(user_id, diary_date)
            if diary is None:
                diary = DailyDiary(user_id=user_id, diary_date=diary_date)

            entry = MealEntry(
                product_id=product.id,
                product_name=product.name,
                meal_type=meal_type,
                portion=portion,
                macros=scaled_macros,
                idempotency_key=idempotency_key,
            )
            saved_entry = diary.add_entry(entry)
            await self._uow.diaries.save(diary)
            await self._uow.commit()
            return saved_entry
