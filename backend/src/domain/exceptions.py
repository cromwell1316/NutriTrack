class DomainError(Exception):
    """Базовое доменное исключение."""


class InvalidPortionError(DomainError):
    """Некорректный размер порции."""


class InvalidMacrosError(DomainError):
    """Некорректные значения КБЖУ."""


class EntryNotFoundError(DomainError):
    """Запись приёма пищи не найдена."""
