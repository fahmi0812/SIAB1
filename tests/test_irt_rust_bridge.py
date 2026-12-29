"""Tests for the non-blocking Rust IRT worker bridge and automatic Python fallback."""

from __future__ import annotations

import asyncio
import importlib.util
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock

from app.core.irt_rust_bridge import (
    IRTItemResult,
    estimate_irt_item_parameters,
    resolve_irt_worker_binary,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
FIXTURE_500X50 = (
    REPO_ROOT.parent
    / "Experiment Rewrite Rust"
    / "fixtures"
    / "siab1"
    / "irt_matrix_500x50.json"
)
HAS_NUMPY_SCIPY = (
    importlib.util.find_spec("numpy") is not None
    and importlib.util.find_spec("scipy") is not None
)


def _synthetic_matrix() -> list[list[int | None]]:
    """Deterministic 12x5 response matrix covering edge cases (lt5, missing, easy, hard)."""
    matrix: list[list[int | None]] = []
    for i in range(12):
        ability_high = i >= 6
        matrix.append(
            [
                (1 if i % 2 == 0 else 0) if i < 3 else None,  # <5 valid responses
                1 if ability_high else 0,                      # high discrimination
                1,                                             # all correct
                0,                                             # all wrong
                1 if (i % 3 != 0) else 0,                      # mixed responses
            ]
        )
    return matrix


class TestIrtRustBridge(unittest.TestCase):
    def test_empty_matrix_returns_empty_list(self) -> None:
        self.assertEqual(asyncio.run(estimate_irt_item_parameters([])), [])
        self.assertEqual(asyncio.run(estimate_irt_item_parameters([[]])), [])

    def test_rust_fast_path_zero_numpy_import_and_valid_output(self) -> None:
        worker = resolve_irt_worker_binary()
        self.assertIsNotNone(worker, "Expected compiled irt_worker binary to exist")

        # Verify in a clean subprocess that Rust fast-path never imports numpy/scipy.
        probe_code = """
import asyncio
import json
import sys
from pathlib import Path
from app.core.irt_rust_bridge import estimate_irt_item_parameters

matrix = json.loads(sys.argv[1])
items = asyncio.run(estimate_irt_item_parameters(matrix))
payload = {
    "numpy_loaded": "numpy" in sys.modules,
    "scipy_loaded": "scipy" in sys.modules,
    "irt_analysis_loaded": "app.core.irt_analysis" in sys.modules,
    "count": len(items),
    "first_keys": sorted(items[0].interpretation.keys()) if items else [],
}
print(json.dumps(payload))
"""
        env = dict(os.environ)
        env["SIAB1_IRT_RUST_ENABLED"] = "true"
        env.pop("SIAB1_IRT_WORKER_BIN", None)
        env["PYTHONPATH"] = str(REPO_ROOT)

        proc = subprocess.run(
            [sys.executable, "-c", probe_code, json.dumps(_synthetic_matrix())],
            cwd=str(REPO_ROOT),
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        result = json.loads(proc.stdout.strip())
        self.assertFalse(result["numpy_loaded"])
        self.assertFalse(result["scipy_loaded"])
        self.assertFalse(result["irt_analysis_loaded"])
        self.assertEqual(result["count"], 5)
        self.assertEqual(
            result["first_keys"],
            ["difficulty", "discrimination", "recommendation"],
        )

        # Also validate in-process result contract on synthetic matrix.
        with mock.patch.dict(
            os.environ,
            {"SIAB1_IRT_RUST_ENABLED": "true"},
            clear=False,
        ):
            items = asyncio.run(estimate_irt_item_parameters(_synthetic_matrix()))

        self.assertEqual(len(items), 5)
        for idx, item in enumerate(items):
            self.assertIsInstance(item, IRTItemResult)
            self.assertEqual(item.question_id, idx)
            self.assertGreaterEqual(item.discrimination, 0.1)
            self.assertLessEqual(item.discrimination, 3.0)
            self.assertGreaterEqual(item.difficulty, -4.0)
            self.assertLessEqual(item.difficulty, 4.0)
            self.assertGreaterEqual(item.ctt_difficulty, 0.0)
            self.assertLessEqual(item.ctt_difficulty, 1.0)
            self.assertEqual(
                set(item.interpretation.keys()),
                {"discrimination", "difficulty", "recommendation"},
            )

        # Item 0 has <5 valid responses -> default (1.0, 0.0).
        self.assertEqual(items[0].discrimination, 1.0)
        self.assertEqual(items[0].difficulty, 0.0)
        # Item 2 is all-correct -> Very Easy.
        self.assertEqual(items[2].interpretation["difficulty"], "Very Easy")
        # Item 3 is all-wrong -> Very Difficult.
        self.assertEqual(items[3].interpretation["difficulty"], "Very Difficult")

        # If 500x50 fixture is available, validate Rust fast-path in a clean subprocess too.
        if FIXTURE_500X50.exists():
            fixture_probe = """
import asyncio
import json
import sys
from pathlib import Path
from app.core.irt_rust_bridge import estimate_irt_item_parameters

data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
items = asyncio.run(estimate_irt_item_parameters(data["response_matrix"]))
print(json.dumps({
    "numpy_loaded": "numpy" in sys.modules,
    "scipy_loaded": "scipy" in sys.modules,
    "count": len(items),
}))
"""
            fixture_proc = subprocess.run(
                [sys.executable, "-c", fixture_probe, str(FIXTURE_500X50)],
                cwd=str(REPO_ROOT),
                env=env,
                capture_output=True,
                text=True,
                check=True,
            )
            fixture_res = json.loads(fixture_proc.stdout.strip())
            self.assertFalse(fixture_res["numpy_loaded"])
            self.assertFalse(fixture_res["scipy_loaded"])
            self.assertEqual(fixture_res["count"], 50)

    def test_python_fallback_via_env_toggle_and_parity_500x50(self) -> None:
        if not HAS_NUMPY_SCIPY:
            self.skipTest("numpy/scipy not installed in this Python interpreter")

        matrix = _synthetic_matrix()
        to_thread_calls: list[object] = []
        real_to_thread = asyncio.to_thread

        async def spy_to_thread(func, /, *args, **kwargs):
            to_thread_calls.append(func)
            return await real_to_thread(func, *args, **kwargs)

        with (
            mock.patch.dict(
                os.environ,
                {"SIAB1_IRT_RUST_ENABLED": "false"},
                clear=False,
            ),
            mock.patch("asyncio.to_thread", side_effect=spy_to_thread),
        ):
            py_items = asyncio.run(estimate_irt_item_parameters(matrix))

        self.assertEqual(len(to_thread_calls), 1)
        self.assertEqual(len(py_items), 5)

        if FIXTURE_500X50.exists():
            fixture_matrix = json.loads(FIXTURE_500X50.read_text(encoding="utf-8"))[
                "response_matrix"
            ]
            with mock.patch.dict(
                os.environ,
                {"SIAB1_IRT_RUST_ENABLED": "true"},
                clear=False,
            ):
                os.environ.pop("SIAB1_IRT_WORKER_BIN", None)
                rust_items = asyncio.run(estimate_irt_item_parameters(fixture_matrix))

            with mock.patch.dict(
                os.environ,
                {"SIAB1_IRT_RUST_ENABLED": "false"},
                clear=False,
            ):
                python_items = asyncio.run(estimate_irt_item_parameters(fixture_matrix))

            self.assertEqual(len(rust_items), len(python_items))
            max_diff_a = max(
                abs(r.discrimination - p.discrimination)
                for r, p in zip(rust_items, python_items)
            )
            max_diff_b = max(
                abs(r.difficulty - p.difficulty)
                for r, p in zip(rust_items, python_items)
            )
            max_diff_ctt = max(
                abs(r.ctt_difficulty - p.ctt_difficulty)
                for r, p in zip(rust_items, python_items)
            )
            self.assertEqual(max_diff_a, 0.0)
            self.assertEqual(max_diff_b, 0.0)
            self.assertEqual(max_diff_ctt, 0.0)
            for r, p in zip(rust_items, python_items):
                self.assertEqual(r.question_id, p.question_id)
                self.assertEqual(r.interpretation, p.interpretation)

    def test_automatic_fallback_when_worker_binary_missing(self) -> None:
        matrix = _synthetic_matrix()
        env_patch = {
            "SIAB1_IRT_RUST_ENABLED": "true",
            "SIAB1_IRT_WORKER_BIN": "/nonexistent/irt_worker",
        }

        if HAS_NUMPY_SCIPY:
            with (
                mock.patch.dict(os.environ, env_patch, clear=False),
                self.assertLogs("app.core.irt_rust_bridge", level="WARNING") as logs,
            ):
                items = asyncio.run(estimate_irt_item_parameters(matrix))

            self.assertEqual(len(items), 5)
            self.assertTrue(
                any("falling back" in msg.lower() for msg in logs.output),
                f"Expected fallback warning log, got: {logs.output}",
            )
        else:
            sentinel = [
                IRTItemResult(
                    question_id=0,
                    discrimination=1.0,
                    difficulty=0.0,
                    ctt_difficulty=0.5,
                    interpretation={
                        "discrimination": "Good - Clear differentiation",
                        "difficulty": "Moderate",
                        "recommendation": "KEEP: Item performs well.",
                    },
                )
            ]
            with (
                mock.patch.dict(os.environ, env_patch, clear=False),
                mock.patch(
                    "app.core.irt_rust_bridge._estimate_irt_python_sync",
                    return_value=sentinel,
                ) as fallback_mock,
                self.assertLogs("app.core.irt_rust_bridge", level="WARNING") as logs,
            ):
                items = asyncio.run(estimate_irt_item_parameters(matrix))

            fallback_mock.assert_called_once()
            self.assertEqual(items, sentinel)
            self.assertTrue(any("falling back" in msg.lower() for msg in logs.output))


if __name__ == "__main__":
    unittest.main()
