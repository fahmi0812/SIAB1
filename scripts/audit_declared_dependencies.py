#!/usr/bin/env python3
"""Audit declared requirement files and honor the vulnerability acceptlist."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

from check_security import (
    DEFAULT_ACCEPTLIST_PATH,
    PIP_AUDIT_SCAN_TIMEOUT,
    _load_acceptlist,
    _match_accept_entry,
)


def _audit_requirement_file(requirements_path: str) -> dict:
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "pip_audit",
            "--requirement",
            requirements_path,
            "--format",
            "json",
        ],
        check=False,
        capture_output=True,
        text=True,
        timeout=PIP_AUDIT_SCAN_TIMEOUT,
    )
    if result.returncode not in (0, 1):
        sys.stderr.write(result.stderr or result.stdout)
        raise RuntimeError(f"pip-audit failed for {requirements_path}")
    if not result.stdout.strip():
        sys.stderr.write(result.stderr)
        raise RuntimeError(f"pip-audit produced no JSON for {requirements_path}")
    try:
        payload = json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        sys.stderr.write(result.stdout)
        sys.stderr.write(result.stderr)
        raise RuntimeError(f"pip-audit JSON parse failed for {requirements_path}") from exc
    if not isinstance(payload, dict):
        raise RuntimeError(f"pip-audit JSON was not an object for {requirements_path}")
    return payload


def _finding_ids(issue: dict) -> list[str]:
    ids = [str(issue.get("id") or "").strip()]
    aliases = issue.get("aliases") or []
    if isinstance(aliases, list):
        ids.extend(str(alias).strip() for alias in aliases)
    return [item for item in ids if item]


def _evaluate_payload(
    payload: dict,
    accept_entries: list[dict],
    requirements_path: str,
) -> int:
    actionable = 0
    accepted = 0
    print(f"Auditing {requirements_path}")
    for dep in payload.get("dependencies", []):
        if not isinstance(dep, dict):
            continue
        package_name = str(dep.get("name") or "unknown")
        package_version = str(dep.get("version") or "unknown")
        for issue in dep.get("vulns") or []:
            if not isinstance(issue, dict):
                continue
            accept_entry = None
            matched_id = str(issue.get("id") or "N/A")
            for vuln_id in _finding_ids(issue):
                accept_entry = _match_accept_entry(accept_entries, package_name, vuln_id)
                if accept_entry is not None:
                    matched_id = vuln_id
                    break
            if accept_entry is None:
                actionable += 1
                print(
                    f"UNACCEPTED {package_name} {package_version} {matched_id}",
                    file=sys.stderr,
                )
                continue
            accepted += 1
            until = str(accept_entry.get("until") or "no-expiry")
            reason = str(accept_entry.get("reason") or "No reason note")
            mitigation = str(accept_entry.get("mitigation") or "No mitigation note")
            print(
                f"ACCEPTED {package_name} {package_version} {matched_id} "
                f"until {until}"
            )
            print(f"  Reason: {reason}")
            print(f"  Mitigation: {mitigation}")
    if actionable:
        print(
            f"{requirements_path}: {actionable} unaccepted finding(s), "
            f"{accepted} accepted",
            file=sys.stderr,
        )
        return 1
    print(f"{requirements_path}: no unaccepted findings ({accepted} accepted)")
    return 0


def main(argv: list[str]) -> int:
    requirement_files = argv[1:]
    if not requirement_files:
        print(
            "usage: audit_declared_dependencies.py REQUIREMENTS [REQUIREMENTS ...]",
            file=sys.stderr,
        )
        return 2

    acceptlist_path = os.getenv("SECURITY_ACCEPTLIST_FILE", DEFAULT_ACCEPTLIST_PATH).strip()
    accept_entries = _load_acceptlist(acceptlist_path)
    status = 0
    for requirements_path in requirement_files:
        if not Path(requirements_path).is_file():
            print(f"missing requirements file: {requirements_path}", file=sys.stderr)
            return 2
        try:
            payload = _audit_requirement_file(requirements_path)
        except (RuntimeError, subprocess.TimeoutExpired) as exc:
            print(str(exc), file=sys.stderr)
            return 1
        status = max(status, _evaluate_payload(payload, accept_entries, requirements_path))
    return status


if __name__ == "__main__":
    sys.exit(main(sys.argv))
