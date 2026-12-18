from datetime import date
from typing import Protocol
from uuid import UUID

from domain.entities import DailyDiary, Product


class DiaryRepository(Protocol):
    """Порт репозитория дневника питания."""

    async def get_by_user_and_date(self, user_id: UUID, diary_date: date) -> DailyDiary | None: ...
    async def save(self, diary: DailyDiary) -> None: ...


class ProductRepository(Protocol):
    """Порт репозитория продуктов."""

    async def get_by_id(self, product_id: UUID) -> Product | None: ...


class UnitOfWork(Protocol):
    """Порт Unit of Work для атомарных транзакций."""

    diaries: DiaryRepository
    products: ProductRepository

    async def __aenter__(self) -> "UnitOfWork": ...
    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None: ...
    async def commit(self) -> None: ...
    async def rollback(self) -> None: ...
