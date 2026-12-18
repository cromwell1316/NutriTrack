import asyncio

import pytest

from infrastructure.resilience.circuit_breaker import (
    CircuitBreaker,
    CircuitBreakerOpenError,
    CircuitState,
)


@pytest.mark.asyncio
async def test_circuit_breaker_opens_and_recovers() -> None:
    cb = CircuitBreaker(failure_threshold=2, recovery_timeout_sec=0.05)

    async def failing_call() -> str:
        raise RuntimeError("API down")

    async def ok_call() -> str:
        return "ok"

    for _ in range(2):
        with pytest.raises(RuntimeError):
            await cb.call(failing_call)

    assert cb.state == CircuitState.OPEN

    with pytest.raises(CircuitBreakerOpenError):
        await cb.call(ok_call)

    await asyncio.sleep(0.06)
    assert cb.state == CircuitState.HALF_OPEN

    result = await cb.call(ok_call)
    assert result == "ok"
    assert cb.state == CircuitState.CLOSED
