/**
 * UI Components - Common UI utilities
 */
const UIComponents = {
    showToast(message, type = 'info', duration = 4000, title = '') {
        if (typeof document === 'undefined' || !document.body) {
            return null;
        }

        const iconMap = {
            success: 'fa-check-circle',
            error: 'fa-times-circle',
            danger: 'fa-times-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };

        const rawType = typeof type === 'string' ? type.trim().toLowerCase() : 'info';
        const safeType = Object.prototype.hasOwnProperty.call(iconMap, rawType) ? rawType : 'info';
        const safeDuration = (duration === undefined || duration === null || duration === '')
            ? 4000
            : (Number.isFinite(Number(duration)) && Number(duration) >= 0 ? Number(duration) : 4000);

        if (!document.getElementById('ui-toast-styles')) {
            const style = document.createElement('style');
            style.id = 'ui-toast-styles';
            style.textContent = `
                .ui-toast-container {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    z-index: 950;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                    pointer-events: none;
                    max-width: min(420px, calc(100vw - 32px));
                }
                .ui-toast {
                    position: relative;
                    min-width: min(320px, 100%);
                    max-width: 100%;
                    padding: 0;
                    border-radius: 12px;
                    color: var(--on-accent, #111111);
                    pointer-events: auto;
                    animation: toastSlideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1);
                    box-shadow: 0 8px 32px rgba(0,0,0,0.3), 0 2px 8px rgba(0,0,0,0.2);
                    display: flex;
                    align-items: stretch;
                    overflow: hidden;
                    border: 1px solid transparent;
                }
                .ui-toast .toast-icon {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1rem;
                    font-size: 1.25rem;
                    flex-shrink: 0;
                }
                .ui-toast .toast-body {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    gap: 2px;
                    padding: 0.9rem 0.5rem;
                    min-width: 0;
                }
                .ui-toast .toast-title {
                    color: inherit;
                    font-size: 0.95rem;
                    font-weight: 700;
                    line-height: 1.3;
                    margin: 0;
                    word-break: break-word;
                }
                .ui-toast .toast-message {
                    color: inherit;
                    font-size: 0.9rem;
                    font-weight: 500;
                    line-height: 1.4;
                    word-break: break-word;
                }
                .ui-toast .toast-close {
                    background: transparent;
                    border: none;
                    color: currentColor;
                    opacity: 0.75;
                    padding: 1rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    display: flex;
                    align-items: center;
                    flex-shrink: 0;
                }
                .ui-toast .toast-close:hover {
                    opacity: 1;
                }
                .ui-toast .toast-close:focus-visible {
                    outline: 2px solid currentColor;
                    outline-offset: -4px;
                    opacity: 1;
                }
                .ui-toast .toast-progress {
                    position: absolute;
                    bottom: 0;
                    left: 0;
                    height: 3px;
                    background: currentColor;
                    opacity: 0.4;
                    animation-name: toastProgress;
                    animation-timing-function: linear;
                    animation-fill-mode: forwards;
                }
                .ui-toast-success {
                    background: var(--status-green, #C6F36B);
                }
                .ui-toast-error,
                .ui-toast-danger {
                    background: var(--status-red, #FF5A4E);
                }
                .ui-toast-warning {
                    background: var(--status-amber, #F7941D);
                }
                .ui-toast-info {
                    background: var(--status-teal, #1A1A1A);
                }
                @keyframes toastSlideIn {
                    from { transform: translateX(100%) scale(0.9); opacity: 0; }
                    to { transform: translateX(0) scale(1); opacity: 1; }
                }
                @keyframes toastSlideOut {
                    from { transform: translateX(0) scale(1); opacity: 1; }
                    to { transform: translateX(100%) scale(0.9); opacity: 0; }
                }
                @keyframes toastProgress {
                    from { width: 100%; }
                    to { width: 0%; }
                }
            `;
            document.head.appendChild(style);
        }

        let container = document.querySelector('.ui-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'ui-toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `ui-toast ui-toast-${safeType}`;
        toast.setAttribute('role', safeType === 'error' || safeType === 'danger' ? 'alert' : 'status');
        toast.innerHTML = `
            <div class="toast-icon">
                <i class="fas ${iconMap[safeType]}"></i>
            </div>
            <div class="toast-body">
                <span class="toast-message" style="color: inherit;"></span>
            </div>
            <button class="toast-close" type="button" aria-label="Tutup notifikasi">
                <i class="fas fa-times"></i>
            </button>
            ${safeDuration > 0 ? '<div class="toast-progress"></div>' : ''}
        `;

        const bodyEl = toast.querySelector('.toast-body');
        const messageEl = toast.querySelector('.toast-message');
        const safeTitle = title == null ? '' : String(title);
        if (bodyEl && safeTitle.trim().length > 0) {
            const titleEl = document.createElement('div');
            titleEl.className = 'toast-title';
            titleEl.style.color = 'inherit';
            titleEl.textContent = safeTitle;
            bodyEl.insertBefore(titleEl, messageEl);
        }
        if (messageEl) {
            messageEl.textContent = message == null ? '' : String(message);
        }

        const dismiss = () => {
            if (toast.dataset && toast.dataset.dismissed === '1') return;
            if (toast.dataset) toast.dataset.dismissed = '1';
            toast.style.animation = 'toastSlideOut 0.3s ease forwards';
            setTimeout(() => {
                if (toast.parentNode) toast.remove();
            }, 300);
        };

        const closeBtn = toast.querySelector('.toast-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', dismiss);
        }

        container.appendChild(toast);

        if (safeDuration > 0) {
            const progressEl = toast.querySelector('.toast-progress');
            if (progressEl) {
                progressEl.style.animationDuration = `${safeDuration}ms`;
            }
            setTimeout(dismiss, safeDuration);
        }

        return toast;
    },

    // ============== SUBJECTS (BIDANG STUDI) ==============
    // NOTE: Subjects methods moved to ApiClient class

    async confirmDialog(message, title = 'Konfirmasi') {
        return showConfirm(message);
    }
};

window.UIComponents = UIComponents;

/**
 * Global compatibility adapters for toast & shared utilities
 */
window.showToast = function (a, b, c) {
    if (
        typeof b === 'string' &&
        b.length > 0 &&
        !['success', 'error', 'danger', 'warning', 'info'].includes(b.toLowerCase())
    ) {
        return UIComponents.showToast(b, typeof c === 'string' ? c : 'success', 4000, a);
    }
    return UIComponents.showToast(
        a,
        typeof b === 'string' ? b : 'info',
        typeof c === 'number' ? c : 4000
    );
};

window.Toast = {
    show(options = {}, type = 'info', duration = 5000, title = '') {
        if (options && typeof options === 'object' && !Array.isArray(options)) {
            const {
                type: optType = 'info',
                title: optTitle = '',
                message: optMessage = '',
                duration: optDuration = 5000
            } = options;
            return UIComponents.showToast(optMessage, optType, optDuration, optTitle);
        }
        return UIComponents.showToast(options, type, duration, title);
    },
    dismiss(toast) {
        if (toast && typeof toast.remove === 'function') {
            toast.remove();
        }
    },
    success(message, title = 'Berhasil', duration = 4000) {
        return UIComponents.showToast(message, 'success', duration, title);
    },
    error(message, title = 'Error', duration = 6000) {
        return UIComponents.showToast(message, 'error', duration, title);
    },
    warning(message, title = 'Perhatian', duration = 5000) {
        return UIComponents.showToast(message, 'warning', duration, title);
    },
    info(message, title = 'Info', duration = 4000) {
        return UIComponents.showToast(message, 'info', duration, title);
    }
};

if (typeof ApiClient !== 'undefined' && ApiClient.prototype) {
    ApiClient.prototype.showToast = (m, t, d, title) => UIComponents.showToast(m, t, d, title);
}
if (typeof api !== 'undefined' && api) {
    api.showToast = (m, t, d, title) => UIComponents.showToast(m, t, d, title);
} else if (typeof window !== 'undefined' && window.api) {
    window.api.showToast = (m, t, d, title) => UIComponents.showToast(m, t, d, title);
}

window.escapeHtml = function (value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"'`]/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '`': '&#96;'
    }[char] || char));
};

