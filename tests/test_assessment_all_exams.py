from copy import deepcopy
from io import BytesIO
from pathlib import Path
import re

from docx import Document
from fastapi import HTTPException
import pytest
import yaml

from app.api.analytics import _validate_assessment_scope_for_exam
from app.core.assessment_docx_generator import (
    PAN_TEMPLATE_PATH,
    PAP_TEMPLATE_PATH,
    generate_assessment_docx,
)
from tests.test_assessment_docx_generator import (
    UNRESOLVED_PATTERN,
    _build_payload,
    _collect_doc_text,
)


ROOT = Path(__file__).resolve().parents[1]


def test_assessment_templates_exist_in_permanent_app_assets() -> None:
    assert PAN_TEMPLATE_PATH.exists()
    assert PAP_TEMPLATE_PATH.exists()
    assert PAN_TEMPLATE_PATH.parent == ROOT / "app" / "assets" / "assessment_templates"
    assert PAP_TEMPLATE_PATH.parent == ROOT / "app" / "assets" / "assessment_templates"


@pytest.mark.parametrize("is_uam_exam", [False, True])
def test_validate_assessment_scope_allows_combined_classes_for_all_exams(
    is_uam_exam: bool,
) -> None:
    _validate_assessment_scope_for_exam(
        is_uam_exam=is_uam_exam,
        class_scope=["X A", "X B"],
    )
    _validate_assessment_scope_for_exam(
        is_uam_exam=is_uam_exam,
        class_scope=["X A"],
    )


def test_validate_assessment_scope_rejects_empty_scope() -> None:
    with pytest.raises(HTTPException) as exc_info:
        _validate_assessment_scope_for_exam(is_uam_exam=True, class_scope=[])
    assert exc_info.value.status_code == 400


@pytest.mark.parametrize(
    "exam_title,subject,classes",
    [
        ("Penilaian Tengah Semester Matematika", "Matematika", ["X A", "X B"]),
        ("Ujian Akhir Madrasah Fiqih", "Fiqih", ["XII A", "XII B"]),
    ],
)
@pytest.mark.parametrize("model", ["pan", "pap"])
def test_generate_assessment_docx_for_non_uam_and_uam_exams(
    model: str,
    exam_title: str,
    subject: str,
    classes: list[str],
) -> None:
    payload = deepcopy(_build_payload(participant_count=12))
    payload["exam"]["title"] = exam_title
    payload["exam"]["subject"] = subject
    payload["class_name"] = f"Gabungan Kelas: {', '.join(classes)}"
    for idx, participant in enumerate(payload["participants"]):
        participant["student_class"] = classes[idx % len(classes)]

    output_bytes = generate_assessment_docx(model, payload)
    assert output_bytes.startswith(b"PK\x03\x04")

    output_doc = Document(BytesIO(output_bytes))
    output_text = _collect_doc_text(output_doc)
    assert not UNRESOLVED_PATTERN.search(output_text)
    assert exam_title in output_text
    for cls in classes:
        assert cls in output_text


def test_exam_analytics_template_allows_combined_classes_for_all_exams() -> None:
    html = (ROOT / "templates" / "admin" / "exam-analytics.html").read_text(
        encoding="utf-8"
    )
    assert "Gabungan kelas hanya tersedia untuk Ujian Akhir Madrasah" not in html
    assert "Khusus UAM" not in html
    assert "Gabungan kelas hanya untuk Ujian Akhir Madrasah" not in html
    assert "untuk semua jenis ujian" in html


def test_nginx_routes_heavy_exports_to_control_backend_and_compose_isolates_planes() -> None:
    nginx_conf = (ROOT / "docker" / "nginx.production.conf").read_text(encoding="utf-8")

    export_match = re.search(
        r"location ~ \^/api/exams/\[0-9\]\+/\(([^)]+)\)\$\s*\{([\s\S]*?)\n        \}",
        nginx_conf,
    )
    assert export_match is not None
    paths_group = export_match.group(1)
    export_block = export_match.group(2)
    for expected_path in (
        "results/pdf",
        "analytics/pdf",
        "participation-summary/export",
        "sessions/[0-9]+/certificate",
    ):
        assert expected_path in paths_group
    assert "proxy_pass http://fastapi_control_backend;" in export_block
    assert "fastapi_backend;" not in export_block

    control_match = re.search(
        r"location ~ \^/api/\(([^)]+)\)\s*\{([\s\S]*?)\n        \}",
        nginx_conf,
    )
    assert control_match is not None
    assert "v1/backup" in control_match.group(1)
    assert "proxy_pass http://fastapi_control_backend;" in control_match.group(2)

    compose = yaml.safe_load(
        (ROOT / "docker-compose.production.yml").read_text(encoding="utf-8")
    )
    for replica in ("api", "api2", "api3", "api4", "api5", "api6", "api7", "api8"):
        env = set(compose["services"][replica]["environment"])
        assert "EXAM_PEAK_MODE=${EXAM_PEAK_MODE:-true}" in env
        assert "HEAVY_EXPORT_ENABLED=${HEAVY_EXPORT_ENABLED:-false}" in env

    for control in ("api_admin", "api_admin2"):
        command = compose["services"][control]["command"]
        assert "HEAVY_EXPORT_ENABLED=true" in command
        assert "EXAM_PEAK_MODE=false" in command
