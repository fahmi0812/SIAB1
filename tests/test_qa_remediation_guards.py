"""Permanent regression guards for SIAB1 QA remediation (P0, P1, P2)."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
from starlette.requests import Request

from app.main import _render_not_found


ROOT = Path(__file__).resolve().parents[1]


def _make_request(path: str, accept: str = "*/*") -> Request:
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("utf-8"),
        "query_string": b"",
        "headers": [(b"accept", accept.encode("utf-8"))],
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8000),
    }
    return Request(scope)


def _extract_show_notification_source(source: str) -> str:
    match = re.search(
        r"function\s+showNotification\s*\([^)]*\)\s*\{[\s\S]*?\n\}",
        source,
    )
    assert match, "showNotification function not found"
    return match.group(0)


def test_start_modal_css_supports_small_viewport_scrolling() -> None:
    css = (ROOT / "static/css/student.css").read_text(encoding="utf-8")

    assert "dialog.student-dialog:not([open])" in css
    assert "max-height: calc(100dvh - 24px);" in css

    body_match = re.search(r"\.student-dialog-body\s*\{([^}]*)\}", css)
    assert body_match, ".student-dialog-body rule missing"
    body_block = body_match.group(1)
    assert "overflow-y: auto" in body_block
    assert "min-height: 0" in body_block

    header_match = re.search(r"\.student-dialog-header\s*\{([^}]*)\}", css)
    footer_match = re.search(r"\.student-dialog-footer\s*\{([^}]*)\}", css)
    assert header_match and "flex-shrink: 0" in header_match.group(1)
    assert footer_match and "flex-shrink: 0" in footer_match.group(1)


@pytest.mark.parametrize(
    "relative_path",
    [
        "static/js/exam/core.js",
        "static/js/exam-system.js",
    ],
)
def test_exam_toast_is_opaque_flat_accessible_and_below_topbar(relative_path: str) -> None:
    source = (ROOT / relative_path).read_text(encoding="utf-8")
    fn_src = _extract_show_notification_source(source)

    assert 'aria-label="Tutup notifikasi"' in fn_src
    assert "box-shadow" not in fn_src.lower()
    assert "calc(env(safe-area-inset-top, 0px) + 76px)" in fn_src
    assert "getBoundingClientRect().bottom + 12" in fn_src
    assert "min-width: 44px" in fn_src
    assert "min-height: 44px" in fn_src
    assert "--status-alpa-bg" in fn_src
    assert "setAttribute('role'" in fn_src
    assert "setAttribute('aria-live'" in fn_src


@pytest.mark.parametrize(
    "relative_path",
    [
        "static/js/exam/navigation.js",
        "static/js/exam-system.js",
    ],
)
def test_option_item_semantics_keyboard_img_guard_and_result_storage(relative_path: str) -> None:
    source = (ROOT / relative_path).read_text(encoding="utf-8")

    assert 'role="radiogroup"' in source
    assert 'role="radio"' in source
    assert 'role="checkbox"' in source
    assert "handleOptionKeydown(" in source
    assert "tagName.toLowerCase() === 'img'" in source
    assert "sessionStorage.setItem('exam_result'" in source


def test_404_template_and_content_negotiation() -> None:
    template_path = ROOT / "templates/404.html"
    assert template_path.is_file(), "SIAB1/templates/404.html must exist"
    html_src = template_path.read_text(encoding="utf-8")
    assert "404" in html_src
    assert "/static/css/tokens.css" in html_src
    assert "/static/css/siab1-core.css" in html_src
    assert "prefers-color-scheme: dark" in html_src
    assert "Kembali ke Dashboard" in html_src

    # Browser HTML request under /student -> branded 404 HTML pointing to student dashboard
    student_html_resp = _render_not_found(
        _make_request("/student/tidak-ada", accept="text/html,application/xhtml+xml")
    )
    assert student_html_resp.status_code == 404
    assert "text/html" in student_html_resp.media_type
    student_body = student_html_resp.body.decode("utf-8")
    assert "Halaman Tidak Ditemukan" in student_body
    assert "/student/dashboard.html" in student_body

    # Browser HTML request under /admin -> branded 404 HTML pointing to admin dashboard
    admin_html_resp = _render_not_found(
        _make_request("/admin/tidak-ada", accept="text/html")
    )
    assert admin_html_resp.status_code == 404
    assert "text/html" in admin_html_resp.media_type
    assert "/admin/dashboard.html" in admin_html_resp.body.decode("utf-8")

    # API path even with text/html Accept -> always JSON 404
    api_resp = _render_not_found(
        _make_request("/api/v1/missing", accept="text/html"),
        detail="Resource tidak ditemukan",
    )
    assert api_resp.status_code == 404
    assert api_resp.media_type == "application/json"
    assert json.loads(api_resp.body.decode("utf-8")) == {"detail": "Resource tidak ditemukan"}

    # Non-HTML / TestClient default Accept: */* -> JSON 404
    client_resp = _render_not_found(_make_request("/student/tidak-ada", accept="*/*"))
    assert client_resp.status_code == 404
    assert client_resp.media_type == "application/json"
    assert json.loads(client_resp.body.decode("utf-8")) == {"detail": "Halaman tidak ditemukan"}


@pytest.mark.parametrize(
    "relative_template",
    [
        "templates/admin/monitoring.html",
        "templates/admin/grading.html",
        "templates/admin/users.html",
        "templates/admin/exams.html",
        "templates/admin/exam-analytics.html",
        "templates/admin/exam-templates.html",
        "templates/admin/settings.html",
    ],
)
def test_admin_filter_selects_have_accessible_names(relative_template: str) -> None:
    html = (ROOT / relative_template).read_text(encoding="utf-8")
    label_fors = set(re.findall(r'<label[^>]*\bfor=["\']([^"\']+)["\']', html, re.IGNORECASE))
    select_tags = re.findall(r"<select\b[^>]*>", html, re.IGNORECASE | re.DOTALL)
    assert select_tags, f"Expected at least one <select> in {relative_template}"

    missing: list[str] = []
    for tag in select_tags:
        has_aria = bool(re.search(r'\baria-label(?:ledby)?=["\'][^"\']+["\']', tag, re.IGNORECASE))
        id_match = re.search(r'\bid=["\']([^"\']+)["\']', tag, re.IGNORECASE)
        has_label = bool(id_match and id_match.group(1) in label_fors)
        if not (has_aria or has_label):
            missing.append(tag.strip())

    assert missing == [], f"Unlabeled <select> in {relative_template}: {missing}"


@pytest.mark.parametrize(
    "relative_path",
    [
        "static/js/api/modules/00-runtime-core.js",
        "static/js/api.js",
    ],
)
def test_api_client_routes_http_4xx_to_debug_not_console_error(relative_path: str) -> None:
    source = (ROOT / relative_path).read_text(encoding="utf-8")

    assert "response.status >= 400 && response.status < 500" in source
    assert "apiDebug('API Client Error (4xx):'" in source
    assert "lastError?.isHttpError && lastError.status >= 400 && lastError.status < 500" in source
    assert "apiDebug('API Client Error (4xx) after retries:'" in source


@pytest.mark.parametrize(
    "relative_template",
    [
        "templates/student/index.html",
        "templates/student/dashboard.html",
        "templates/student/exam.html",
        "templates/student/result.html",
        "templates/admin/layout.html",
        "templates/admin/index.html",
        "templates/seb/landing.html",
        "templates/seb/downloads.html",
        "templates/404.html",
    ],
)
def test_theme_init_scripts_respect_prefers_color_scheme_dark_fallback(relative_template: str) -> None:
    html = (ROOT / relative_template).read_text(encoding="utf-8")
    assert "localStorage.getItem('siab1_theme')" in html
    assert "(prefers-color-scheme: dark)" in html
    assert "!savedTheme && prefersDark" in html


def test_submit_modal_320px_layout_and_image_zoom_backdrop() -> None:
    css = (ROOT / "static/css/exam.css").read_text(encoding="utf-8")
    exam_html = (ROOT / "templates/student/exam.html").read_text(encoding="utf-8")

    assert 'class="submit-modal-body"' in exam_html
    assert "#submit-modal .modal" in css
    assert "max-height: calc(100dvh - 24px);" in css
    assert "flex-direction: column;" in css
    assert "#submit-modal .submit-modal-body" in css
    assert "overflow-y: auto;" in css
    assert "grid-template-columns: repeat(3, 1fr);" in css
    assert "rgba(10, 18, 12, 0.98)" in css
    assert "z-index: 10050;" in css


def test_admin_login_checkbox_is_24px_and_settings_timezone_is_labeled() -> None:
    login_css = (ROOT / "static/css/admin-login.css").read_text(encoding="utf-8")
    checkbox_block = re.search(
        r'\.remember-me\s+input\[type="checkbox"\]\s*\{([^}]*)\}',
        login_css,
    )
    assert checkbox_block, "Admin login checkbox rule missing"
    block = checkbox_block.group(1)
    assert "width: 24px;" in block
    assert "height: 24px;" in block
    assert "flex-shrink: 0;" in block

    settings_html = (ROOT / "templates/admin/settings.html").read_text(encoding="utf-8")
    assert 'for="timezone"' in settings_html
    assert 'id="timezone" aria-label="Zona waktu"' in settings_html


def test_dashboard_error_toast_is_opaque_and_positioned_below_header() -> None:
    student_css = (ROOT / "static/css/student.css").read_text(encoding="utf-8")
    danger_match = re.search(
        r"\.alert-danger,\s*\.alert-error\s*\{([^}]*)\}",
        student_css,
    )
    assert danger_match, ".alert-danger rule missing in student.css"
    danger_block = danger_match.group(1)
    assert "--status-alpa-bg" in danger_block
    assert "--status-alpa-ink" in danger_block
    assert "--bg-danger-tint" not in danger_block

    dashboard_html = (ROOT / "templates/student/dashboard.html").read_text(encoding="utf-8")
    assert "document.querySelector('.student-header')" in dashboard_html
    assert "headerRect.bottom + 12" in dashboard_html


def test_404_uses_inline_svg_home_icon_and_period_punctuation() -> None:
    html_404 = (ROOT / "templates/404.html").read_text(encoding="utf-8")
    assert "fa-home" not in html_404
    assert "<svg" in html_404
    student_html_resp = _render_not_found(
        _make_request("/student/tidak-ada", accept="text/html,application/xhtml+xml")
    )
    body = student_html_resp.body.decode("utf-8")
    assert "Halaman tidak ditemukan." in body
    icons_css = (ROOT / "static/css/icons.css").read_text(encoding="utf-8")
    assert ".fa-home, .fa-house" in icons_css