window.formatDate = function (dateStr, options) {
    if (dateStr === null || dateStr === undefined || (typeof dateStr === 'string' && dateStr.trim() === '')) {
        return '-';
    }
    const date = dateStr instanceof Date ? dateStr : new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
        return '-';
    }
    const defaultOptions = {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };
    const mergedOptions = options && typeof options === 'object'
        ? { ...defaultOptions, ...options }
        : defaultOptions;
    try {
        return date.toLocaleDateString('id-ID', mergedOptions);
    } catch (_) {
        return '-';
    }
};

/**
 * Auth helpers
 */
async function checkAuthAndRedirect(allowedRoles = ['developer', 'admin', 'teacher', 'student', 'guruplus']) {
    try {
        const user = await api.getMe();
        const normalizedAllowedRoles = new Set(allowedRoles);
        if (normalizedAllowedRoles.has('student')) {
            normalizedAllowedRoles.add('guruplus');
        }
        if (normalizedAllowedRoles.has('admin')) {
            normalizedAllowedRoles.add('developer');
        }
        if (!user || !normalizedAllowedRoles.has(user.role)) {
            const currentPath = window.location.pathname;
            if (currentPath.startsWith('/student')) {
                window.location.href = '/student/';
            } else {
                window.location.href = '/admin/';
            }
            return null;
        }
        return user;
    } catch (error) {
        const currentPath = window.location.pathname;
        if (currentPath.startsWith('/student')) {
            window.location.href = '/student/';
        } else {
            window.location.href = '/admin/';
        }
        return null;
    }
}

