from uuid import uuid4

from fastapi.testclient import TestClient

from infrastructure.security.jwt import create_access_token
from presentation.api.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_protected_routes_require_auth() -> None:
    res = client.get("/api/v1/diary/2026-12-17")
    assert res.status_code == 401


def test_scan_endpoint_fallback_without_api_key() -> None:
    token = create_access_token(uuid4())
    res = client.post(
        "/api/v1/scan",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("meal.jpg", b"fake-image-bytes", "image/jpeg")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_fallback"] is True
    assert data["name"] == "Блюдо (ручной ввод)"
