# NutriTrack — Трекер питания, калорий и БЖУ

Веб-приложение (Mobile-First PWA) для учёта питания, контроля КБЖУ, трекинга веса и замеров тела с акцентом на отказоустойчивую и масштабируемую архитектуру.

## Технологический стек (бюджет 0 ₽)

- **Frontend**: React + TypeScript + Vite, Tailwind CSS, shadcn/ui, TanStack Query, Zustand, PWA + IndexedDB (Dexie.js)
- **Backend**: Python 3.12 + FastAPI, Pydantic v2, SQLAlchemy 2.0 (async), Alembic, PyJWT, Ruff
- **Хранение данных**: PostgreSQL 16 (основная БД + `pg_trgm` для поиска продуктов), Redis 7 (кэш + брокер)
- **Асинхронность и скан еды**: arq (очереди поверх Redis), `google-genai` (Gemini Free Tier), `pillow`, `tenacity` + Circuit Breaker
- **Инфраструктура**: Docker, Docker Compose, Nginx

## Архитектура и паттерны (DDD)

Проект построен по принципам **Domain-Driven Design (DDD)** и **Clean Architecture**:

```text
├── docs/                       # Проектная и архитектурная документация
├── pm/                         # Управление проектом (канбан, спринты)
├── backend/                    # Серверная часть (FastAPI)
│   ├── src/
│   │   ├── domain/             # Сущности, Value Objects, доменные события, исключения
│   │   ├── application/        # Use Cases, порты (интерфейсы репозиториев и шлюзов)
│   │   ├── infrastructure/     # Реализации БД (PostgreSQL), Redis, внешние API, Circuit Breaker
│   │   └── presentation/       # REST API роутеры, схемы, зависимости
│   └── tests/                  # Unit и интеграционные тесты
├── frontend/                   # Клиентская часть (React + Vite + PWA)
│   └── src/
│       ├── app/                # Инициализация, роутинг, провайдеры
│       ├── pages/              # Страницы (Дневник, Поиск, Скан, Профиль)
│       ├── features/           # Бизнес-фичи (добавление приёма пищи, трекинг веса)
│       └── shared/             # UI-компоненты, API-клиент, локальное хранилище (IndexedDB)
└── docker-compose.yml          # Оркестрация сервисов
```

## Документация

- [Исследование и ценность проекта](docs/01_research_and_value.md)
- [Функциональные и нефункциональные требования](docs/02_requirements_and_scope.md)
- [Архитектура, DDD и паттерны](docs/03_architecture_and_ddd.md)
- [План-график (Диаграмма Ганта)](docs/04_project_schedule_gantt.md)
- [Канбан-доска](pm/kanban.md)
