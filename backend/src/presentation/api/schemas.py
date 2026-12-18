from datetime import date
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from domain.profile import ActivityLevel, Gender, Goal


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ProfileUpsertRequest(BaseModel):
    gender: Gender
    birth_date: date
    height_cm: float = Field(gt=0, le=300)
    current_weight_kg: float = Field(gt=0, le=500)
    target_weight_kg: float = Field(gt=0, le=500)
    activity_level: ActivityLevel
    goal: Goal


class MacrosResponse(BaseModel):
    calories: float
    protein: float
    fat: float
    carbs: float


class ProfileResponse(BaseModel):
    user_id: UUID
    gender: Gender
    birth_date: date
    height_cm: float
    current_weight_kg: float
    target_weight_kg: float
    activity_level: ActivityLevel
    goal: Goal
    daily_target: MacrosResponse
