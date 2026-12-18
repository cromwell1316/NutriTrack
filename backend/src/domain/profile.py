from dataclasses import dataclass
from datetime import date
from enum import Enum
from uuid import UUID

from domain.exceptions import DomainError
from domain.value_objects import Macros


class Gender(str, Enum):
    MALE = "male"
    FEMALE = "female"


class ActivityLevel(str, Enum):
    SEDENTARY = "sedentary"      # 1.2
    LIGHT = "light"              # 1.375
    MODERATE = "moderate"        # 1.55
    ACTIVE = "active"            # 1.725
    VERY_ACTIVE = "very_active"  # 1.9


class Goal(str, Enum):
    LOSE = "lose"          # -15%
    MAINTAIN = "maintain"  # 0%
    GAIN = "gain"          # +15%


_ACTIVITY_MULTIPLIERS = {
    ActivityLevel.SEDENTARY: 1.2,
    ActivityLevel.LIGHT: 1.375,
    ActivityLevel.MODERATE: 1.55,
    ActivityLevel.ACTIVE: 1.725,
    ActivityLevel.VERY_ACTIVE: 1.9,
}

_GOAL_FACTORS = {
    Goal.LOSE: 0.85,
    Goal.MAINTAIN: 1.0,
    Goal.GAIN: 1.15,
}


@dataclass
class UserProfile:
    """Профиль пользователя и расчёт дневной нормы КБЖУ."""

    user_id: UUID
    gender: Gender
    birth_date: date
    height_cm: float
    current_weight_kg: float
    target_weight_kg: float
    activity_level: ActivityLevel
    goal: Goal

    def __post_init__(self) -> None:
        if self.height_cm <= 0 or self.current_weight_kg <= 0 or self.target_weight_kg <= 0:
            raise DomainError("Рост и вес должны быть положительными.")

    def age_years(self, today: date | None = None) -> int:
        ref = today or date.today()
        years = ref.year - self.birth_date.year
        if (ref.month, ref.day) < (self.birth_date.month, self.birth_date.day):
            years -= 1
        return max(years, 0)

    def daily_target(self, today: date | None = None) -> Macros:
        """Расчёт нормы КБЖУ по формуле Миффлина — Сан-Жеора."""
        age = self.age_years(today)
        bmr = 10 * self.current_weight_kg + 6.25 * self.height_cm - 5 * age
        bmr += 5 if self.gender == Gender.MALE else -161

        tdee = bmr * _ACTIVITY_MULTIPLIERS[self.activity_level]
        calories = round(tdee * _GOAL_FACTORS[self.goal])

        # Распределение БЖУ: 20% белки (4 ккал/г), 30% жиры (9 ккал/г), 50% углеводы (4 ккал/г)
        protein = round((calories * 0.20) / 4)
        fat = round((calories * 0.30) / 9)
        carbs = round((calories * 0.50) / 4)

        return Macros(calories=float(calories), protein=float(protein), fat=float(fat), carbs=float(carbs))


def weight_trend_ema(weights: list[float], alpha: float = 0.2) -> list[float]:
    """Сглаженный тренд веса (экспоненциальное скользящее среднее)."""
    if not weights:
        return []
    ema = [round(weights[0], 2)]
    for w in weights[1:]:
        ema.append(round(alpha * w + (1 - alpha) * ema[-1], 2))
    return ema
