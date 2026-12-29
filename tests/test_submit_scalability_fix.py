from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
import re

import pytest

from app.services import final_submit_service
from app.services.exam_submission_service import finalize_exam_session_submission


ROOT = Path(__file__).resolve().parents[1]
NGINX_CONF = (ROOT / "docker" / "nginx.production.conf").read_text(encoding="utf-8")


def _make_session_for_finalize(*, has_ever_had_results: bool = False):
    question = SimpleNamespace(
        id=10,
        question_type="multiple_choice",
        points=10.0,
        get_setting=lambda _key, default=False: default,
        validate_answer=lambda _payload: (True, 10.0),
    )
    answer = SimpleNamespace(
        id=1,
        question_id=10,
        selected_option_id=100,
        selected_option_ids=None,
        answer_text=None,
        answer_metadata=None,
        answered_at=None,
        is_correct=True,
        points_earned=10.0,
    )
    exam = SimpleNamespace(
        id=77,
        questions=[question],
        has_ever_had_results=has_ever_had_results,
    )
    return SimpleNamespace(
        id=501,
        exam_id=77,
        exam=exam,
        answers=[answer],
        status="in_progress",
        end_time=None,
        score=None,
        violation_count=0,
    )


def test_finalize_exam_session_submission_respects_mark_exam_has_results_flag() -> None:
    session_no_mark = _make_session_for_finalize(has_ever_had_results=False)
    result_no_mark = finalize_exam_session_submission(
        session_no_mark,
        mark_exam_has_results=False,
    )
    assert result_no_mark.percentage == 100.0
    assert session_no_mark.status == "submitted"
    assert session_no_mark.exam.has_ever_had_results is False

    session_default = _make_session_for_finalize(has_ever_had_results=False)
    result_default = finalize_exam_session_submission(session_default)
    assert result_default.percentage == 100.0
    assert session_default.status == "submitted"
    assert session_default.exam.has_ever_had_results is True


class _FakeDb:
    def __init__(self, *, fail_execute: bool = False) -> None:
        self.fail_execute = fail_execute
        self.executed: list[tuple[str, dict]] = []
        self.commits = 0
        self.rollbacks = 0

    async def execute(self, stmt, params=None):
        if self.fail_execute:
            raise RuntimeError("db lock timeout")
        self.executed.append((str(stmt), dict(params or {})))
        return SimpleNamespace()

    async def commit(self) -> None:
        self.commits += 1

    async def rollback(self) -> None:
        self.rollbacks += 1


class _FakeRedis:
    def __init__(self) -> None:
        self.keys: dict[str, str] = {}

    async def set(self, key: str, value: str, *, nx: bool = False, ex: int | None = None):
        if nx and key in self.keys:
            return None
        self.keys[key] = value
        return True


