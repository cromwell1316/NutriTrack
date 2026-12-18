from datetime import date
from uuid import uuid4

import pytest

from domain.exceptions import DomainError
from domain.profile import ActivityLevel, Gender, Goal, UserProfile, weight_trend_ema


def test_daily_target_male_lose_weight() -> None:
    profile = UserProfile(
        user_id=uuid4(),
        gender=Gender.MALE,
        birth_date=date(2006, 9, 30),
        height_cm=175.0,
        current_weight_kg=100.0,
        target_weight_kg=80.0,
        activity_level=ActivityLevel.MODERATE,
        goal=Goal.LOSE,
    )
    target = profile.daily_target(today=date(2026, 12, 17))
    assert target.calories > 2000
    assert target.protein > 0
    assert target.fat > 0
    assert target.carbs > 0


def test_invalid_profile_dimensions_raise() -> None:
    with pytest.raises(DomainError):
        UserProfile(
            user_id=uuid4(),
            gender=Gender.FEMALE,
            birth_date=date(2000, 1, 1),
            height_cm=-170.0,
            current_weight_kg=60.0,
            target_weight_kg=55.0,
            activity_level=ActivityLevel.LIGHT,
            goal=Goal.MAINTAIN,
        )


def test_weight_trend_ema_smooths_spikes() -> None:
    trend = weight_trend_ema([80.0, 82.0, 80.2], alpha=0.2)
    assert trend == [80.0, 80.4, 80.36]