/**
 * Global apiRequest wrapper function
 * Provides a simple wrapper around api.request() for backward compatibility
 * Used by admin pages like system-monitor.html and security-dashboard.html
 *
 * @param {string} endpoint - API endpoint (e.g., '/api/monitoring/system/metrics')
 * @param {string} method - HTTP method (default: 'GET')
 * @param {object} data - Request payload (default: null)
 * @returns {Promise} API response
 */
function normalizeApiEndpoint(endpoint) {
    let cleanEndpoint = String(endpoint || '').trim();
    if (!cleanEndpoint) return '/';
    if (cleanEndpoint.startsWith(window.location.origin)) {
        cleanEndpoint = cleanEndpoint.slice(window.location.origin.length);
    }
    if (cleanEndpoint.startsWith('/api')) {
        cleanEndpoint = cleanEndpoint.substring(4);
    }
    if (!cleanEndpoint.startsWith('/')) {
        cleanEndpoint = `/${cleanEndpoint}`;
    }
    return cleanEndpoint;
}

async function apiRequest(endpoint, method = 'GET', data = null) {
    const cleanEndpoint = normalizeApiEndpoint(endpoint);
    return api.request(method, cleanEndpoint, data);
}

async function apiRequestRaw(endpoint, options = {}) {
    const cleanEndpoint = normalizeApiEndpoint(endpoint);
    const method = String(options.method || 'GET').toUpperCase();
    return api.requestRaw(method, cleanEndpoint, {
        data: options.data,
        body: options.body,
        headers: options.headers,
        timeoutMs: options.timeoutMs
    });
}

window.apiRequestRaw = apiRequestRaw;

/**
 * Global Keyboard Shortcuts
 * Available on all admin pages
 *
 * Ctrl+Shift+Alt+K = Toggle APK Token section (only on settings page)
 * Ctrl+Shift+Alt+F = Toggle Freeze section (only on settings page)
 */
/**
 * UNIFIED KEYBOARD SHORTCUTS HANDLER
 * Uses e.code for better hardware compatibility
 */
