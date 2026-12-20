/* exam/security.js — ExamSystem security/clipboard */

class ExamSystem {
    constructor(sessionId, examId, durationMinutes, startTime, showResults = true) {
        this.sessionId = sessionId;
        this.examId = examId;
        this.durationMinutes = durationMinutes;
        this.questions = [];
        this.answers = {};
        this.flagged = new Set();
        this.currentQuestionIndex = 0;
        this.timeRemaining = durationMinutes * 60;
        this.startTime = new Date(startTime || Date.now());
        if (Number.isNaN(this.startTime.getTime())) {
            this.startTime = new Date();
        }
        this.endTime = new Date(this.startTime.getTime() + (durationMinutes * 60 * 1000));
        this.timerInterval = null;
        this.autoSaveInterval = null;
        this.isPaused = false;
        this.globallyPaused = false;
        this.pausedAt = null;
        this.elapsedBeforePause = 0;
        this.autoSaveTimer = null;
        this.showResults = showResults;  // Store show_results flag

        this.flagged = new Set();
        this.serverTimeOffset = 0; // milliseconds offset from server time
        this.shuffleQuestions = false;
        this.shuffleOptions = false;
        this.answerRevisions = {};
        this.serverSubmitHandled = false;
        this.serverKickHandled = false;
        this.submitInProgress = false;
        this.pendingSyncTimeout = null;
        this.runtimePolicy = {
            auto_save_interval_ms: 35000,
            answer_sync_debounce_ms: 15000,
            answer_sync_interval_seconds: 15,
            answer_sync_batch_size: 30,
            retry_after_seconds: 8,
            final_submit_priority: true
        };
        this.lastViolationTimestamps = {};
        this.wsReconnectAttempts = 0;
        this.wsReconnectTimer = null;
        this.wsReconnectEnabled = true;
        this.wsAuthFailed = false;
        this._wsOnlineListener = null;
        this._lastTimerState = null;
        this.lastNativeTimerSyncAt = 0;
        this.lastNativeStateSyncAt = 0;
        this.splitScreenStrikeCount = 0;
        this.isSplitScreenActive = false;
        this.isBlurShieldActive = false;
        this.splitScreenPollInterval = null;
        this.blurShieldTimer = null;
        this.antiCheatShieldReason = null;
        this.allowUnload = false;
        this._beforeUnloadHandler = null;
        this._lastTextInputInteractionAt = 0;
        this._textInputTrackingAttached = false;

        this.init();
    }

    async init() {
        console.log('Exam System initialized v4.1');


        // Initialize offline storage
        await this.initOfflineStorage();
        if (syncWorker && this.sessionId) {
            syncWorker.start(this.sessionId);
        }
        if (journalWorker && this.sessionId) {
            journalWorker.start(this.sessionId);
        }

        // Initialize server time sync
        await this.initServerTimeSync();

        // Pull runtime policy (degrade/normal) before timers start.
        await this.loadRuntimePolicy();

        // Initialize WebSocket for real-time pause/resume and heartbeat
        this.initWebSocket();

        this.setupAutoSave();
        this.setupTimer();
        this.setupBeforeUnload();
        this.setupKeyboardNavigation();

        // Setup clipboard protection
        this.setupClipboardProtection();

        this.saveSessionToStorage(true);

        // Notify Flutter app that session has started (for security features)
        this.notifyFlutterSessionStart();

        // Initialize violation counter
        this.clipboardViolationCount = 0;
        this.totalViolationCount = 0;
    }

    shouldThrottleViolation(key, cooldownMs = 1200) {
        const now = Date.now();
        const lastAt = this.lastViolationTimestamps[key] || 0;
        if (now - lastAt < cooldownMs) {
            return true;
        }
        this.lastViolationTimestamps[key] = now;
        return false;
    }

    isClipboardLikeViolation(eventType, eventData = {}) {
        const normalizedType = String(eventType || '').toLowerCase().replace(/^violation_/, '');
        const action = String(eventData.action || '').toLowerCase();
        return ['copy', 'paste', 'cut', 'clipboard_violation'].includes(normalizedType)
            || ['copy', 'paste', 'cut', 'keyboard_ctrl_c', 'keyboard_ctrl_v', 'keyboard_ctrl_x'].includes(action);
    }

