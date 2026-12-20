"""Permanent regression guard for the MAN 1 Rokan Hulu UI design system in SIAB1."""

from __future__ import annotations

import importlib.util
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def _load_banned_identity_patterns() -> dict[str, re.Pattern[str]]:
    identity_path = Path(__file__).with_name("test_siab1_identity.py")
    spec = importlib.util.spec_from_file_location("_siab1_identity_mod", identity_path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.BANNED_IDENTITY_PATTERNS


BANNED_IDENTITY_PATTERNS = _load_banned_identity_patterns()
CSS_DIR = ROOT / "static/css"
TEMPLATES_DIR = ROOT / "templates"
TOKENS_CSS = CSS_DIR / "tokens.css"

CSS_COMMENT_RE = re.compile(r"/\*[\s\S]*?\*/")
BACKDROP_FILTER_RE = re.compile(r"(?:-webkit-)?backdrop-filter\s*:", re.IGNORECASE)
BOX_SHADOW_RE = re.compile(r"box-shadow\s*:\s*([^;{}]+)", re.IGNORECASE)
COLOR_MIX_RE = re.compile(r"\bcolor-mix\s*\(", re.IGNORECASE)
INFINITE_ANIM_RE = re.compile(
    r"animation(?:-iteration-count)?\s*:[^;{}]*\binfinite\b",
    re.IGNORECASE,
)
EXTERNAL_FONT_CDN_RE = re.compile(
    r"https?://(?:fonts\.googleapis\.com|fonts\.gstatic\.com|fonts\.bunny\.net|use\.typekit\.net|cdn\.jsdelivr\.net/npm/@fontsource)",
    re.IGNORECASE,
)
OSWALD_FONT_RE = re.compile(r"\boswald\b", re.IGNORECASE)
SIDE_TAB_BORDER_RE = re.compile(
    r"border-(?:left|inline-start)\s*:\s*(?:3|4)px\b",
    re.IGNORECASE,
)


def _all_css_files() -> list[Path]:
    files = sorted(CSS_DIR.rglob("*.css"))
    assert files, f"No CSS files found under {CSS_DIR}"
    return files


def _strip_comments(css: str) -> str:
    return CSS_COMMENT_RE.sub("", css)


def _iter_css_blocks(css: str) -> list[str]:
    return re.findall(r"\{([^{}]+)\}", css)


def test_css_has_zero_backdrop_filter() -> None:
    findings: list[str] = []
    for path in _all_css_files():
        text = _strip_comments(path.read_text(encoding="utf-8"))
        for match in BACKDROP_FILTER_RE.finditer(text):
            findings.append(f"{path.relative_to(ROOT)}: {match.group(0)}")
    assert findings == []


def test_css_has_zero_non_none_box_shadow() -> None:
    findings: list[str] = []
    for path in _all_css_files():
        text = _strip_comments(path.read_text(encoding="utf-8"))
        for match in BOX_SHADOW_RE.finditer(text):
            value = match.group(1).strip().lower()
            if value != "none":
                findings.append(f"{path.relative_to(ROOT)}: box-shadow: {value}")
    assert findings == []


def test_css_has_zero_color_mix() -> None:
    findings: list[str] = []
    for path in _all_css_files():
        text = _strip_comments(path.read_text(encoding="utf-8"))
        if COLOR_MIX_RE.search(text):
            findings.append(str(path.relative_to(ROOT)))
    assert findings == []


def test_css_has_zero_infinite_animations() -> None:
    findings: list[str] = []
    for path in _all_css_files():
        text = _strip_comments(path.read_text(encoding="utf-8"))
        for match in INFINITE_ANIM_RE.finditer(text):
            findings.append(f"{path.relative_to(ROOT)}: {match.group(0).strip()}")
    assert findings == []


def test_css_and_templates_have_zero_external_font_cdns_or_oswald() -> None:
    findings: list[str] = []
    for path in [*_all_css_files(), *sorted(TEMPLATES_DIR.rglob("*.html"))]:
        text = path.read_text(encoding="utf-8")
        if EXTERNAL_FONT_CDN_RE.search(text):
            findings.append(f"{path.relative_to(ROOT)}: external font CDN")
        if OSWALD_FONT_RE.search(text):
            findings.append(f"{path.relative_to(ROOT)}: legacy Oswald font reference")
    assert findings == []


def test_css_has_zero_side_tab_borders_on_rounded_boxes() -> None:
    findings: list[str] = []
    for path in _all_css_files():
        text = _strip_comments(path.read_text(encoding="utf-8"))
        for block in _iter_css_blocks(text):
            if "border-radius" in block and SIDE_TAB_BORDER_RE.search(block):
                findings.append(f"{path.relative_to(ROOT)}: side-tab border inside rounded rule")
            elif SIDE_TAB_BORDER_RE.search(block):
                findings.append(f"{path.relative_to(ROOT)}: side-tab border-left/inline-start 3px/4px")
    assert findings == []


def test_tokens_css_defines_light_default_dark_forest_and_webview_fallback() -> None:
    css = TOKENS_CSS.read_text(encoding="utf-8")
    assert "@layer reset, tokens, base, components, utilities;" in css
    assert "color-scheme: light;" in css
    assert "#F7F7F7" in css
    assert "#FFFFFF" in css
    assert "#17592F" in css
    assert "#0F1F10" in css
    assert "#162A17" in css
    assert "#6DC484" in css
    assert "@supports not (color: light-dark(#fff, #000))" in css
    assert ':root[data-theme="dark"]' in css
    assert ".icon-moon" in css
    assert ".icon-sun" in css
    assert ".school-logo-badge" in css


def test_student_exam_template_is_sterile_without_mascot() -> None:
    exam_html = (TEMPLATES_DIR / "student/exam.html").read_text(encoding="utf-8")
    assert "serindit" not in exam_html.lower()


def test_css_and_templates_have_zero_forbidden_identity_terms() -> None:
    findings: list[str] = []
    for path in [*_all_css_files(), *sorted(TEMPLATES_DIR.rglob("*.html"))]:
        source = path.read_text(encoding="utf-8", errors="replace")
        for label, pattern in BANNED_IDENTITY_PATTERNS.items():
            if pattern.search(source):
                findings.append(f"{path.relative_to(ROOT)}: {label}")
    assert findings == []
