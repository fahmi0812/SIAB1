from __future__ import annotations

import json
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
API_BUNDLE = ROOT / "static/js/api.js"
EXAM_NAV = ROOT / "static/js/exam/navigation.js"
EXAM_TEMPLATE = ROOT / "templates/student/exam.html"
SW_FILE = ROOT / "static/sw.js"


def _run_api_node_script(script_body: str) -> dict:
    harness = f"""
const fs = require('fs');
const vm = require('vm');

const bundleCode = fs.readFileSync({json.dumps(str(API_BUNDLE))}, 'utf8');

const storageMap = new Map([['access_token', 'test-token']]);
const localStorageMock = {{
    getItem(key) {{ return storageMap.has(key) ? storageMap.get(key) : null; }},
    setItem(key, val) {{ storageMap.set(String(key), String(val)); }},
    removeItem(key) {{ storageMap.delete(String(key)); }},
}};

const windowMock = {{
    location: {{
        origin: 'https://exam.local',
        pathname: '/student/exam.html',
        search: '',
        href: 'https://exam.local/student/exam.html',
    }},
}};

const documentMock = {{
    readyState: 'complete',
    body: null,
    head: {{ appendChild() {{}} }},
    createElement() {{ return {{}}; }},
    addEventListener() {{}},
    getElementById() {{ return null; }},
    querySelector() {{ return null; }},
}};

const consoleMock = {{
    log() {{}},
    debug() {{}},
    info() {{}},
    warn() {{}},
    dir() {{}},
    time() {{}},
    timeEnd() {{}},
    table() {{}},
    group() {{}},
    groupEnd() {{}},
    error() {{}},
}};

let fetchImpl = async () => {{
    throw new Error('fetch not mocked');
}};

const sandbox = {{
    window: windowMock,
    localStorage: localStorageMock,
    document: documentMock,
    console: consoleMock,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    Promise,
    Error,
    SyntaxError,
    TypeError,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    Date,
    fetch: (...args) => fetchImpl(...args),
}};
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(bundleCode, sandbox);

const api = sandbox.window.api;
const ApiClient = vm.runInContext('ApiClient', sandbox);

function setFetchMock(fn) {{
    fetchImpl = fn;
}}

(async () => {{
{script_body}
}})().then((result) => {{
    process.stdout.write(JSON.stringify({{ ok: true, result }}));
}}).catch((err) => {{
    process.stdout.write(JSON.stringify({{
        ok: false,
        error: {{
            name: err && err.name ? err.name : 'Error',
            message: err && err.message ? err.message : String(err),
        }},
    }}));
    process.exitCode = 1;
}});
"""
    proc = subprocess.run(
        ["node", "-e", harness],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert proc.returncode == 0, f"node failed: stdout={proc.stdout} stderr={proc.stderr}"
    payload = json.loads(proc.stdout)
    assert payload["ok"] is True, payload
    return payload["result"]


def test_submit_exam_retries_503_502_html_504_and_succeeds() -> None:
    result = _run_api_node_script(
        """
        ApiClient.BASE_DELAY_MS = 10;
        let calls = 0;
        const retryEvents = [];
        const syntaxErrors = [];

        const responses = [
            {
                ok: false,
                status: 503,
                async json() { return { detail: 'Backend sibuk' }; },
            },
            {
                ok: false,
                status: 502,
                async json() {
                    const html = '<html>Bad Gateway</html>';
                    return JSON.parse(html);
                },
            },
            {
                ok: false,
                status: 504,
                async json() {
                    throw new SyntaxError('Unexpected token < in JSON');
                },
            },
            {
                ok: true,
                status: 200,
                async json() { return { status: 'submitted', score: 95 }; },
            },
        ];

        setFetchMock(async () => {
            const resp = responses[calls];
            calls += 1;
            return resp;
        });

        let responseBody = null;
        try {
            responseBody = await api.submitExam(99, {
                onRetry(info) {
                    retryEvents.push(info);
                },
            });
        } catch (err) {
            if (err instanceof SyntaxError) {
                syntaxErrors.push(err.message);
            }
            throw err;
        }

        return { calls, retryEvents, responseBody, syntaxErrors };
        """
    )

    assert result["calls"] == 4
    assert result["responseBody"] == {"status": "submitted", "score": 95}
    assert result["syntaxErrors"] == []
    assert len(result["retryEvents"]) == 3
    assert [ev["attempt"] for ev in result["retryEvents"]] == [1, 2, 3]
    assert [ev["maxRetries"] for ev in result["retryEvents"]] == [4, 4, 4]
    assert [ev["status"] for ev in result["retryEvents"]] == [503, 502, 504]


def test_submit_exam_does_not_retry_400() -> None:
    result = _run_api_node_script(
        """
        ApiClient.BASE_DELAY_MS = 10;
        let calls = 0;
        const retryEvents = [];

        setFetchMock(async () => {
            calls += 1;
            return {
                ok: false,
                status: 400,
                async json() { return { detail: 'Sesi ujian sudah berakhir' }; },
            };
        });

        let caughtMessage = null;
        try {
            await api.submitExam(99, {
                onRetry(info) { retryEvents.push(info); },
            });
        } catch (err) {
            caughtMessage = err.message;
        }

        return { calls, retryEvents, caughtMessage };
        """
    )

    assert result["calls"] == 1
    assert result["retryEvents"] == []
    assert result["caughtMessage"] == "Sesi ujian sudah berakhir"


def test_generic_request_without_retry_statuses_does_not_retry_503() -> None:
    result = _run_api_node_script(
        """
        ApiClient.BASE_DELAY_MS = 10;
        let calls = 0;

        setFetchMock(async () => {
            calls += 1;
            return {
                ok: false,
                status: 503,
                async json() { return { detail: 'Service Unavailable' }; },
            };
        });

        let caughtMessage = null;
        try {
            await api.request('POST', '/other', {});
        } catch (err) {
            caughtMessage = err.message;
        }

        return { calls, caughtMessage };
        """
    )

    assert result["calls"] == 1
    assert result["caughtMessage"] == "Service Unavailable"


def test_submit_cache_buster_and_navigation_retry_wiring() -> None:
    exam_html = EXAM_TEMPLATE.read_text(encoding="utf-8")
    sw_js = SW_FILE.read_text(encoding="utf-8")
    nav_js = EXAM_NAV.read_text(encoding="utf-8")

    assert '<script src="/static/js/auth.js?v=20261127-ui6"></script>' in exam_html
    assert '<script src="/static/js/api.js?v=20261127-submit1"></script>' in exam_html
    assert '<script src="/static/js/exam-system.js?v=20261201-shield2"></script>' in exam_html

    assert "const CACHE_NAME = 'exam-system-v20261201-shield2';" in sw_js
    assert "'/static/js/api.js?v=20261127-submit1'" in sw_js
    assert "'/static/js/exam-system.js?v=20261201-shield2'" in sw_js

    assert "onRetry:" in nav_js
    assert "showNotification(" in nav_js
    assert "this.submitInProgress = false;" in nav_js
    assert "} finally {\n            this.submitInProgress = false;" not in nav_js
