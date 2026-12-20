"""Non-blocking Rust worker bridge for 2PL IRT analysis with Python fallback.

Runs the standalone ``irt_worker`` binary via ``asyncio.create_subprocess_exec``
so FastAPI's event loop is never blocked and ``numpy``/``scipy`` are never
imported when the Rust fast-path is active. If the Rust path is disabled, the
binary is unavailable, or the subprocess fails/times out, execution falls back
automatically to ``TwoParameterLogisticIRT`` inside ``asyncio.to_thread``.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Union

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[2]
_FALSEY_ENV_VALUES = frozenset({"0", "false", "no", "off"})

MatrixValue = Union[int, float, None]


@dataclass
class IRTItemResult:
    """Estimated 2PL IRT item parameters matching ``ItemParameters`` contract."""

    question_id: int
    discrimination: float
    difficulty: float
    ctt_difficulty: float
    interpretation: Dict[str, str]
    correct_count: int = 0
    total_responses: int = 0


def is_irt_rust_enabled() -> bool:
    """Return True unless ``SIAB1_IRT_RUST_ENABLED`` is explicitly falsey."""
    raw = os.environ.get("SIAB1_IRT_RUST_ENABLED", "true").strip().lower()
    return raw not in _FALSEY_ENV_VALUES


def _get_rust_threads() -> int:
    raw = os.environ.get("SIAB1_IRT_RUST_THREADS", "2").strip()
    try:
        parsed = int(raw)
        if parsed >= 1:
            return parsed
    except ValueError:
        pass
    return 2


def _get_rust_timeout_sec() -> float:
    raw = os.environ.get("SIAB1_IRT_RUST_TIMEOUT_SEC", "15").strip()
    try:
        parsed = float(raw)
        if parsed > 0:
            return parsed
    except ValueError:
        pass
    return 15.0


def _is_executable_file(path: Path) -> bool:
    return path.is_file() and os.access(path, os.X_OK)


def resolve_irt_worker_binary() -> Optional[Path]:
    """Locate the ``irt_worker`` executable.

    Resolution order:
    1. ``SIAB1_IRT_WORKER_BIN`` environment variable (explicit override: if set
       to a missing/non-executable path, returns ``None`` so callers fall back
       cleanly rather than silently ignoring the override).
    2. ``/usr/local/bin/irt_worker``
    3. ``<repo>/bin/irt_worker``
    4. ``<repo>/rust/siab1-irt-rs/target/release/irt_worker``
    """
    env_override = os.environ.get("SIAB1_IRT_WORKER_BIN", "").strip()
    if env_override:
        candidate = Path(env_override)
        return candidate if _is_executable_file(candidate) else None

    candidates = (
        Path("/usr/local/bin/irt_worker"),
        _REPO_ROOT / "bin" / "irt_worker",
        _REPO_ROOT / "rust" / "siab1-irt-rs" / "target" / "release" / "irt_worker",
    )
    for candidate in candidates:
        if _is_executable_file(candidate):
            return candidate
    return None


async def _estimate_irt_rust_subprocess(
    worker_bin: Path,
    response_matrix: Sequence[Sequence[MatrixValue]],
    threads: int,
    timeout_sec: float,
) -> List[IRTItemResult]:
    payload = json.dumps({"response_matrix": response_matrix}).encode("utf-8")
    proc = await asyncio.create_subprocess_exec(
        str(worker_bin),
        "--input",
        "-",
        "--threads",
        str(threads),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout_bytes, stderr_bytes = await asyncio.wait_for(
            proc.communicate(payload),
            timeout=timeout_sec,
        )
    except asyncio.TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise RuntimeError(
            f"irt_worker timed out after {timeout_sec:.2f}s"
        ) from exc

    if proc.returncode != 0:
        stderr_preview = stderr_bytes.decode("utf-8", errors="replace").strip()[:300]
        raise RuntimeError(
            f"irt_worker exited with code {proc.returncode}: {stderr_preview}"
        )

    parsed = json.loads(stdout_bytes.decode("utf-8"))
    if not isinstance(parsed, dict) or parsed.get("ok") is not True:
        err_msg = parsed.get("error") if isinstance(parsed, dict) else "malformed response"
        raise RuntimeError(f"irt_worker returned error payload: {err_msg}")

    raw_items = parsed.get("items")
    if not isinstance(raw_items, list):
        raise RuntimeError("irt_worker response missing 'items' list")

    results: List[IRTItemResult] = []
    for item in raw_items:
        results.append(
            IRTItemResult(
                question_id=int(item["question_id"]),
                discrimination=float(item["discrimination"]),
                difficulty=float(item["difficulty"]),
                ctt_difficulty=float(item["ctt_difficulty"]),
                interpretation={
                    "discrimination": str(item["discrimination_label"]),
                    "difficulty": str(item["difficulty_label"]),
                    "recommendation": str(item["recommendation"]),
                },
                correct_count=int(item.get("correct_count", 0)),
                total_responses=int(item.get("total_responses", 0)),
            )
        )
    return results


def _estimate_irt_python_sync(
    response_matrix: Sequence[Sequence[MatrixValue]],
) -> List[IRTItemResult]:
    """Fallback 2PL IRT estimation using ``TwoParameterLogisticIRT`` (lazy numpy/scipy)."""
    import numpy as np
    from app.core.irt_analysis import TwoParameterLogisticIRT

    n_students = len(response_matrix)
    if n_students == 0:
        return []
    n_items = len(response_matrix[0])
    if n_items == 0:
        return []

    matrix = np.full((n_students, n_items), np.nan, dtype=float)
    for i, row in enumerate(response_matrix):
        for j, value in enumerate(row):
            if value is not None:
                matrix[i, j] = float(value)

    irt = TwoParameterLogisticIRT()
    item_params = irt.estimate_item_parameters(matrix)

    results: List[IRTItemResult] = []
    for j in range(n_items):
        ip = item_params.get(j)
        if ip is None:
            continue
        interp = ip.interpretation
        results.append(
            IRTItemResult(
                question_id=int(ip.question_id),
                discrimination=float(ip.discrimination),
                difficulty=float(ip.difficulty),
                ctt_difficulty=float(ip.ctt_difficulty),
                interpretation={
                    "discrimination": str(interp["discrimination"]),
                    "difficulty": str(interp["difficulty"]),
                    "recommendation": str(interp["recommendation"]),
                },
                correct_count=int(ip.correct_count),
                total_responses=int(ip.total_responses),
            )
        )
    return results


async def estimate_irt_item_parameters(
    response_matrix: Sequence[Sequence[MatrixValue]],
) -> List[IRTItemResult]:
    """Estimate 2PL IRT item parameters without blocking the asyncio event loop.

    Uses the standalone Rust ``irt_worker`` subprocess by default and falls back
    transparently to ``TwoParameterLogisticIRT`` inside ``asyncio.to_thread``.
    """
    if not response_matrix or not response_matrix[0]:
        return []

    if is_irt_rust_enabled():
        worker_bin = resolve_irt_worker_binary()
        if worker_bin is None:
            logger.warning(
                "Rust irt_worker binary not found; falling back to Python IRT solver"
            )
        else:
            threads = _get_rust_threads()
            timeout_sec = _get_rust_timeout_sec()
            try:
                return await _estimate_irt_rust_subprocess(
                    worker_bin=worker_bin,
                    response_matrix=response_matrix,
                    threads=threads,
                    timeout_sec=timeout_sec,
                )
            except Exception as exc:
                logger.warning(
                    "Rust irt_worker failed (%s); falling back to Python IRT solver",
                    exc,
                )

    return await asyncio.to_thread(_estimate_irt_python_sync, response_matrix)
