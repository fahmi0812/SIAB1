from __future__ import annotations

import json
import subprocess
from pathlib import Path

from app.core import runtime_policy
from app.core.violation_metadata import (
    VIOLATION_EXPLANATIONS,
    VIOLATION_TYPE_ALIASES,
    VIOLATION_TYPE_METADATA,
    canonical_violation_event_type,
    canonical_violation_key,
    get_violation_explanation,
    get_violation_metadata,
)

ROOT = Path(__file__).resolve().parent.parent
EXAM_BUNDLE = ROOT / "static/js/exam-system.js"


def test_split_screen_registered_as_critical_violation_metadata() -> None:
    meta = VIOLATION_TYPE_METADATA["split_screen"]
    assert meta["label"] == "Layar Belah (Split-Screen)"
    assert meta["severity"] == "critical"
    assert meta["category"] == "mobile"
    assert "split-screen" in meta["description"].lower()

    explanation = VIOLATION_EXPLANATIONS["split_screen"]
    assert explanation["simple"]
    assert explanation["why"]
    assert explanation["analogy"]
    assert isinstance(explanation["guide"], list) and len(explanation["guide"]) >= 2

    assert VIOLATION_TYPE_ALIASES["multi_window"] == "split_screen"
    assert canonical_violation_key("multi_window") == "split_screen"
    assert canonical_violation_key("violation_split_screen") == "split_screen"
    assert canonical_violation_event_type("multi_window") == "violation_split_screen"

    resolved_meta = get_violation_metadata("split_screen")
    assert resolved_meta["key"] == "split_screen"
    assert resolved_meta["severity"] == "critical"
    assert get_violation_explanation("multi_window") == explanation


def test_split_screen_and_overlay_app_never_suppressed_in_degraded_modes() -> None:
    assert "violation_split_screen" in runtime_policy.CRITICAL_VIOLATION_TYPES
    assert "violation_overlay_app" in runtime_policy.CRITICAL_VIOLATION_TYPES
    assert "violation_split_screen" not in runtime_policy.NON_CRITICAL_DEGRADED_VIOLATION_TYPES
    assert "violation_overlay_app" not in runtime_policy.NON_CRITICAL_DEGRADED_VIOLATION_TYPES

    for mode in ("busy", "degraded", "maintenance"):
        policy = runtime_policy.build_mobile_runtime_policy(
            mode,
            internal_policy={"resource_mode": "extreme", "degrade_mode": True},
        )
        assert "violation_split_screen" in policy["critical_violation_types"]
        assert "violation_overlay_app" in policy["critical_violation_types"]
        assert "violation_split_screen" not in policy["disabled_violation_types"]
        assert "violation_overlay_app" not in policy["disabled_violation_types"]
        assert not runtime_policy.is_violation_disabled_by_mobile_policy(
            "violation_split_screen", policy
        )
        assert not runtime_policy.is_violation_disabled_by_mobile_policy(
            "split_screen", policy
        )
        assert not runtime_policy.is_violation_disabled_by_mobile_policy(
            "violation_overlay_app", policy
        )
        assert not runtime_policy.is_violation_disabled_by_mobile_policy(
            "overlay_app", policy
        )