    getViolationLabel(type) {
        const normalizedType = String(type || '').toLowerCase().replace(/^violation_/, '');
        const labels = {
            tab_switch: 'Pindah Tab',
            focus_lost: 'Fokus Hilang',
            browser_minimize: 'Browser Diminimize',
            copy: 'Copy',
            paste: 'Paste',
            cut: 'Cut',
            right_click: 'Klik Kanan',
            clipboard_violation: 'Akses Clipboard',
            devtools_attempt: 'Developer Tools',
            devtools_open: 'Developer Tools',
            screenshot_attempt: 'Screenshot',
            screen_recording: 'Rekam Layar',
            overlay_app: 'Overlay App',
            split_screen: 'Layar Belah (Split-Screen)',
            multi_window: 'Layar Belah (Split-Screen)',
            external_display: 'Display Eksternal',
            accessibility_risk: 'Aksesibilitas Berisiko',
            apk_tampering: 'APK Dimodifikasi',
            security_warning: 'Peringatan Keamanan'
        };
        return labels[normalizedType] || normalizedType.replace(/_/g, ' ').trim() || 'Pelanggaran';
    }

    async logBrowserViolation(eventType, eventData = {}, options = {}) {
        const throttleKey = options.throttleKey || eventType;
        const cooldownMs = options.cooldownMs ?? 1200;

        if (this.shouldThrottleViolation(throttleKey, cooldownMs)) {
            return null;
        }

        if (this.isClipboardLikeViolation(eventType, eventData)) {
            this.clipboardViolationCount++;
        }
        this.totalViolationCount++;

        const timestamp = new Date().toISOString();
        const violationPayload = {
            ...eventData,
            source: eventData.source || 'web_browser',
            clipboard_count: this.clipboardViolationCount,
            total_count: this.totalViolationCount,
            timestamp
        };

        let responseData = null;
        try {
            const response = await fetch('/api/exams/log-violation', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.getToken()}`
                },
                body: JSON.stringify({
                    session_id: this.sessionId,
                    exam_id: this.examId,
                    event_type: eventType,
                    event_data: violationPayload,
                    timestamp,
                    user_agent: navigator.userAgent,
                    screen_resolution: `${screen.width}x${screen.height}`
                })
            });

            if (response.ok) {
                responseData = await response.json();
            } else {
                console.error('Failed to log violation:', response.status, await response.text());
            }
        } catch (error) {
            console.error('Failed to log browser violation:', error);
        }

        const violationCount = Number(responseData?.violation_count || this.totalViolationCount);
        this.recordViolation(eventType, violationCount, true);

        if (responseData?.warning) {
            showNotification(responseData.warning, 'error');
        }

        if (violationCount >= 8) {
            showNotification('⚠️ Terlalu banyak pelanggaran! Ujian akan dikumpulkan otomatis.', 'error');
            setTimeout(() => {
                this.submitExam(false);
            }, 2000);
        }

        return responseData;
    }

    async loadRuntimePolicy() {
        try {
            const policy = await api.getRuntimePolicy();
            if (!policy || typeof policy !== 'object') return;

            const answerSyncSeconds = Number(policy.answer_sync_interval_seconds);
            const answerBatchSize = Number(policy.answer_sync_batch_size);
            const retryAfterSeconds = Number(policy.retry_after_seconds);

            if (Number.isFinite(answerSyncSeconds) && answerSyncSeconds >= 10 && answerSyncSeconds <= 120) {
                this.runtimePolicy.answer_sync_interval_seconds = answerSyncSeconds;
                this.runtimePolicy.auto_save_interval_ms = answerSyncSeconds * 1000;
                this.runtimePolicy.answer_sync_debounce_ms = Math.max(5000, Math.min(30000, answerSyncSeconds * 500));
            } else {
                const autoSaveMs = Number(policy.auto_save_interval_ms);
                const debounceMs = Number(policy.answer_sync_debounce_ms);
                if (Number.isFinite(autoSaveMs) && autoSaveMs >= 10000 && autoSaveMs <= 120000) {
                    this.runtimePolicy.auto_save_interval_ms = autoSaveMs;
                }
                if (Number.isFinite(debounceMs) && debounceMs >= 1000 && debounceMs <= 30000) {
                    this.runtimePolicy.answer_sync_debounce_ms = debounceMs;
                }
            }
            if (Number.isFinite(answerBatchSize) && answerBatchSize >= 10 && answerBatchSize <= 100) {
                this.runtimePolicy.answer_sync_batch_size = answerBatchSize;
            }
            if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 1 && retryAfterSeconds <= 60) {
                this.runtimePolicy.retry_after_seconds = retryAfterSeconds;
            }

            if (syncWorker) {
                syncWorker.setSyncInterval(this.runtimePolicy.auto_save_interval_ms || 35000);
                if (typeof syncWorker.setBatchSize === 'function') {
                    syncWorker.setBatchSize(this.runtimePolicy.answer_sync_batch_size || 30);
                }
                if (typeof syncWorker.setRetryAfterSeconds === 'function') {
                    syncWorker.setRetryAfterSeconds(this.runtimePolicy.retry_after_seconds || 8);
                }
            }

            if (policy.degrade_mode === true || policy.mode === 'busy' || policy.mode === 'degraded' || policy.mode === 'exam_peak') {
                console.warn('⚠️ Runtime policy: degrade mode active');
            }
        } catch (error) {
            console.warn('Runtime policy fetch failed, using defaults:', error?.message || error);
        }
    }

    // Notify Flutter app about session start (for kiosk mode, screenshot blocking)
    notifyFlutterSessionStart() {
        try {
            // Check if running in Flutter WebView
            if (window.flutter_inappwebview) {
                window.flutter_inappwebview.callHandler('setSessionId', this.sessionId, this.examId);
                console.log('📱 Notified Flutter: session started', this.sessionId);
            }
        } catch (e) {
            console.log('Not running in Flutter WebView');
        }
    }

    // Notify Flutter app that exam is submitted (disable kiosk mode)
    notifyFlutterExamSubmitted() {
        try {
            if (window.flutter_inappwebview) {
                window.flutter_inappwebview.callHandler('examSubmitted');
                console.log('📱 Notified Flutter: exam submitted');
            }
        } catch (e) {
            console.log('Not running in Flutter WebView');
        }
    }

    // Record violation (called by Web detection or Native injection)
    recordViolation(type, count, fromNative = false) {
        const label = this.getViolationLabel(type);
        console.warn(`Violation detected: ${type} (${count})`);
        showNotification(`PERINGATAN: ${label} terdeteksi! (${count})`, count >= 3 ? 'error' : 'warning');

        // If from native, we don't need to send back to native (avoid loop)
        // If from web, send to native to log
        if (!fromNative && window.flutter_inappwebview) {
            try {
                window.flutter_inappwebview.callHandler('logViolation', type, count);
            } catch (e) { }
        }
    }

    // Force submit triggered by Flutter (e.g. enhanced security violation)
    async forceSubmitDueToViolations() {
        console.error('FORCE SUBMIT triggered due to violations');
        showNotification('Ujian dihentikan paksa karena pelanggaran keamanan!', 'error');

        // Wait a small moment to ensure user sees the notification
        await new Promise(r => setTimeout(r, 1500));

        await this.submitExam(false); // Submit without confirmation
    }

    // ============================================================================
    // CLIPBOARD PROTECTION SYSTEM
    // ============================================================================

    setupClipboardProtection() {
        const examContainer = document.body; // Protect entire page

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (this.blurShieldTimer) {
                    clearTimeout(this.blurShieldTimer);
                    this.blurShieldTimer = null;
                }
                this.logBrowserViolation('tab_switch', {
                    action: 'visibility_hidden'
                }, {
                    throttleKey: 'tab_switch',
                    cooldownMs: 2000
                });
            } else {
                this.checkSplitScreenState();
            }
        });

        window.addEventListener('blur', () => {
            if (document.hidden) return;
            if (this.isTextInputActiveOrRecent(2500)) return;
            this.logBrowserViolation('focus_lost', {
                action: 'window_blur'
            }, {
                throttleKey: 'focus_lost',
                cooldownMs: 2000
            });

            if (!this.sessionId || this.submitInProgress) return;
            if (this.blurShieldTimer) {
                clearTimeout(this.blurShieldTimer);
            }
            this.blurShieldTimer = setTimeout(() => {
                this.blurShieldTimer = null;
                if (!this.sessionId || this.submitInProgress || document.hidden) return;
                if (this.isTextInputActiveOrRecent(2500)) return;
                if (typeof document.hasFocus === 'function' && document.hasFocus()) return;
                this.isBlurShieldActive = true;
                if (!this.isSplitScreenActive) {
                    this.showAntiCheatShield(
                        'Fokus Layar Ujian Terdeteksi Keluar',
                        'Fokus Layar Ujian Terdeteksi Keluar — Ketuk kembali layar ujian SIAB1 untuk melanjutkan.',
                        'blur'
                    );
                }
            }, 300);
        });

        window.addEventListener('focus', () => {
            if (this.blurShieldTimer) {
                clearTimeout(this.blurShieldTimer);
                this.blurShieldTimer = null;
            }
            this.isBlurShieldActive = false;
            if (!this.isSplitScreenActive) {
                this.hideAntiCheatShield('blur');
            }
            this.checkSplitScreenState();
        });

        // Prevent copy
        examContainer.addEventListener('copy', (e) => {
            e.preventDefault();
            this.logBrowserViolation('copy', { action: 'copy' });
        });

        // Prevent paste
        examContainer.addEventListener('paste', (e) => {
            e.preventDefault();
            this.logBrowserViolation('paste', { action: 'paste' });
        });

        // Prevent cut
        examContainer.addEventListener('cut', (e) => {
            e.preventDefault();
            this.logBrowserViolation('cut', { action: 'cut' });
        });

        // Prevent context menu (right-click)
        examContainer.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.logBrowserViolation('right_click', { action: 'right_click' });
        });

        // Prevent keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            const key = String(e.key || '').toLowerCase();

            // Ctrl+C, Ctrl+V, Ctrl+X
            if (e.ctrlKey && ['c', 'v', 'x'].includes(key)) {
                e.preventDefault();
                const eventTypeMap = { c: 'copy', v: 'paste', x: 'cut' };
                this.logBrowserViolation(eventTypeMap[key], {
                    action: `keyboard_ctrl_${key}`
                });
            }

            // F12 (DevTools)
            if (e.key === 'F12') {
                e.preventDefault();
                this.logBrowserViolation('devtools_attempt', { action: 'f12' });
            }

            // Ctrl+Shift+I/J/C (DevTools)
            if (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(key)) {
                e.preventDefault();
                this.logBrowserViolation('devtools_attempt', {
                    action: `keyboard_ctrl_shift_${key}`
                });
            }

            // Print screen / snipping shortcuts
            if (
                e.key === 'PrintScreen'
                || (e.metaKey && e.shiftKey && ['3', '4', '5', 's'].includes(key))
            ) {
                e.preventDefault();
                this.logBrowserViolation('screenshot_attempt', {
                    action: `keyboard_${key}`
                }, {
                    throttleKey: 'screenshot_attempt',
                    cooldownMs: 2000
                });
            }
        });

        this.setupSplitScreenProtection();

        console.log('🔒 Clipboard protection enabled');
    }

    // ============================================================================
    // ANTI-CHEAT OPAQUE SHIELD & SPLIT-SCREEN / FLOATING WINDOW DETECTION
    // ============================================================================

    ensureAntiCheatShield() {
        let shield = document.getElementById('siab1-anti-cheat-shield');
        if (shield) {
            return shield;
        }

        shield = document.createElement('div');
        shield.id = 'siab1-anti-cheat-shield';
        shield.setAttribute('role', 'alertdialog');
        shield.setAttribute('aria-modal', 'true');
        shield.setAttribute('aria-live', 'assertive');
        shield.style.cssText = [
            'position: fixed',
            'inset: 0',
            'z-index: 2147483647',
            'background: #0B0B0B',
            'color: #F5F5F5',
            'display: none',
            'flex-direction: column',
            'align-items: center',
            'justify-content: center',
            'text-align: center',
            'padding: 2rem',
            "font-family: var(--font-sans, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif)",
            'user-select: none',
            '-webkit-user-select: none',
            'pointer-events: auto'
        ].join('; ');

        const card = document.createElement('div');
        card.style.cssText = [
            'max-width: 460px',
            'width: 100%',
            'background: #161616',
            'border: 2px solid #FF5A4E',
            'border-radius: 18px',
            'padding: 2rem 1.5rem',
            'box-shadow: 0 18px 48px rgba(0, 0, 0, 0.75)'
        ].join('; ');

        const icon = document.createElement('div');
        icon.style.cssText = 'font-size: 2.5rem; margin-bottom: 0.75rem; color: #FF5A4E;';
        icon.textContent = '🛡️';

        const titleEl = document.createElement('h2');
        titleEl.id = 'siab1-anti-cheat-shield-title';
        titleEl.style.cssText = 'font-size: 1.35rem; font-weight: 700; margin: 0 0 0.75rem 0; color: #F5F5F5;';
        titleEl.textContent = 'Peringatan Keamanan Ujian';

        const msgEl = document.createElement('p');
        msgEl.id = 'siab1-anti-cheat-shield-message';
        msgEl.style.cssText = 'font-size: 1rem; line-height: 1.55; margin: 0; color: #D4D4D0;';
        msgEl.textContent = 'Kembalikan layar ujian ke mode penuh untuk melanjutkan.';

        card.appendChild(icon);
        card.appendChild(titleEl);
        card.appendChild(msgEl);
        shield.appendChild(card);
        shield._titleEl = titleEl;
        shield._msgEl = msgEl;

        const host = document.body || document.documentElement;
        if (host && typeof host.appendChild === 'function') {
            host.appendChild(shield);
        }
        if (typeof shield.addEventListener === 'function') {
            shield.addEventListener('click', () => {
                if (this.antiCheatShieldReason === 'blur') {
                    const hasFocus = typeof document.hasFocus !== 'function' || document.hasFocus();
                    if (hasFocus || this.isTextInputActiveOrRecent(2500)) {
                        this.isBlurShieldActive = false;
                        this.hideAntiCheatShield('blur');
                    }
                }
            });
        }
        return shield;
    }

    isEditableElement(el) {
        if (!el) return false;
        const tag = String(el.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            return true;
        }
        if (el.isContentEditable === true) {
            return true;
        }
        if (typeof el.closest === 'function') {
            return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
        }
        return false;
    }

    isTextInputActiveOrRecent(graceMs = 2500) {
        if (this.isEditableElement(document.activeElement)) {
            return true;
        }
        const lastAt = Number(this._lastTextInputInteractionAt || 0);
        return lastAt > 0 && (Date.now() - lastAt) < graceMs;
    }

    showAntiCheatShield(title, message, reason = 'security') {
        const shield = this.ensureAntiCheatShield();
        const titleEl = shield._titleEl || document.getElementById('siab1-anti-cheat-shield-title');
        const msgEl = shield._msgEl || document.getElementById('siab1-anti-cheat-shield-message');
        if (titleEl) titleEl.textContent = title || 'Peringatan Keamanan Ujian';
        if (msgEl) msgEl.textContent = message || 'Kembalikan layar ujian ke mode penuh untuk melanjutkan.';
        shield.style.display = 'flex';
        this.antiCheatShieldReason = reason;
        return shield;
    }

    hideAntiCheatShield(reason = null) {
        if (reason === 'blur' && this.isSplitScreenActive) {
            return;
        }
        if (reason === 'split_screen' && this.isBlurShieldActive) {
            this.showAntiCheatShield(
                'Fokus Layar Ujian Terdeteksi Keluar',
                'Fokus Layar Ujian Terdeteksi Keluar — Ketuk kembali layar ujian SIAB1 untuk melanjutkan.',
                'blur'
            );
            return;
        }
        const shield = document.getElementById('siab1-anti-cheat-shield');
        if (shield) {
            shield.style.display = 'none';
        }
        if (!reason || this.antiCheatShieldReason === reason || (!this.isSplitScreenActive && !this.isBlurShieldActive)) {
            this.antiCheatShieldReason = null;
        }
    }

    evaluateSplitScreenState() {
        const ua = String(navigator?.userAgent || '');
        const isMobileOrWebView = (Number(navigator?.maxTouchPoints || 0) > 0)
            || /Android|SXB-Client|Mobile/i.test(ua)
            || Boolean(window.flutter_inappwebview);

        const rawScreenW = Number(window.screen?.width || 0);
        const rawScreenH = Number(window.screen?.height || 0);
        const rawAvailW = Number(window.screen?.availWidth || 0);
        const rawAvailH = Number(window.screen?.availHeight || 0);
        const screenW = Math.max(rawScreenW, rawAvailW);
        const screenH = Math.max(rawScreenH, rawAvailH);

        const innerW = Number(window.innerWidth || 0);
        const innerH = Number(window.innerHeight || 0);
        const outerW = Number(window.outerWidth || 0);
        const outerH = Number(window.outerHeight || 0);

        const orientationType = String(window.screen?.orientation?.type || '').toLowerCase();
        let isLandscape;
        if (orientationType.includes('landscape')) {
            isLandscape = true;
        } else if (orientationType.includes('portrait')) {
            isLandscape = false;
        } else if (typeof window.orientation === 'number') {
            isLandscape = Math.abs(window.orientation) === 90;
        } else if (typeof window.matchMedia === 'function' && rawScreenW >= rawScreenH) {
            isLandscape = Boolean(window.matchMedia('(orientation: landscape)')?.matches);
        } else {
            isLandscape = rawScreenW > rawScreenH;
        }

        const expectedH = isLandscape ? Math.min(screenW, screenH) : Math.max(screenW, screenH);
        const expectedW = isLandscape ? Math.max(screenW, screenH) : Math.min(screenW, screenH);

        const isTextInputFocused = this.isTextInputActiveOrRecent(2500);

        const isWidthShrunk = expectedW >= 320 && innerW > 0 && (innerW / expectedW) < 0.80;
        const isHeightShrunkWithoutInput = !isTextInputFocused
            && expectedH >= 480
            && innerH > 0
            && (innerH / expectedH) < 0.58
            && (outerH <= 0 || (outerH / expectedH) < 0.68);

        const isSplit = Boolean(
            isMobileOrWebView && (isWidthShrunk || isHeightShrunkWithoutInput)
        );

        return {
            isSplit,
            isMobileOrWebView,
            isTextInputFocused,
            innerW,
            innerH,
            outerW,
            outerH,
            expectedW,
            expectedH
        };
    }

    checkSplitScreenState() {
        if (!this.sessionId || this.submitInProgress || this.serverSubmitHandled || this.serverKickHandled) {
            if ((this.submitInProgress || this.serverSubmitHandled || this.serverKickHandled) && this.splitScreenPollInterval) {
                clearInterval(this.splitScreenPollInterval);
                this.splitScreenPollInterval = null;
            }
            return false;
        }

        const state = this.evaluateSplitScreenState();
        if (state.isSplit) {
            this.showAntiCheatShield(
                'Layar Belah (Split-Screen) Terdeteksi',
                'Layar Belah (Split-Screen) Terdeteksi — Kembalikan aplikasi SIAB1 ke layar penuh untuk melanjutkan ujian. Pelanggaran dicatat ke pengawas.',
                'split_screen'
            );

            this.logBrowserViolation('split_screen', {
                action: 'split_screen_detected',
                inner_w: state.innerW,
                inner_h: state.innerH,
                outer_w: state.outerW,
                outer_h: state.outerH,
                screen_w: state.expectedW,
                screen_h: state.expectedH
            }, {
                throttleKey: 'split_screen',
                cooldownMs: 3000
            });

            if (!this.isSplitScreenActive) {
                this.isSplitScreenActive = true;
                this.splitScreenStrikeCount = (this.splitScreenStrikeCount || 0) + 1;
            }
            return true;
        }

        if (this.isSplitScreenActive || this.antiCheatShieldReason === 'split_screen') {
            this.isSplitScreenActive = false;
            this.hideAntiCheatShield('split_screen');
        }
        return false;
    }

    setupSplitScreenProtection() {
        this.ensureAntiCheatShield();

        if (!this._textInputTrackingAttached && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            this._textInputTrackingAttached = true;
            const markTextInteraction = (e) => {
                if (this.isEditableElement(e?.target)) {
                    this._lastTextInputInteractionAt = Date.now();
                }
            };
            document.addEventListener('focusin', (e) => {
                if (this.isEditableElement(e?.target)) {
                    this._lastTextInputInteractionAt = Date.now();
                    if (this.blurShieldTimer) {
                        clearTimeout(this.blurShieldTimer);
                        this.blurShieldTimer = null;
                    }
                    if (this.isBlurShieldActive) {
                        this.isBlurShieldActive = false;
                        this.hideAntiCheatShield('blur');
                    }
                    this.checkSplitScreenState();
                }
            });
            document.addEventListener('focusout', markTextInteraction);
            document.addEventListener('pointerdown', markTextInteraction);
        }

        this.checkSplitScreenState();

        if (!this._splitScreenListenersAttached) {
            this._splitScreenListenersAttached = true;
            window.addEventListener('resize', () => {
                this.checkSplitScreenState();
            });
            if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
                window.visualViewport.addEventListener('resize', () => {
                    this.checkSplitScreenState();
                });
            }
        }

        if (this.splitScreenPollInterval) {
            clearInterval(this.splitScreenPollInterval);
        }
        this.splitScreenPollInterval = setInterval(() => {
            this.checkSplitScreenState();
        }, 1500);
        if (this.splitScreenPollInterval && typeof this.splitScreenPollInterval.unref === 'function') {
            this.splitScreenPollInterval.unref();
        }
    }

    async logClipboardViolation(action) {
        const eventTypeMap = {
            copy: 'copy',
            paste: 'paste',
            cut: 'cut',
            right_click: 'right_click',
            devtools_attempt: 'devtools_attempt'
        };
        const eventType = eventTypeMap[action] || 'clipboard_violation';
        await this.logBrowserViolation(eventType, { action });
    }

    async loadExam() {
        try {
            const startData = await api.startExam(this.examId);

            this.sessionId = startData.session_id;
            this.questions = startData.questions || [];
            this.examData = {
                title: startData.exam_title,
                duration: startData.duration_minutes,
                endTime: new Date(startData.end_time),
                show_results: startData.show_results === true,  // FIX: Explicit true check
                show_teacher_name: startData.show_teacher_name !== false,
                teacher_name: startData.teacher_name
            };

            // FIX BUG #2: Update showResults property from API
            this.showResults = startData.show_results === true;  // FIX: Explicit true check to prevent undefined/null being treated as true
            console.log('📊 Show Results Flag:', this.showResults);
            this.shuffleQuestions = startData.shuffle_questions === true;
            this.shuffleOptions = startData.shuffle_options === true;

            // Update exam system properties based on loaded data
            this.durationMinutes = startData.duration_minutes;
            this.endTime = new Date(startData.end_time);

            if (syncWorker) {
                syncWorker.start(this.sessionId);
            }
            if (journalWorker) {
                journalWorker.start(this.sessionId);
            }

            // Fix 3: Restore previous answers on refresh
            await this.loadPreviousAnswers();

            // Render first question
            this.renderQuestion(0);
            this.updateNavigator();

        } catch (error) {
            console.error('Failed to load exam:', error);
            showNotification('Gagal memuat ujian. Silakan coba lagi.', 'error');
            // Optionally redirect or show a more prominent error message
        }
    }

    saveSessionToStorage(forceNativeSync = false) {
        try {
            // Skip if times are not initialized yet
            if (!this.startTime || !this.endTime) {
                return;
            }
            const sessionData = {
                sessionId: this.sessionId,
                examId: this.examId,
                durationMinutes: this.durationMinutes,
                startTime: this.startTime.toISOString(),
                endTime: this.endTime.toISOString(),
                currentQuestionIndex: this.currentQuestionIndex,
                timestamp: Date.now()
            };
            localStorage.setItem('active_exam_session', JSON.stringify(sessionData));
            this.pushRuntimeStateToNative(Boolean(forceNativeSync));
        } catch (error) {
            console.warn('Failed to save session to localStorage:', error);
        }
    }

    getApproxRemainingSeconds() {
        const now = Date.now() + (this.serverTimeOffset || 0);
        const remainingMs = Math.max(0, this.endTime - now);
        return Math.floor(remainingMs / 1000);
    }

    pushRuntimeStateToNative(force = false) {
        const now = Date.now();
        if (!force && (now - this.lastNativeStateSyncAt) < 10000) {
            return;
        }
        this.lastNativeStateSyncAt = now;

        notifyNativeExamState({
            session_id: this.sessionId,
            exam_id: this.examId,
            current_question_index: this.currentQuestionIndex,
            time_remaining_seconds: this.getApproxRemainingSeconds(),
            connection_state: navigator.onLine ? 'online' : 'offline'
        });
    }

    pushTimerStateToNative(force = false) {
        const now = Date.now();
        if (!force && (now - this.lastNativeTimerSyncAt) < 30000) {
            return;
        }
        this.lastNativeTimerSyncAt = now;

        notifyNativeTimerSync({
            session_id: this.sessionId,
            server_time_epoch_ms: now + (this.serverTimeOffset || 0),
            remaining_seconds: this.getApproxRemainingSeconds(),
            current_question_index: this.currentQuestionIndex
        });
    }

    static clearSessionStorage() {
        try {
            localStorage.removeItem('active_exam_session');
        } catch (error) {
            console.warn('Failed to clear session from localStorage:', error);
        }
    }

    async initServerTimeSync() {
        // Initial sync
        await this.syncTime();

        // Periodic re-sync every 60 seconds to prevent clock manipulation
        this.timeSyncInterval = setInterval(() => {
            if (navigator.onLine) this.syncTime();
        }, 60000);
    }

    async syncTime() {
        try {
            const startPing = Date.now();
            const sessionStatus = await api.getSessionStatus(this.sessionId);
            const endPing = Date.now();
            const latency = (endPing - startPing) / 2; // Estimate network latency

            const serverTime = new Date(sessionStatus.server_time || new Date());
            const clientTime = new Date();

            console.log('🕐 TIME SYNC DEBUG:', {
                server_time_raw: sessionStatus.server_time,
                server_time_parsed: serverTime.toISOString(),
                client_time: clientTime.toISOString(),
                latency_ms: latency,
                previous_offset: this.serverTimeOffset
            });

            // Calculate offset with latency compensation
            const newOffset = (serverTime.getTime() - clientTime.getTime()) + latency;

            // Log if significant drift detected (> 2 seconds)
            if (Math.abs(newOffset - this.serverTimeOffset) > 2000 && this.serverTimeOffset !== 0) {
                console.warn(`⚠️ Time drift detected! Re-syncing. Old offset: ${this.serverTimeOffset}, New: ${newOffset}`);
            }

            this.serverTimeOffset = newOffset;
            // console.log(`🕐 Server time synced. Offset: ${this.serverTimeOffset}ms (Latency: ${latency}ms)`);

            if (sessionStatus.time_remaining_seconds) {
                const syncedNow = Date.now() + this.serverTimeOffset;
                // Update end time based on authoritative remaining time from server
                this.endTime = new Date(syncedNow + (sessionStatus.time_remaining_seconds * 1000));
            }
            this.pushTimerStateToNative(true);
            this.pushRuntimeStateToNative(true);

            // Check pause state from server
            if (sessionStatus.is_paused !== undefined) {
                this.handlePauseState(sessionStatus.is_paused, sessionStatus.pause_message, sessionStatus.paused_by);
            }

            // Fallback admin command handling via status polling.
            // This covers cases where WebSocket force_submit/force_kick is missed.
            if ((sessionStatus.status === 'submitted' || sessionStatus.status === 'completed') && !this.serverSubmitHandled) {
                this.serverSubmitHandled = true;
                showNotification('Ujian telah dikumpulkan oleh pengawas.', 'warning');
                setTimeout(() => this.submitExam(false), 800);
                return;
            }
            const isServerKick =
                sessionStatus.status === 'kicked' ||
                (
                    sessionStatus.status === 'terminated' &&
                    sessionStatus.terminated_by_admin === true &&
                    sessionStatus.emergency_exit_allowed !== true
                );

            if (isServerKick && !this.serverKickHandled) {
                this.serverKickHandled = true;
                this.handleForceKick(sessionStatus.kick_reason || 'Dikeluarkan oleh pengawas');
                return;
            }
        } catch (error) {
            console.warn('Server time sync failed:', error);
            // Don't reset offset on failure, keep using last known good offset
        }
    }

    // Handle pause state from server
    handlePauseState(isPaused, message, pausedBy) {
        if (isPaused && !this.globallyPaused) {
            // Exam just got paused
            console.log('⏸️ Exam paused by:', pausedBy);
            this.globallyPaused = true;
            this.pausedAt = Date.now();
            this.showPauseOverlay(message, pausedBy);

            // Start fast polling to detect resume (every 5 seconds)
            this.pauseSyncInterval = setInterval(() => {
                if (navigator.onLine) this.syncTime();
            }, 5000);
        } else if (!isPaused && this.globallyPaused) {
            // Exam just resumed
            console.log('▶️ Exam resumed');
            this.globallyPaused = false;
            this.hidePauseOverlay();

            // Stop fast polling
            if (this.pauseSyncInterval) {
                clearInterval(this.pauseSyncInterval);
                this.pauseSyncInterval = null;
            }
        }
    }

    // Show pause overlay to student
    showPauseOverlay(message, pausedBy) {
        // Remove existing overlay if any
        this.hidePauseOverlay();

        // CRITICAL: Block all interactions on the main content
        document.body.style.pointerEvents = 'none';
        document.body.style.userSelect = 'none';

        const overlay = document.createElement('div');
        overlay.id = 'exam-pause-overlay';
        overlay.style.pointerEvents = 'auto'; // Re-enable for overlay itself
        overlay.innerHTML = `
            <div style="
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(11, 11, 11, 0.72);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                z-index: 999999;
                color: var(--text-primary, #F5F5F2);
                font-family: var(--font-sans, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
                padding: 1.5rem;
                pointer-events: auto;
            ">
                <div style="
                    background: var(--bg-surface, #1A1A1A);
                    color: var(--text-primary, #F5F5F2);
                    border: 2px solid var(--status-amber, #F7941D);
                    border-radius: var(--radius-xl, 20px);
                    padding: 2.5rem;
                    text-align: center;
                    max-width: 500px;
                    width: 100%;
                    box-shadow: var(--shadow-md, 0 6px 18px rgba(0, 0, 0, 0.35));
                ">
                    <div style="font-size: 4rem; margin-bottom: 1rem;">⏸️</div>
                    <h2 style="font-size: 2rem; margin-bottom: 1rem; color: var(--status-amber, #F7941D);">UJIAN DI-PAUSE</h2>
                    <p style="font-size: 1.15rem; margin-bottom: 1.5rem; color: var(--text-secondary, #9A9A96);">
                        ${message || 'Ujian sedang di-pause oleh pengawas'}
                    </p>
                    ${pausedBy ? `<p style="font-size: 0.9rem; color: var(--text-muted, #9A9A96);">Oleh: ${pausedBy}</p>` : ''}
                    <div style="margin-top: 2rem; padding: 1rem; background: var(--status-amber-soft, rgba(247, 148, 29, 0.14)); color: var(--status-amber-text, #F7941D); border: 1px solid var(--status-amber, #F7941D); border-radius: var(--radius-md, 12px);">
                        <i class="fas fa-info-circle" style="margin-right: 0.5rem;"></i>
                        Timer dihentikan. Tunggu sampai pengawas melanjutkan ujian.
                    </div>
                    <div style="margin-top: 1rem; padding: 0.75rem; background: var(--status-red-soft, rgba(255, 90, 78, 0.14)); border-radius: var(--radius-md, 12px); border: 1px solid var(--status-red, #FF5A4E);">
                        <i class="fas fa-ban" style="margin-right: 0.5rem; color: var(--status-red, #FF5A4E);"></i>
                        <span style="color: var(--status-red-text, #FF5A4E);">Semua aksi dinonaktifkan selama pause</span>
                    </div>
                    <div style="margin-top: 1.5rem; font-size: 0.85rem; color: var(--text-muted, #9A9A96);">
                        <span id="pause-elapsed-timer">00:00</span> sejak di-pause
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        // Start pause elapsed timer
        this.pauseElapsedInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.pausedAt) / 1000);
            const mins = Math.floor(elapsed / 60).toString().padStart(2, '0');
            const secs = (elapsed % 60).toString().padStart(2, '0');
            const timerEl = document.getElementById('pause-elapsed-timer');
            if (timerEl) timerEl.textContent = `${mins}:${secs}`;
        }, 1000);
    }

    // Hide pause overlay
    hidePauseOverlay() {
        // CRITICAL: Restore interactions
        document.body.style.pointerEvents = '';
        document.body.style.userSelect = '';

        const overlay = document.getElementById('exam-pause-overlay');
        if (overlay) overlay.remove();
        if (this.pauseElapsedInterval) {
            clearInterval(this.pauseElapsedInterval);
            this.pauseElapsedInterval = null;
        }
    }
