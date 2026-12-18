from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from domain.profile import ActivityLevel, Gender, Goal, UserProfile
from infrastructure.persistence.database import get_db_session
from infrastructure.persistence.models import UserProfileModel
from presentation.api.dependencies import get_current_user_id
from presentation.api.schemas import MacrosResponse, ProfileResponse, ProfileUpsertRequest

router = APIRouter(prefix="/profile", tags=["Profile"])


def _to_response(model: UserProfileModel) -> ProfileResponse:
    domain_profile = UserProfile(
        user_id=model.user_id,
        gender=Gender(model.gender),
        birth_date=model.birth_date,
        height_cm=model.height_cm,
        current_weight_kg=model.current_weight_kg,
        target_weight_kg=model.target_weight_kg,
        activity_level=ActivityLevel(model.activity_level),
        goal=Goal(model.goal),
    )
    target = domain_profile.daily_target()
    return ProfileResponse(
        user_id=model.user_id,
        gender=domain_profile.gender,
        birth_date=domain_profile.birth_date,
        height_cm=domain_profile.height_cm,
        current_weight_kg=domain_profile.current_weight_kg,
        target_weight_kg=domain_profile.target_weight_kg,
        activity_level=domain_profile.activity_level,
        goal=domain_profile.goal,
        daily_target=MacrosResponse(
            calories=target.calories,
            protein=target.protein,
            fat=target.fat,
            carbs=target.carbs,
        ),
    )


@router.get("", response_model=ProfileResponse)
async def get_profile(
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> ProfileResponse:
    model = await session.scalar(select(UserProfileModel).where(UserProfileModel.user_id == user_id))
    if model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Профиль не заполнен")
    return _to_response(model)


@router.put("", response_model=ProfileResponse)
async def upsert_profile(
    payload: ProfileUpsertRequest,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> ProfileResponse:
    model = await session.scalar(select(UserProfileModel).where(UserProfileModel.user_id == user_id))
    if model is None:
        model = UserProfileModel(
            user_id=user_id,
            gender=payload.gender.value,
            birth_date=payload.birth_date,
            height_cm=payload.height_cm,
            current_weight_kg=payload.current_weight_kg,
            target_weight_kg=payload.target_weight_kg,
            activity_level=payload.activity_level.value,
            goal=payload.goal.value,
        )
        session.add(model)
    else:
        model.gender = payload.gender.value
        model.birth_date = payload.birth_date
        model.height_cm = payload.height_cm
        model.current_weight_kg = payload.current_weight_kg
        model.target_weight_kg = payload.target_weight_kg
        model.activity_level = payload.activity_level.value
        model.goal = payload.goal.value

    await session.commit()
    await session.refresh(model)
    return _to_response(model)
