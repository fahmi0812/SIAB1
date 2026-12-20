import asyncio
import json
from types import SimpleNamespace
from typing import Any

import pytest

from app.api import apk
from app.core import cache


class _ScalarResult:
    def __init__(self, value: Any):
        self._value = value

    def scalar_one_or_none(self) -> Any:
        return self._value


class _SessionContext:
    def __init__(self, session: Any):
        self._session = session

    async def __aenter__(self) -> Any:
        return self._session

    async def __aexit__(self, *_args: Any) -> None:
        return None


class _FakeRedis:
    def __init__(self) -> None:
        self.store: dict[str, str] = {}
        self.ttl_by_key: dict[str, int] = {}
        self.get_calls = 0
        self.set_calls = 0
        self.deleted_keys: list[str] = []

    async def get(self, key: str) -> Any:
        self.get_calls += 1
        return self.store.get(key)

    async def set(self, key: str, value: str, ex: int = 0) -> bool:
        self.set_calls += 1
        self.store[key] = value
        self.ttl_by_key[key] = ex
        return True

    async def delete(self, *keys: str) -> int:
        removed = 0
        for key in keys:
            self.deleted_keys.append(key)
            if key in self.store:
                del self.store[key]
                removed += 1
        return removed


@pytest.mark.asyncio
async def test_get_apk_token_settings_uses_redis_cache_and_singleflight(monkeypatch) -> None:
    redis = _FakeRedis()
    db_calls = 0
    setting = SimpleNamespace(
        minimum_apk_token="BUILD-20260401120000-ABC123",
        token_validation_bypass=False,
    )

    class FakeSession:
        async def execute(self, _statement: Any) -> _ScalarResult:
            nonlocal db_calls
            db_calls += 1
            await asyncio.sleep(0.01)
            return _ScalarResult(setting)

    async def fake_get_redis() -> _FakeRedis:
        return redis

    monkeypatch.setattr(cache, "get_redis", fake_get_redis)
    monkeypatch.setattr(cache, "async_session_read", lambda: _SessionContext(FakeSession()))

    # Cold concurrent burst should hit DB once and populate Redis with TTL=60s
    burst_results = await asyncio.gather(*(cache.get_apk_token_settings() for _ in range(10)))
    assert burst_results == [
        {
            "minimum_apk_token": "BUILD-20260401120000-ABC123",
            "token_validation_bypass": False,
        }
    ] * 10
    assert db_calls == 1
    assert redis.ttl_by_key["system:apk_token_settings"] == 60
    assert json.loads(redis.store["system:apk_token_settings"]) == {
        "minimum_apk_token": "BUILD-20260401120000-ABC123",
        "token_validation_bypass": False,
    }

    # Subsequent calls hit Redis cache without querying PostgreSQL
    cached_result = await cache.get_apk_token_settings()
    assert cached_result == {
        "minimum_apk_token": "BUILD-20260401120000-ABC123",
        "token_validation_bypass": False,
    }
    assert db_calls == 1


@pytest.mark.asyncio
async def test_clear_developer_mode_cache_deletes_apk_token_settings(monkeypatch) -> None:
    redis = _FakeRedis()
    redis.store["system:developer_mode"] = "false"
    redis.store["system:apk_token_settings"] = json.dumps(
        {"minimum_apk_token": "BUILD-20260401120000-ABC123", "token_validation_bypass": False}
    )

    async def fake_get_redis() -> _FakeRedis:
        return redis

    monkeypatch.setattr(cache, "get_redis", fake_get_redis)

    await cache.clear_developer_mode_cache()

    assert "system:apk_token_settings" in redis.deleted_keys
    assert "system:apk_token_settings" not in redis.store
    assert "system:developer_mode" not in redis.store


@pytest.mark.asyncio
async def test_validate_apk_token_accepts_valid_rejects_old_and_respects_bypass(
    monkeypatch,
) -> None:
    redis = _FakeRedis()
    db_calls = 0
    current_setting = SimpleNamespace(
        minimum_apk_token="BUILD-20260401120000-ABC123",
        token_validation_bypass=False,
    )

    class FakeSession:
        async def execute(self, _statement: Any) -> _ScalarResult:
            nonlocal db_calls
            db_calls += 1
            return _ScalarResult(current_setting)

    async def fake_get_redis() -> _FakeRedis:
        return redis

    monkeypatch.setattr(cache, "get_redis", fake_get_redis)
    monkeypatch.setattr(cache, "async_session_read", lambda: _SessionContext(FakeSession()))

    # 1. Valid token -> accepted, populates cache with 1 DB hit
    valid_res = await apk.validate_apk_token(
        apk.TokenValidationRequest(token="BUILD-20260401120000-ABC123")
    )
    assert valid_res["valid"] is True
    assert valid_res["update_required"] is False
    assert valid_res["accepted_label"] == "stable"
    assert db_calls == 1

    # 2. Old token -> rejected, served from Redis cache (0 extra DB hits)
    old_res = await apk.validate_apk_token(
        apk.TokenValidationRequest(token="BUILD-20250101000000-OLD999")
    )
    assert old_res["valid"] is False
    assert old_res["update_required"] is True
    assert old_res["accepted_tokens"] == ["BUILD-20260401120000-ABC123"]
    assert db_calls == 1

    # 3. Enable bypass, clear cache, verify bypass=True allows old/empty token
    current_setting.token_validation_bypass = True
    await cache.clear_developer_mode_cache()

    bypass_res = await apk.validate_apk_token(
        apk.TokenValidationRequest(token="BUILD-20250101000000-OLD999")
    )
    assert bypass_res == {
        "valid": True,
        "message": "",
        "update_required": False,
        "validation_enabled": False,
    }
    assert db_calls == 2
