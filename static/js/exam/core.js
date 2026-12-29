/* exam/core.js — utils + IndexedDB storage */

/**
 * Exam System JavaScript - Ultimate Fix v4.0
 * * CRITICAL FIXES:
 * - Matching Question: Fixed 'pair_id' vs 'id' bug (Auto-detection)
 * - Matching Question: Added fallback for missing option_group
 * - UUID Compatibility: Smart Type Casting for Strings/Integers
 * - Rendering: Added Null Safety to prevent blank screens
 */

// ============================================================================
// NOTIFICATION HELPER
// ============================================================================

function showNotification(message, type = 'info') {
    const existingNotif = document.querySelector('.exam-notification');
    if (existingNotif) existingNotif.remove();

    // Icon mapping for different types
    const icons = {
        success: 'fa-check-circle',
        warning: 'fa-exclamation-triangle',
        error: 'fa-times-circle',
        info: 'fa-info-circle'
    };

    // Opaque high-contrast solid surfaces for Light & Dark Forest (>= 7:1 contrast)
    const palettes = {
        success: {
            bg: 'var(--status-hadir-bg, #C3EDCE)',
            ink: 'var(--status-hadir-ink, #0D2A1C)',
            border: 'var(--action-primary, #17592F)'
        },
        warning: {
            bg: 'var(--status-telat-bg, #F6E016)',
            ink: 'var(--status-telat-ink, #0D2A1C)',
            border: 'var(--status-telat-border, #0D2A1C)'
        },
        error: {
            bg: 'var(--status-alpa-bg, #991B1B)',
            ink: 'var(--status-alpa-ink, #FFFFFF)',
            border: 'var(--status-alpa-ink, #FFFFFF)'
        },
        info: {
            bg: 'var(--status-izin-bg, #D7E8F7)',
            ink: 'var(--status-izin-ink, #0D2A1C)',
            border: 'var(--border-control, #5F6B64)'
        }
    };

    const palette = palettes[type] || palettes.info;
    const isAlert = type === 'error' || type === 'warning';

    const notif = document.createElement('div');
    notif.className = `exam-notification ${type}`;
    notif.setAttribute('role', isAlert ? 'alert' : 'status');
    notif.setAttribute('aria-live', isAlert ? 'assertive' : 'polite');
    notif.setAttribute('aria-atomic', 'true');
    notif.innerHTML = `
        <div style="display: flex; align-items: center; gap: 0.75rem;">
            <i class="fas ${icons[type] || icons.info}" aria-hidden="true" style="font-size: 1.25rem; flex-shrink: 0; color: inherit;"></i>
            <span style="flex: 1; line-height: 1.45; color: inherit;">${escapeHtml(message)}</span>
            <button type="button" aria-label="Tutup notifikasi" onclick="this.closest('.exam-notification').remove()" style="background: transparent; border: 1.5px solid currentColor; border-radius: 999px; color: inherit; cursor: pointer; min-width: 44px; min-height: 44px; width: 44px; height: 44px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; padding: 0;">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
        </div>
        <div style="position: absolute; bottom: 0; left: 0; right: 0; height: 3px; background: transparent; overflow: hidden; border-radius: 0 0 0.65rem 0.65rem;">
            <div style="height: 100%; background: currentColor; animation: notifProgress 5s linear forwards;"></div>
        </div>
    `;
    const hdr = document.querySelector('.exam-header, .student-header, .topbar, header');
    const rootFs = (typeof getComputedStyle === 'function' && document.documentElement ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 16) || 16;
    const hdrBottom = hdr ? Math.ceil(hdr.getBoundingClientRect().bottom + 12) : 0;
    const extraRem = window.innerWidth <= 480 ? 2.5 : 0.5;
    const topOffset = hdrBottom > 0
        ? `${(Math.max(76, hdrBottom) / rootFs + extraRem).toFixed(3)}rem`
        : 'calc(env(safe-area-inset-top, 0px) + 76px)';

    notif.style.cssText = `
        position: fixed;
        top: ${topOffset};
        right: 16px;
        left: auto;
        min-width: min(280px, calc(100vw - 32px));
        max-width: min(420px, calc(100vw - 32px));
        padding: 0.85rem 0.85rem 1.05rem 1rem;
        border-radius: 0.75rem;
        background: ${palette.bg};
        color: ${palette.ink};
        border: 2px solid ${palette.border};
        z-index: 1100;
        animation: slideIn 0.25s ease;
        font-weight: 600;
        box-sizing: border-box;
    `;

    if (!document.getElementById('notif-styles')) {
        const style = document.createElement('style');
        style.id = 'notif-styles';
        style.textContent = `
            @keyframes slideIn {
                from { transform: translateX(100%); opacity: 0; }
                to { transform: translateX(0); opacity: 1; }
            }
            @keyframes notifProgress {
                from { width: 100%; }
                to { width: 0%; }
            }
        `;
        document.head.appendChild(style);
    }

    document.body.appendChild(notif);
    let resizeObserver = null;
    if (hdr && typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
            if (!notif.isConnected) {
                resizeObserver.disconnect();
                return;
            }
            const nextFs = (typeof getComputedStyle === 'function' && document.documentElement ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 16) || 16;
            const nextBottom = Math.ceil(hdr.getBoundingClientRect().bottom + 12);
            notif.style.top = `${(Math.max(76, nextBottom) / nextFs + 0.5).toFixed(3)}rem`;
        });
        resizeObserver.observe(hdr);
    }
    setTimeout(() => {
        if (resizeObserver) resizeObserver.disconnect();
        notif.remove();
    }, 5000);
}

