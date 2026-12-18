from dataclasses import dataclass, field
from datetime import date
from uuid import UUID, uuid4

from domain.exceptions import EntryNotFoundError
from domain.value_objects import Macros, MealType, Portion


@dataclass
class Product:
    """Сущность продукта из каталога."""

    id: UUID
    name: str
    macros_per_100: Macros
    is_verified: bool = False
    owner_id: UUID | None = None


@dataclass
class MealEntry:
    """Запись о приёме пищи в дневнике."""

    product_id: UUID
    product_name: str
    meal_type: MealType
    portion: Portion
    macros: Macros
    id: UUID = field(default_factory=uuid4)
    idempotency_key: str | None = None


@dataclass
class DailyDiary:
    """Агрегат дневника питания за конкретную дату."""

    user_id: UUID
    diary_date: date
    entries: list[MealEntry] = field(default_factory=list)

    def add_entry(self, entry: MealEntry) -> MealEntry:
        """Добавляет запись с проверкой идемпотентности."""
        if entry.idempotency_key:
            for existing in self.entries:
                if existing.idempotency_key == entry.idempotency_key:
                    return existing
        self.entries.append(entry)
        return entry

    def remove_entry(self, entry_id: UUID) -> None:
        for idx, entry in enumerate(self.entries):
            if entry.id == entry_id:
                self.entries.pop(idx)
                return
        raise EntryNotFoundError(f"Запись {entry_id} не найдена в дневнике.")

    def total_macros(self) -> Macros:
        total = Macros(0.0, 0.0, 0.0, 0.0)
        for entry in self.entries:
            total = total + entry.macros
        return total
