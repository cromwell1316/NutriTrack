from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from infrastructure.persistence.database import get_db_session
from infrastructure.persistence.models import DailyNoteModel
from presentation.api.dependencies import get_current_user_id

router = APIRouter(prefix="/notes", tags=["Notes"])


class NotePayload(BaseModel):
    content: str


class NoteResponse(BaseModel):
    note_date: date
    content: str


@router.get("/{note_date}", response_model=NoteResponse)
async def get_note(
    note_date: date,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> NoteResponse:
    row = await session.scalar(
        select(DailyNoteModel).where(
            DailyNoteModel.user_id == user_id,
            DailyNoteModel.note_date == note_date,
        )
    )
    return NoteResponse(note_date=note_date, content=row.content if row else "")


@router.put("/{note_date}", response_model=NoteResponse)
async def upsert_note(
    note_date: date,
    payload: NotePayload,
    user_id: UUID = Depends(get_current_user_id),
    session: AsyncSession = Depends(get_db_session),
) -> NoteResponse:
    row = await session.scalar(
        select(DailyNoteModel).where(
            DailyNoteModel.user_id == user_id,
            DailyNoteModel.note_date == note_date,
        )
    )
    if row is None:
        row = DailyNoteModel(user_id=user_id, note_date=note_date, content=payload.content)
        session.add(row)
    else:
        row.content = payload.content
    await session.commit()
    return NoteResponse(note_date=note_date, content=row.content)