function escapeHtml(value) {
    const text = value == null ? '' : String(value);
    return text.replace(/[&<>"'`]/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '`': '&#96;'
    }[char] || char));
}

function renderExamRichText(value) {
    const escaped = escapeHtml(value);
    if (!escaped) return '';

    return escaped
        .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
        .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
        .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
        .replace(/\[(?:ar|arabic)\]([\s\S]*?)\[\/(?:ar|arabic)\]/gi, '<span class="rich-arabic">$1</span>')
        .replace(/\r?\n/g, '<br>');
}

function escapeAttribute(value) {
    return escapeHtml(value).replace(/\n/g, '&#10;');
}

function sanitizeMediaUrl(rawUrl, options = {}) {
    const { allowDataImage = false, allowBlob = false } = options;
    const value = rawUrl == null ? '' : String(rawUrl).trim();
    if (!value) {
        return '';
    }

    if (allowDataImage && /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value)) {
        return value;
    }

    if (allowBlob && value.startsWith('blob:')) {
        return value;
    }

    if (/^(\/|\.\/|\.\.\/)/.test(value)) {
        return value;
    }

    try {
        const parsed = new URL(value, window.location.origin);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch (error) {
        return '';
    }

    return '';
}

function extractYouTubeId(url) {
    if (!url) return null;
    const patterns = [
        /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
        /youtu\.be\/([a-zA-Z0-9_-]{11})/,
        /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/
    ];
    for (const pattern of patterns) {
        const match = String(url).match(pattern);
        if (match) return match[1];
    }
    return null;
}

function renderQuestionImage(url, alt = 'Question image', extraAttributes = '') {
    const safeUrl = sanitizeMediaUrl(url);
    if (!safeUrl) {
        return '';
    }
    const hasZoomAttribute = /\sdata-(?:no-)?zoom\s*=/.test(extraAttributes || '');
    const zoomAttribute = hasZoomAttribute ? '' : ' data-zoomable="true"';
    return `<img src="${escapeAttribute(safeUrl)}" class="question-image" alt="${escapeAttribute(alt)}"${zoomAttribute}${extraAttributes}>`;
}

function renderQuestionVideo(url) {
    const videoId = extractYouTubeId(url);
    if (!videoId) {
        return '';
    }
    return `
        <div class="question-video">
            <iframe src="https://www.youtube.com/embed/${escapeAttribute(videoId)}" allowfullscreen></iframe>
        </div>
    `;
}

