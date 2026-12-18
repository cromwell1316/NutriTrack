from datetime import date
from uuid import uuid4

import pytest

from domain.entities import DailyDiary, MealEntry
from domain.exceptions import EntryNotFoundError, InvalidMacrosError, InvalidPortionError
from domain.value_objects import Macros, MealType, Portion


def test_macros_scale_and_add() -> None:
    per_100 = Macros(calories=100.0, protein=10.0, fat=5.0, carbs=2.5)
    scaled = per_100.scale(1.5)
    assert scaled == Macros(calories=150.0, protein=15.0, fat=7.5, carbs=3.75)

    total = per_100 + scaled
    assert total == Macros(calories=250.0, protein=25.0, fat=12.5, carbs=6.25)


def test_invalid_macros_raises() -> None:
    with pytest.raises(InvalidMacrosError):
        Macros(calories=-1.0, protein=0.0, fat=0.0, carbs=0.0)


def test_invalid_portion_raises() -> None:
    with pytest.raises(InvalidPortionError):
        Portion(amount=0, unit="г")


def test_diary_idempotency_and_totals() -> None:
    diary = DailyDiary(user_id=uuid4(), diary_date=date(2026, 12, 17))
    product_id = uuid4()

    entry1 = MealEntry(
        product_id=product_id,
        product_name="Кофе",
        meal_type=MealType.BREAKFAST,
        portion=Portion(100, "мл"),
        macros=Macros(1.0, 0.1, 0.0, 0.0),
        idempotency_key="req-123",
    )
    entry2_duplicate = MealEntry(
        product_id=product_id,
        product_name="Кофе",
        meal_type=MealType.BREAKFAST,
        portion=Portion(100, "мл"),
        macros=Macros(1.0, 0.1, 0.0, 0.0),
        idempotency_key="req-123",
    )

    first = diary.add_entry(entry1)
    second = diary.add_entry(entry2_duplicate)

    assert first.id == second.id
    assert len(diary.entries) == 1
    assert diary.total_macros() == Macros(1.0, 0.1, 0.0, 0.0)


def test_diary_remove_nonexistent_raises() -> None:
    diary = DailyDiary(user_id=uuid4(), diary_date=date(2026, 12, 17))
    with pytest.raises(EntryNotFoundError):
        diary.remove_entry(uuid4())
