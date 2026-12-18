# Канбан-доска проекта NutriTrack

## Done
- [x] **[3 SP]** Первичный ресерч и доказательство Value ([docs/01_research_and_value.md](../docs/01_research_and_value.md))
- [x] **[3 SP]** Функциональные и нефункциональные требования ([docs/02_requirements_and_scope.md](../docs/02_requirements_and_scope.md))
- [x] **[5 SP]** Проектирование DDD-архитектуры и выбор паттернов ([docs/03_architecture_and_ddd.md](../docs/03_architecture_and_ddd.md))
- [x] **[2 SP]** План-график / Диаграмма Ганта ([docs/04_project_schedule_gantt.md](../docs/04_project_schedule_gantt.md))

## In Progress
- [ ] **[5 SP]** Инициализация каркаса Backend (FastAPI + Docker + PostgreSQL + Redis)
- [ ] **[5 SP]** Инициализация каркаса Frontend (React + Vite + Tailwind + PWA)

## To Do (Backlog)
- [ ] **[8 SP]** Доменная модель и Use Cases дневника питания (`DailyDiary`, `Macros`, `Portion`)
- [ ] **[5 SP]** Репозитории PostgreSQL + Unit of Work + миграции Alembic
- [ ] **[5 SP]** Полнотекстовый поиск продуктов (`pg_trgm`) + кэширование в Redis
- [ ] **[5 SP]** Идемпотентная синхронизация и Offline-First (IndexedDB)
- [ ] **[8 SP]** Асинхронный скан еды по фото (очередь + VLM API + Circuit Breaker)
- [ ] **[5 SP]** UI: Дневник, поиск, карточка продукта, цели и профиль
- [ ] **[3 SP]** Экспорт данных и нагрузочное тестирование