function renderQuestionAudio(url, wrapperStyle = '', audioStyle = '') {
    const safeUrl = sanitizeMediaUrl(url);
    if (!safeUrl) {
        return '';
    }

    const wrapperAttr = wrapperStyle ? ` style="${escapeAttribute(wrapperStyle)}"` : '';
    const audioAttr = audioStyle ? ` style="${escapeAttribute(audioStyle)}"` : '';
    return `
        <div class="question-audio"${wrapperAttr}>
            <audio controls${audioAttr}>
                <source src="${escapeAttribute(safeUrl)}" type="audio/mpeg">
                <source src="${escapeAttribute(safeUrl)}" type="audio/wav">
                <source src="${escapeAttribute(safeUrl)}" type="audio/ogg">
                Your browser does not support the audio element.
            </audio>
        </div>
    `;
}


// ============================================================================
// INDEXEDDB STORAGE MANAGER
// ============================================================================

class ExamStorageManager {
    constructor() {
        this.dbName = 'ExamSystemDB';
        this.storeName = 'answers';
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 1);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                console.log('📦 IndexedDB initialized');
                resolve();
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    const store = db.createObjectStore(this.storeName, { keyPath: 'question_id' });
                    store.createIndex('session_id', 'session_id', { unique: false });
                    store.createIndex('synced', 'synced', { unique: false });
                    store.createIndex('timestamp', 'timestamp', { unique: false });
                }
            };
        });
    }

    async saveAnswerLocal(sessionId, questionId, answerData) {
        return this.saveAnswer(sessionId, questionId, answerData, false);
    }

    async saveAnswer(sessionId, questionId, answerData, synced = true) {
        if (!this.db) return;

        const transaction = this.db.transaction([this.storeName], 'readwrite');
        const store = transaction.objectStore(this.storeName);

        const record = {
            question_id: questionId,
            session_id: sessionId,
            answer_data: answerData,
            timestamp: Date.now(),
            synced: synced,
            retry_count: 0
        };

        return new Promise((resolve, reject) => {
            const request = store.put(record);
            request.onsuccess = () => {
                // console.log(`💾 Answer saved locally for question ${questionId}`);
                resolve();
            };
            request.onerror = () => reject(request.error);
        });
    }

    async getUnsyncedAnswers(sessionId) {
        if (!this.db) return [];

        const transaction = this.db.transaction([this.storeName], 'readonly');
        const store = transaction.objectStore(this.storeName);

        return new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => {
                const allRecords = request.result;
                const unsynced = allRecords.filter(r =>
                    !r.synced && r.session_id === sessionId
                );
                resolve(unsynced);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async markAsSynced(questionIds) {
        if (!this.db || questionIds.length === 0) return;

        const transaction = this.db.transaction([this.storeName], 'readwrite');
        const store = transaction.objectStore(this.storeName);

        for (const qid of questionIds) {
            const getRequest = store.get(qid);
            getRequest.onsuccess = () => {
                const record = getRequest.result;
                if (record) {
                    record.synced = true;
                    record.synced_at = Date.now();
                    store.put(record);
                }
            };
        }

        return new Promise((resolve) => {
            transaction.oncomplete = () => {
                console.log(`✅ Marked ${questionIds.length} answers as synced`);
                resolve();
            };
        });
    }

    async clearSessionAnswers(sessionId) {
        if (!this.db) return;

        const transaction = this.db.transaction([this.storeName], 'readwrite');
        const store = transaction.objectStore(this.storeName);
        const index = store.index('session_id');

        return new Promise((resolve) => {
            const request = index.openCursor(IDBKeyRange.only(sessionId));
            request.onsuccess = (e) => {
                const cursor = e.target.result;
                if (cursor) {
                    cursor.delete();
                    cursor.continue();
                } else {
                    console.log(`🧹 Cleared local answers for session ${sessionId}`);
                    resolve();
                }
            };
        });
    }
}
