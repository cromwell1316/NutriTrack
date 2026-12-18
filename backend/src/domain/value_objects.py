from dataclasses import dataclass
from enum import Enum

from domain.exceptions import InvalidMacrosError, InvalidPortionError


class MealType(str, Enum):
    BREAKFAST = "breakfast"
    SNACK = "snack"
    LUNCH = "lunch"
    DINNER = "dinner"


@dataclass(frozen=True)
class Macros:
    """Value Object для КБЖУ (на 100 г/мл или на порцию)."""

    calories: float
    protein: float
    fat: float
    carbs: float

    def __post_init__(self) -> None:
        if any(v < 0 for v in (self.calories, self.protein, self.fat, self.carbs)):
            raise InvalidMacrosError("Значения КБЖУ не могут быть отрицательными.")

    def scale(self, factor: float) -> "Macros":
        if factor < 0:
            raise InvalidPortionError("Множитель порции не может быть отрицательным.")
        return Macros(
            calories=round(self.calories * factor, 2),
            protein=round(self.protein * factor, 2),
            fat=round(self.fat * factor, 2),
            carbs=round(self.carbs * factor, 2),
        )

    def __add__(self, other: "Macros") -> "Macros":
        return Macros(
            calories=round(self.calories + other.calories, 2),
            protein=round(self.protein + other.protein, 2),
            fat=round(self.fat + other.fat, 2),
            carbs=round(self.carbs + other.carbs, 2),
        )


@dataclass(frozen=True)
class Portion:
    """Value Object для размера порции (в граммах/миллилитрах)."""

    amount: float
    unit: str = "г"

    def __post_init__(self) -> None:
        if self.amount <= 0:
            raise InvalidPortionError("Размер порции должен быть больше 0.")
        if not self.unit.strip():
            raise InvalidPortionError("Единица измерения не может быть пустой.")