@pytest.mark.asyncio
async def test_after_submit_marks_exam_has_results_once_and_debounces_cache_scan(
    monkeypatch,
) -> None:
    final_submit_service._EXAMS_MARKED_HAS_RESULTS.clear()
    final_submit_service._EXAM_RESULTS_INVALIDATE_TS.clear()

    clock = {"t": 100.0}
    monkeypatch.setattr(final_submit_service.time, "monotonic", lambda: clock["t"])

    fake_redis = _FakeRedis()

    async def fake_get_redis():
        return fake_redis

    invalidated: list[int] = []

    async def fake_invalidate(exam_id: int) -> None:
        invalidated.append(exam_id)

    async def fake_get_session(_session_id: int):
        return None

    async def fake_publish(_exam_id: int, _payload: dict) -> None:
        return None

    monkeypatch.setattr(final_submit_service, "get_redis", fake_get_redis)
    monkeypatch.setattr(final_submit_service, "invalidate_exam_results_cache", fake_invalidate)
    monkeypatch.setattr(final_submit_service, "get_session_data", fake_get_session)
    monkeypatch.setattr(final_submit_service, "_publish_exam_monitor_event", fake_publish)

    db = _FakeDb()
    service = final_submit_service.FinalSubmitService(
        db=db,
        current_user=SimpleNamespace(id=7, username="student"),
    )

    session = SimpleNamespace(
        id=900,
        exam_id=88,
        violation_count=0,
        end_time=None,
        exam=SimpleNamespace(has_ever_had_results=False),
    )

    # First submit: guarded UPDATE runs 1x, invalidate runs immediately (0 delay).
    await service._after_submit_best_effort(session, percentage=85.0)
    assert len(db.executed) == 1
    assert "UPDATE exams SET has_ever_had_results = TRUE" in db.executed[0][0]
    assert "has_ever_had_results = FALSE" in db.executed[0][0]
    assert db.executed[0][1] == {"exam_id": 88}
    assert db.commits == 1
    assert 88 in final_submit_service._EXAMS_MARKED_HAS_RESULTS
    assert invalidated == [88]

    # Second submit 0.5s later in same worker: 0 UPDATEs and 0 invalidations.
    clock["t"] = 100.5
    session2 = SimpleNamespace(
        id=901,
        exam_id=88,
        violation_count=0,
        end_time=None,
        exam=SimpleNamespace(has_ever_had_results=False),
    )
    await service._after_submit_best_effort(session2, percentage=90.0)
    assert len(db.executed) == 1
    assert db.commits == 1
    assert invalidated == [88]

    # Simulate another worker (empty in-process TS dict) within Redis EX window:
    # Redis SET NX prevents duplicate SCAN invalidation.
    final_submit_service._EXAM_RESULTS_INVALIDATE_TS.clear()
    await service._after_submit_best_effort(session2, percentage=90.0)
    assert invalidated == [88]

    # After 3s window expires (both monotonic clock and Redis TTL), invalidation runs again.
    clock["t"] = 103.5
    fake_redis.keys.clear()
    await service._after_submit_best_effort(session2, percentage=92.0)
    assert len(db.executed) == 1  # Still 1x UPDATE!
    assert invalidated == [88, 88]


@pytest.mark.asyncio
async def test_mark_exam_has_results_once_is_best_effort_on_db_error() -> None:
    final_submit_service._EXAMS_MARKED_HAS_RESULTS.clear()
    db = _FakeDb(fail_execute=True)
    service = final_submit_service.FinalSubmitService(
        db=db,
        current_user=SimpleNamespace(id=7, username="student"),
    )

    await service._mark_exam_has_results_once(999)
    assert db.rollbacks == 1
    assert 999 not in final_submit_service._EXAMS_MARKED_HAS_RESULTS


def test_nginx_student_submit_bypasses_api_limit_and_routes_to_fastapi() -> None:
    student_submit_pos = NGINX_CONF.find("location = /api/student/exams/submit")
    student_regex_pos = NGINX_CONF.find("location ~ ^/api/student/(.+)$")
    assert student_submit_pos != -1
    assert student_regex_pos != -1
    assert student_submit_pos < student_regex_pos

    between = NGINX_CONF[student_submit_pos:student_regex_pos]
    assert "location ~ " not in between.split("\n", 1)[1].split("\n        }", 1)[0]

    submit_student_match = re.search(
        r"location = /api/student/exams/submit \{([\s\S]*?)\n        \}",
        NGINX_CONF,
    )
    assert submit_student_match is not None
    student_block = submit_student_match.group(1)
    assert "limit_req zone=submit_limit burst=4000 nodelay;" in student_block
    assert "limit_req_status 429;" in student_block
    assert "proxy_pass http://fastapi_backend/api/exams/submit;" in student_block
    assert "api_limit" not in student_block

    direct_submit_match = re.search(
        r"location = /api/exams/submit \{([\s\S]*?)\n        \}",
        NGINX_CONF,
    )
    assert direct_submit_match is not None
    direct_block = direct_submit_match.group(1)
    assert "limit_req zone=submit_limit burst=4000 nodelay;" in direct_block
    assert "proxy_pass http://$submit_backend;" in direct_block
