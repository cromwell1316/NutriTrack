# 4. План-график проекта (Диаграмма Ганта)

```mermaid
gantt
    title План разработки NutriTrack (12 недель)
    dateFormat  YYYY-MM-DD
    section 1. Аналитика и архитектура
    Ресерч и Value Proposition          :done,    a1, 2026-09-10, 7d
    Требования (FR/NFR) и ограничения   :done,    a2, after a1, 7d
    DDD-модель и проектирование БД      :active,  a3, after a2, 7d

    section 2. Backend (Core & Infra)
    Каркас FastAPI, Docker, PostgreSQL  :         b1, after a3, 7d
    Домен и Use Cases (Дневник, КБЖУ)   :         b2, after b1, 14d
    Поиск продуктов (pg_trgm + Redis)   :         b3, after b2, 7d
    Очередь задач, Circuit Breaker, Скан:         b4, after b3, 7d

    section 3. Frontend (Web PWA)
    UI-кит (тёмная тема) и роутинг      :         f1, after b1, 7d
    Дневник, поиск, карточка продукта   :         f2, after f1, 14d
    Offline-First (IndexedDB + Sync)    :         f3, after f2, 7d

    section 4. Тестирование и защита
    Нагрузочное и интеграционное тест.  :         t1, after b4, 7d
    Подготовка презентации и защита     :         t2, after t1, 7d
```