(function initUnifiedShortcuts() {
    apiDebug('%c[API.JS] Unified Shortcuts v3 (Physical Keys)', 'color: #ff9900; font-weight: bold');

    let apkTokenVisible = false;
    let freezeSectionVisible = false;

    // Helper function to check admin role
    function checkAdmin() {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        if (!user || !user.role) return false;
        const role = user.role.toLowerCase();
        return role === 'admin' || role === 'developer';
    }

    // ACTION: Toggle APK Token Section
    window.toggleApkSection = function () {
        apiDebug('[API.JS] toggleApkSection called');

        if (!checkAdmin()) {
            apiDebug('[API.JS] toggleApkSection: User is not admin');
            if (typeof showToast === 'function') showToast('Akses ditolak: Hanya admin', 'error');
            return;
        }

        const apkSection = document.getElementById('apk-token-section');
        apiDebug('[API.JS] APK Section element:', apkSection ? 'found' : 'not found');

        if (apkSection) {
            if (apkSection.style.display === 'none' || !apkTokenVisible) {
                apiDebug('[API.JS] Action: Show APK Token');
                apkSection.style.display = 'block';
                apkSection.style.animation = 'slideDown 0.3s ease-out';
                apkTokenVisible = true;
                apkSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (typeof showAlert === 'function') {
                    showAlert('Mode Keamanan APK Token diaktifkan!', 'warning');
                } else if (typeof showToast === 'function') {
                    showToast('APK Token Section ditampilkan!', 'warning');
                }
            } else {
                apiDebug('[API.JS] Action: Hide APK Token');
                apkSection.style.display = 'none';
                apkTokenVisible = false;
                if (typeof showToast === 'function') showToast('APK Token disembunyikan', 'info');
            }
        } else {
            apiDebug('[API.JS] APK Token section not found');
            if (window.location.pathname.includes('/admin/settings.html')) {
                if (typeof showToast === 'function') showToast('Element tidak ditemukan. Refresh halaman.', 'error');
            } else {
                if (typeof showToast === 'function') showToast('Fitur ini hanya ada di halaman Pengaturan', 'warning');
            }
        }
    };

    // ACTION: Toggle Freeze Section (hidden emergency panel)
    window.toggleFreezeSection = function () {
        apiDebug('[API.JS] toggleFreezeSection called');

        if (!checkAdmin()) {
            apiDebug('[API.JS] toggleFreezeSection: User is not admin');
            if (typeof showToast === 'function') showToast('Akses ditolak: Hanya admin', 'error');
            return;
        }

        const freezeSection = document.getElementById('freeze-mode-section');
        apiDebug('[API.JS] Freeze Section element:', freezeSection ? 'found' : 'not found');

        if (freezeSection) {
            if (freezeSection.style.display === 'none' || !freezeSectionVisible) {
                freezeSection.style.display = 'block';
                freezeSection.style.animation = 'slideDown 0.3s ease-out';
                freezeSectionVisible = true;
                freezeSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (typeof showAlert === 'function') {
                    showAlert('Panel Freeze Mode ditampilkan!', 'warning');
                } else if (typeof showToast === 'function') {
                    showToast('Panel Freeze ditampilkan', 'warning');
                }
            } else {
                freezeSection.style.display = 'none';
                freezeSectionVisible = false;
                if (typeof showToast === 'function') showToast('Panel Freeze disembunyikan', 'info');
            }
        } else if (typeof showToast === 'function') {
            showToast('Fitur Freeze hanya ada di halaman Pengaturan', 'warning');
        }
    };

    // KEYBOARD HANDLER - Using CAPTURE phase (true) to intercept before other handlers
    // IMPORTANT: Wait for DOM ready to ensure sidebar elements exist
    function initKeyboardShortcuts() {
        apiDebug('%c[API.JS] 🎹 Initializing keyboard shortcuts...', 'color: #00ffff; font-weight: bold');

        document.addEventListener('keydown', function (e) {
            // Filter for Admin Shortcuts: Ctrl + Shift + Alt + (Key)
            if (e.ctrlKey && e.shiftKey && e.altKey) {

                // Debug logging
                apiDebug('%c[API.JS] ⌨️ Ctrl+Shift+Alt combo detected, key:', e.code, 'color: #ffff00; font-weight: bold');

                // Check Admin - with feedback
                if (!checkAdmin()) {
                    apiDebug('[API.JS] User is not admin, shortcut ignored');
                    return;
                }

                // Handle K (Physical Key) - Toggle APK Token Section
                if (e.code === 'KeyK') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    apiDebug('%c[API.JS] 🔑 Shortcut: Ctrl+Shift+Alt+K triggered', 'color: #ff00ff; font-weight: bold');
                    window.toggleApkSection();
                    return false;
                }

                // Handle F (Physical Key) - Toggle Freeze Section
                if (e.code === 'KeyF') {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    apiDebug('%c[API.JS] 🔑 Shortcut: Ctrl+Shift+Alt+F triggered', 'color: #ff4d6d; font-weight: bold');
                    window.toggleFreezeSection();
                    return false;
                }
            }
        }, true); // CAPTURE PHASE - intercept events before they reach other handlers

        apiDebug('%c[API.JS] ✅ Keyboard shortcuts initialized', 'color: #00ff00; font-weight: bold');
    }

    // Wait for DOM ready before attaching keyboard listeners
    apiDebug('%c[API.JS] 📌 Document readyState:', document.readyState, 'color: #ff9900; font-weight: bold');
    if (document.readyState === 'loading') {
        apiDebug('%c[API.JS] ⏳ Waiting for DOMContentLoaded...', 'color: #ff9900; font-weight: bold');
        document.addEventListener('DOMContentLoaded', () => {
            apiDebug('%c[API.JS] ✅ DOMContentLoaded fired, initializing shortcuts', 'color: #00ff00; font-weight: bold');
            initKeyboardShortcuts();
        });
    } else {
        // DOM already loaded, init immediately
        apiDebug('%c[API.JS] ⚡ DOM already ready, initializing shortcuts immediately', 'color: #00ff00; font-weight: bold');
        initKeyboardShortcuts();
    }

    apiDebug('%c[API.JS] ✅ Shortcuts v3 initialization complete', 'color: #00ff00; font-weight: bold');
})();

// Add required animation styles
const globalStyleSheet = document.createElement('style');
globalStyleSheet.textContent = `
    @keyframes fadeIn {
        from { opacity: 0; transform: translateY(-10px); }
        to { opacity: 1; transform: translateY(0); }
    }
`;
document.head.appendChild(globalStyleSheet);
