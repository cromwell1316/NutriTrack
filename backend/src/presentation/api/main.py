from fastapi import FastAPI

from presentation.api.routers import auth, diary, notes, products, profile, scan

app = FastAPI(
    title="NutriTrack API",
    version="0.1.0",
    description="Отказоустойчивый трекер питания и КБЖУ (DDD / Clean Architecture)",
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(profile.router, prefix="/api/v1")
app.include_router(diary.router, prefix="/api/v1")
app.include_router(products.router, prefix="/api/v1")
app.include_router(scan.router, prefix="/api/v1")
app.include_router(notes.router, prefix="/api/v1")


@app.get("/health", tags=["System"])
async def health_check() -> dict[str, str]:
    """Проверка доступности сервиса."""
    return {"status": "ok"}