def _run_exam_system_node_script(script_body: str) -> dict:
    harness = f"""
const fs = require('fs');
const vm = require('vm');

const bundleCode = fs.readFileSync({json.dumps(str(EXAM_BUNDLE))}, 'utf8');

function makeElement(tagName) {{
    const el = {{
        tagName: String(tagName || 'DIV').toUpperCase(),
        id: '',
        className: '',
        textContent: '',
        innerHTML: '',
        style: {{
            _cssText: '',
            display: '',
            get cssText() {{ return this._cssText; }},
            set cssText(v) {{
                this._cssText = String(v);
                const m = this._cssText.match(/display\\s*:\\s*([^;]+)/i);
                if (m) this.display = m[1].trim();
            }},
        }},
        attributes: {{}},
        children: [],
        _listeners: {{}},
        setAttribute(k, v) {{ this.attributes[k] = String(v); }},
        getAttribute(k) {{ return this.attributes[k] ?? null; }},
        appendChild(child) {{
            this.children.push(child);
            return child;
        }},
        addEventListener(type, fn) {{
            if (!this._listeners[type]) this._listeners[type] = [];
            this._listeners[type].push(fn);
        }},
        remove() {{}},
        closest() {{ return null; }},
        classList: {{
            _set: new Set(),
            add(c) {{ this._set.add(c); }},
            remove(c) {{ this._set.delete(c); }},
            contains(c) {{ return this._set.has(c); }},
        }},
    }};
    return el;
}}

function findById(root, id) {{
    if (!root) return null;
    if (root.id === id) return root;
    for (const child of root.children || []) {{
        const found = findById(child, id);
        if (found) return found;
    }}
    return null;
}}

const bodyEl = makeElement('BODY');
const headEl = makeElement('HEAD');
const docEl = makeElement('HTML');
const windowListeners = {{}};
const visualViewportListeners = {{}};
const docListeners = {{}};
let documentHasFocus = true;

const storageMap = new Map([
    ['access_token', 'test-token'],
    ['user', JSON.stringify({{ id: 101 }})],
]);
const localStorageMock = {{
    getItem(key) {{ return storageMap.has(key) ? storageMap.get(key) : null; }},
    setItem(key, val) {{ storageMap.set(String(key), String(val)); }},
    removeItem(key) {{ storageMap.delete(String(key)); }},
}};

const screenMock = {{
    width: 412,
    height: 915,
    availWidth: 412,
    availHeight: 915,
    orientation: {{
        type: 'portrait-primary',
    }},
}};

let querySelectorAllImpl = () => [];

const windowMock = {{
    location: {{
        protocol: 'https:',
        host: 'exam.local',
        origin: 'https://exam.local',
        pathname: '/student/exam.html',
        search: '',
        href: 'https://exam.local/student/exam.html',
    }},
    screen: screenMock,
    innerWidth: 412,
    innerHeight: 915,
    outerWidth: 412,
    outerHeight: 915,
    matchMedia(query) {{
        return {{
            media: query,
            matches: query.includes('landscape') ? screenMock.width > screenMock.height : screenMock.height >= screenMock.width,
        }};
    }},
    visualViewport: {{
        addEventListener(type, fn) {{
            if (!visualViewportListeners[type]) visualViewportListeners[type] = [];
            visualViewportListeners[type].push(fn);
        }},
    }},
    addEventListener(type, fn) {{
        if (!windowListeners[type]) windowListeners[type] = [];
        windowListeners[type].push(fn);
    }},
    removeEventListener(type, fn) {{
        if (!windowListeners[type]) return;
        windowListeners[type] = windowListeners[type].filter((f) => f !== fn);
    }},
    dispatchEvent(evt) {{
        const list = (windowListeners[evt.type] || []).slice();
        for (const fn of list) fn(evt);
    }},
}};

const navigatorMock = {{
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 SXB-Client/2.0',
    maxTouchPoints: 5,
    onLine: true,
}};

const documentMock = {{
    readyState: 'complete',
    hidden: false,
    activeElement: bodyEl,
    body: bodyEl,
    head: headEl,
    documentElement: docEl,
    createElement(tag) {{ return makeElement(tag); }},
    getElementById(id) {{ return findById(bodyEl, id) || findById(headEl, id); }},
    querySelector() {{ return null; }},
    querySelectorAll(selector) {{ return querySelectorAllImpl(selector); }},
    addEventListener(type, fn) {{
        if (!docListeners[type]) docListeners[type] = [];
        docListeners[type].push(fn);
    }},
    dispatchEvent(evt) {{
        const list = (docListeners[evt.type] || []).slice();
        for (const fn of list) fn(evt);
    }},
    hasFocus() {{ return documentHasFocus; }},
}};

const fetchCalls = [];
const apiMock = {{
    async getSessionStatus() {{
        return {{
            server_time: new Date().toISOString(),
            time_remaining_seconds: 1800,
            is_paused: false,
            status: 'in_progress',
        }};
    }},
    async getRuntimePolicy() {{
        return {{
            mode: 'normal',
            answer_sync_interval_seconds: 15,
            answer_sync_batch_size: 30,
            retry_after_seconds: 8,
        }};
    }},
    async submitExam() {{
        return {{ status: 'submitted' }};
    }},
    normalizeAnswerPayload(x) {{ return x; }},
    async request() {{ return {{}}; }},
}};

class WebSocketMock {{
    constructor() {{ this.readyState = 1; }}
    send() {{}}
    close() {{}}
}}
WebSocketMock.OPEN = 1;
WebSocketMock.CONNECTING = 0;

const consoleMock = {{
    log() {{}},
    debug() {{}},
    info() {{}},
    warn() {{}},
    error() {{}},
}};

const sandbox = {{
    window: windowMock,
    navigator: navigatorMock,
    screen: screenMock,
    document: documentMock,
    localStorage: localStorageMock,
    api: apiMock,
    WebSocket: WebSocketMock,
    console: consoleMock,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    Error,
    Set,
    Map,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Date,
    fetch: async (url, opts) => {{
        fetchCalls.push({{ url, opts }});
        return {{
            ok: true,
            status: 200,
            async json() {{ return {{ violation_count: fetchCalls.length }}; }},
            async text() {{ return ''; }},
        }};
    }},
}};
sandbox.globalThis = sandbox;
windowMock.document = documentMock;
windowMock.navigator = navigatorMock;

vm.createContext(sandbox);
vm.runInContext(bundleCode, sandbox);

const ExamSystem = vm.runInContext('ExamSystem', sandbox);

(async () => {{
{script_body}
}})().then((result) => {{
    process.stdout.write(JSON.stringify({{ ok: true, result }}));
    process.exit(0);
}}).catch((err) => {{
    process.stdout.write(JSON.stringify({{
        ok: false,
        error: {{
            name: err && err.name ? err.name : 'Error',
            message: err && err.message ? err.message : String(err),
            stack: err && err.stack ? err.stack : '',
        }},
    }}));
    process.exit(1);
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


def test_js_split_screen_detection_virtual_keyboard_and_no_web_autosubmit() -> None:
    result = _run_exam_system_node_script(
        """
        const exam = new ExamSystem(555, 77, 60, new Date().toISOString(), true);
        // Wait for async init() steps (time sync, runtime policy, clipboard + split-screen setup)
        await new Promise((r) => setTimeout(r, 40));

        const loggedViolations = [];
        const origLog = exam.logBrowserViolation.bind(exam);
        exam.logBrowserViolation = async (eventType, eventData, options) => {
            loggedViolations.push({ eventType, eventData, options });
            return origLog(eventType, eventData, options);
        };

        const submitCalls = [];
        const origSubmit = exam.submitExam.bind(exam);
        exam.submitExam = async (shouldShowConfirm) => {
            submitCalls.push({ shouldShowConfirm });
            return origSubmit(shouldShowConfirm);
        };

        const shieldEl = documentMock.getElementById('siab1-anti-cheat-shield');

        // 1. Real bug case: Android WebView adjustResize portrait + essay <textarea>
        // screen 412x915, orientation=portrait-primary, keyboard makes innerWidth=412, innerHeight=380 (innerW > innerH!) AND outerHeight=380
        const textareaEl = makeElement('TEXTAREA');
        textareaEl.isContentEditable = false;
        documentMock.activeElement = textareaEl;
        screenMock.width = 412;
        screenMock.height = 915;
        screenMock.availWidth = 412;
        screenMock.availHeight = 915;
        screenMock.orientation.type = 'portrait-primary';
        windowMock.innerWidth = 412;
        windowMock.innerHeight = 380;
        windowMock.outerWidth = 412;
        windowMock.outerHeight = 380;
        const adjustResizeEval = exam.evaluateSplitScreenState();
        windowMock.dispatchEvent({ type: 'resize' });
        await new Promise((r) => setTimeout(r, 10));

        const adjustResizeDisplay = shieldEl ? shieldEl.style.display : null;
        const adjustResizeSplitLogs = loggedViolations.filter((v) => v.eventType === 'split_screen').length;
        const adjustResizeSubmitCount = submitCalls.length;

        // 2. 2.5s cooldown after focusout from <textarea> while keyboard is still closing (innerHeight=420, outerHeight=420)
        documentMock.dispatchEvent({ type: 'focusout', target: textareaEl });
        documentMock.activeElement = bodyEl;
        windowMock.innerHeight = 420;
        windowMock.outerHeight = 420;
        const cooldownEval = exam.evaluateSplitScreenState();
        windowMock.dispatchEvent({ type: 'resize' });
        await new Promise((r) => setTimeout(r, 10));
        const cooldownDisplay = shieldEl ? shieldEl.style.display : null;
        const cooldownSplitLogs = loggedViolations.filter((v) => v.eventType === 'split_screen').length;

        // 3. window.blur while focused on <textarea> must NOT log focus_lost or show blur shield
        documentMock.activeElement = textareaEl;
        documentHasFocus = false;
        windowMock.dispatchEvent({ type: 'blur' });
        await new Promise((r) => setTimeout(r, 340));
        const blurOnTextareaDisplay = shieldEl ? shieldEl.style.display : null;
        const blurOnTextareaFocusLostLogs = loggedViolations.filter((v) => v.eventType === 'focus_lost').length;
        documentHasFocus = true;
        windowMock.dispatchEvent({ type: 'focus' });

        // Reset input state & cooldown for non-input tests
        documentMock.activeElement = bodyEl;
        exam._lastTextInputInteractionAt = 0;
        windowMock.innerWidth = 412;
        windowMock.innerHeight = 915;
        windowMock.outerWidth = 412;
        windowMock.outerHeight = 915;
        windowMock.dispatchEvent({ type: 'resize' });

        // 4. Real split-screen without input focus (412x915 portrait -> innerHeight=440, outerHeight=440)
        // Must show shield, log split_screen, and NEVER auto-submit even after 3x occurrences
        windowMock.outerHeight = 440;
        windowMock.innerHeight = 440;
        const realSplitEval = exam.evaluateSplitScreenState();
        windowMock.dispatchEvent({ type: 'resize' });
        await new Promise((r) => setTimeout(r, 10));

        const splitDisplay = shieldEl ? shieldEl.style.display : null;
        const splitCss = shieldEl ? shieldEl.style.cssText : '';
        const splitStrike1 = exam.splitScreenStrikeCount;
        const splitLabel = exam.getViolationLabel('split_screen');

        // Return to full screen -> shield must hide
        windowMock.outerHeight = 915;
        windowMock.innerHeight = 915;
        windowMock.dispatchEvent({ type: 'resize' });
        const restoredDisplay = shieldEl ? shieldEl.style.display : null;

        // Repeat split-screen 2 more times (3x total) -> still NO auto-submit from Web layer
        for (let i = 0; i < 2; i++) {
            windowMock.outerHeight = 440;
            windowMock.innerHeight = 440;
            windowMock.dispatchEvent({ type: 'resize' });
            windowMock.outerHeight = 915;
            windowMock.innerHeight = 915;
            windowMock.dispatchEvent({ type: 'resize' });
        }
        const strikeAfter3 = exam.splitScreenStrikeCount;
        const submitCountAfter3Splits = submitCalls.length;

        // 5. Floating window width shrunk (innerWidth=260 on 412x915 portrait) -> isSplit MUST be true even with input focus
        documentMock.activeElement = textareaEl;
        windowMock.innerWidth = 260;
        windowMock.outerWidth = 260;
        windowMock.innerHeight = 915;
        windowMock.outerHeight = 915;
        const floatingWidthEval = exam.evaluateSplitScreenState();

        // Reset
        documentMock.activeElement = bodyEl;
        exam._lastTextInputInteractionAt = 0;
        windowMock.innerWidth = 412;
        windowMock.outerWidth = 412;
        windowMock.innerHeight = 915;
        windowMock.outerHeight = 915;
        windowMock.dispatchEvent({ type: 'resize' });

        // Blur shield without text input (300ms delay -> shown, then focus -> hidden)
        documentHasFocus = false;
        windowMock.dispatchEvent({ type: 'blur' });
        const immediateBlurDisplay = shieldEl ? shieldEl.style.display : null;
        await new Promise((r) => setTimeout(r, 340));
        const delayedBlurDisplay = shieldEl ? shieldEl.style.display : null;
        documentHasFocus = true;
        windowMock.dispatchEvent({ type: 'focus' });
        const afterFocusDisplay = shieldEl ? shieldEl.style.display : null;

        // Desktop non-touch browser should NOT trigger split-screen false positive
        navigatorMock.userAgent = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36';
        navigatorMock.maxTouchPoints = 0;
        screenMock.width = 1920;
        screenMock.height = 1080;
        screenMock.availWidth = 1920;
        screenMock.availHeight = 1040;
        screenMock.orientation.type = 'landscape-primary';
        windowMock.innerWidth = 900;
        windowMock.innerHeight = 650;
        windowMock.outerWidth = 900;
        windowMock.outerHeight = 720;
        const desktopEval = exam.evaluateSplitScreenState();

        exam.cleanup();
        if (exam.splitScreenPollInterval) clearInterval(exam.splitScreenPollInterval);
        if (exam.blurShieldTimer) clearTimeout(exam.blurShieldTimer);

        return {
            shieldExists: Boolean(shieldEl),
            adjustResizeIsSplit: adjustResizeEval.isSplit,
            adjustResizeDisplay,
            adjustResizeSplitLogs,
            adjustResizeSubmitCount,
            cooldownIsSplit: cooldownEval.isSplit,
            cooldownDisplay,
            cooldownSplitLogs,
            blurOnTextareaDisplay,
            blurOnTextareaFocusLostLogs,
            realSplitIsSplit: realSplitEval.isSplit,
            splitDisplay,
            splitCss,
            splitStrike1,
            splitLabel,
            restoredDisplay,
            strikeAfter3,
            submitCountAfter3Splits,
            floatingWidthIsSplit: floatingWidthEval.isSplit,
            immediateBlurDisplay,
            delayedBlurDisplay,
            afterFocusDisplay,
            desktopIsSplit: desktopEval.isSplit,
            loggedSplitEvents: loggedViolations.filter((v) => v.eventType === 'split_screen'),
        };
        """
    )

    assert result["shieldExists"] is True

    # 1. Android adjustResize portrait + <textarea> (innerW > innerH, outerHeight shrunk) -> NO split-screen
    assert result["adjustResizeIsSplit"] is False
    assert result["adjustResizeDisplay"] == "none"
    assert result["adjustResizeSplitLogs"] == 0
    assert result["adjustResizeSubmitCount"] == 0

    # 2. 2.5s cooldown after focusout -> NO split-screen while keyboard closing
    assert result["cooldownIsSplit"] is False
    assert result["cooldownDisplay"] == "none"
    assert result["cooldownSplitLogs"] == 0

    # 3. window.blur while focused on <textarea> -> NO blur shield, NO focus_lost
    assert result["blurOnTextareaDisplay"] == "none"
    assert result["blurOnTextareaFocusLostLogs"] == 0

    # 4. Real split-screen without input focus -> shield shown, logged, NO web auto-submit even after 3x
    assert result["realSplitIsSplit"] is True
    assert result["splitDisplay"] == "flex"
    assert "background: #0B0B0B" in result["splitCss"]
    assert "z-index: 2147483647" in result["splitCss"]
    assert result["splitStrike1"] == 1
    assert result["splitLabel"] == "Layar Belah (Split-Screen)"
    assert result["restoredDisplay"] == "none"
    assert result["strikeAfter3"] == 3
    assert result["submitCountAfter3Splits"] == 0

    # 5. Floating window width shrunk -> isSplit true even with input focus
    assert result["floatingWidthIsSplit"] is True

    # Blur shield without input: no flicker before 300ms, shown after 300ms, hidden on focus
    assert result["immediateBlurDisplay"] == "none"
    assert result["delayedBlurDisplay"] == "flex"
    assert result["afterFocusDisplay"] == "none"

    # Desktop window -> no false positive
    assert result["desktopIsSplit"] is False

    # Log payload carries dimensions
    first_log = result["loggedSplitEvents"][0]
    assert first_log["eventData"]["action"] == "split_screen_detected"
    assert first_log["eventData"]["outer_h"] == 440
    assert first_log["eventData"]["inner_h"] == 440
    assert first_log["eventData"]["screen_h"] == 915


def test_js_beforeunload_disabled_on_submit_and_keyboard_nav_ignores_inputs() -> None:
    result = _run_exam_system_node_script(
        """
        const exam = new ExamSystem(555, 77, 60, new Date().toISOString(), true);
        await new Promise((r) => setTimeout(r, 30));

        // Mock questions and option-item click tracking
        exam.questions = [{ id: 1 }, { id: 2 }];
        exam.currentQuestionIndex = 0;
        let nextCalled = 0;
        exam.nextQuestion = () => { nextCalled += 1; };
        let optionClicks = 0;
        querySelectorAllImpl = (selector) => {
            if (selector === '.option-item') {
                return [{ click() { optionClicks += 1; } }];
            }
            return [];
        };

        // 7a. keydown ArrowRight and '1' on <textarea> -> must NOT navigate or click option
        const textareaTarget = makeElement('TEXTAREA');
        let arrowPreventedOnTextarea = false;
        documentMock.dispatchEvent({
            type: 'keydown',
            key: 'ArrowRight',
            target: textareaTarget,
            preventDefault() { arrowPreventedOnTextarea = true; },
        });
        documentMock.dispatchEvent({
            type: 'keydown',
            key: '1',
            target: textareaTarget,
            preventDefault() {},
        });
        const nextAfterTextarea = nextCalled;
        const clicksAfterTextarea = optionClicks;

        // 7b. keydown ArrowRight and '1' on non-input element -> DOES navigate & click option
        const cardTarget = makeElement('DIV');
        let arrowPreventedOnCard = false;
        documentMock.dispatchEvent({
            type: 'keydown',
            key: 'ArrowRight',
            target: cardTarget,
            preventDefault() { arrowPreventedOnCard = true; },
        });
        documentMock.dispatchEvent({
            type: 'keydown',
            key: '1',
            target: cardTarget,
            preventDefault() {},
        });
        const nextAfterCard = nextCalled;
        const clicksAfterCard = optionClicks;

        // 6a. beforeunload BEFORE submit -> calls preventDefault and sets returnValue
        let autoSaveCount = 0;
        exam.autoSave = async () => { autoSaveCount += 1; };
        const beforeEvtActive = {
            type: 'beforeunload',
            prevented: false,
            returnValue: undefined,
            preventDefault() { this.prevented = true; },
        };
        windowMock.dispatchEvent(beforeEvtActive);

        // 6b. submitExam() -> disables beforeunload so redirect does NOT trigger dialog
        await exam.submitExam(false);
        const allowUnloadAfterSubmit = exam.allowUnload;
        const handlerAfterSubmit = exam._beforeUnloadHandler;
        const beforeEvtAfterSubmit = {
            type: 'beforeunload',
            prevented: false,
            returnValue: undefined,
            preventDefault() { this.prevented = true; },
        };
        windowMock.dispatchEvent(beforeEvtAfterSubmit);

        // 6c. Direct disableBeforeUnload() on fresh setupBeforeUnload()
        exam.allowUnload = false;
        exam.setupBeforeUnload();
        exam.disableBeforeUnload();
        const beforeEvtAfterDisable = {
            type: 'beforeunload',
            prevented: false,
            returnValue: undefined,
            preventDefault() { this.prevented = true; },
        };
        windowMock.dispatchEvent(beforeEvtAfterDisable);

        exam.cleanup();
        if (exam.splitScreenPollInterval) clearInterval(exam.splitScreenPollInterval);
        if (exam.blurShieldTimer) clearTimeout(exam.blurShieldTimer);

        return {
            arrowPreventedOnTextarea,
            nextAfterTextarea,
            clicksAfterTextarea,
            arrowPreventedOnCard,
            nextAfterCard,
            clicksAfterCard,
            activeBeforeUnloadPrevented: beforeEvtActive.prevented,
            activeBeforeUnloadReturnValue: beforeEvtActive.returnValue,
            autoSaveCount,
            allowUnloadAfterSubmit,
            handlerCleared: handlerAfterSubmit === null,
            afterSubmitPrevented: beforeEvtAfterSubmit.prevented,
            afterSubmitReturnValue: beforeEvtAfterSubmit.returnValue ?? null,
            afterDisablePrevented: beforeEvtAfterDisable.prevented,
            afterDisableReturnValue: beforeEvtAfterDisable.returnValue ?? null,
        };
        """
    )

    assert result["arrowPreventedOnTextarea"] is False
    assert result["nextAfterTextarea"] == 0
    assert result["clicksAfterTextarea"] == 0

    assert result["arrowPreventedOnCard"] is True
    assert result["nextAfterCard"] == 1
    assert result["clicksAfterCard"] == 1

    assert result["activeBeforeUnloadPrevented"] is True
    assert result["activeBeforeUnloadReturnValue"] == "Anda yakin ingin meninggalkan ujian?"
    assert result["autoSaveCount"] >= 1

    assert result["allowUnloadAfterSubmit"] is True
    assert result["handlerCleared"] is True
    assert result["afterSubmitPrevented"] is False
    assert result["afterSubmitReturnValue"] is None
    assert result["afterDisablePrevented"] is False
    assert result["afterDisableReturnValue"] is None
