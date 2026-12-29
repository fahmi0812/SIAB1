"""Unit tests for dedicated noeviction+AOF Redis split (broker + answer buffer vs cache)."""
from app.config import Settings


def test_effective_redis_urls_fallback_to_cache_redis():
    s = Settings(
        redis_url="redis://redis:6379/0",
        redis_broker_url=None,
        redis_buffer_url=None,
    )
    assert s.effective_celery_broker_url() == "redis://redis:6379/1"
    assert s.effective_redis_buffer_url() == "redis://redis:6379/0"


def test_effective_redis_urls_use_dedicated_broker_and_buffer():
    s = Settings(
        redis_url="redis://redis:6379/0",
        redis_broker_url="redis://redis-broker:6379/1",
        redis_buffer_url="redis://redis-broker:6379/0",
    )
    assert s.effective_celery_broker_url() == "redis://redis-broker:6379/1"
    assert s.effective_redis_buffer_url() == "redis://redis-broker:6379/0"


def test_effective_redis_buffer_falls_back_to_broker_when_only_broker_set():
    s = Settings(
        redis_url="redis://redis:6379/0",
        redis_broker_url="redis://redis-broker:6379/1",
        redis_buffer_url=None,
    )
    assert s.effective_redis_buffer_url() == "redis://redis-broker:6379/1"
