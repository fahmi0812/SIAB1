/**
 * AUTO-GENERATED FILE.
 * Source modules: static/js/modern-modals/modules/*.js
 * Use scripts/build_modern_modals_bundle.sh after editing modules.
 */

/* ===== Module: 00-styles-utilities-static-modal.js ===== */

/**
 * MODERN MODAL LIBRARY v2.1 - STANDALONE (No Bootstrap Required)
 * Universal replacements for confirm(), alert(), prompt()
 * Premium glassmorphism design, smooth animations
 * 
 * Usage:
 *   await showConfirm('Delete this item?')
 *   await showAlert('Success!', 'success')
 *   const input = await showPrompt('Enter name:', 'John Doe')
 */

// ============================================
// MODAL STYLES (Injected once on load)
// ============================================
(function injectModalStyles() {
    if (typeof document === 'undefined' || document.getElementById('modern-modal-styles')) return;

    const styles = document.createElement('style');
    styles.id = 'modern-modal-styles';
    styles.textContent = `
        /* Modal Overlay */
        .modern-modal-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(30, 32, 30, 0.58);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 999999 !important;
            opacity: 0;
            visibility: hidden;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            pointer-events: auto !important;
        }
        
        .modern-modal-overlay.active {
            opacity: 1;
            visibility: visible;
        }
        
        /* Modal Container */
        .modern-modal {
            background: var(--bg-surface);
            border: 1px solid var(--border-subtle);
            border-radius: 20px;
            box-shadow: var(--shadow-md, 0 6px 18px rgba(30, 32, 30, 0.12));
            min-width: 380px;
            max-width: 480px;
            width: 90%;
            transform: scale(0.95) translateY(10px);
            transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
            overflow: hidden;
            pointer-events: auto !important;
        }
        
        .modern-modal-overlay.active .modern-modal {
            transform: scale(1) translateY(0);
        }
        
        /* Modal Header */
        .modern-modal-header {
            padding: 24px 24px 16px;
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 16px;
        }
        
        .modern-modal-title {
            font-size: 1.125rem;
            font-weight: 700;
            color: var(--text-primary);
            display: flex;
            align-items: center;
            gap: 14px;
            margin: 0;
            line-height: 1.4;
        }
        
        .modern-modal-title .icon {
            font-size: 1.5rem;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            background: var(--bg-surface-alt);
            border-radius: 12px;
            border: 1px solid var(--border-subtle);
            flex-shrink: 0;
        }
        
        .modern-modal-close {
            background: var(--bg-surface-alt);
            border: 1px solid var(--border-subtle);
            color: var(--text-secondary);
            width: 36px;
            height: 36px;
            border-radius: 10px;
            cursor: pointer !important;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s;
            font-size: 20px;
            flex-shrink: 0;
            pointer-events: auto !important;
        }
        
        .modern-modal-close:hover {
            background: var(--status-red-soft);
            border-color: var(--status-red);
            color: var(--status-red);
            transform: rotate(90deg);
        }
        
        /* Modal Body */
        .modern-modal-body {
            padding: 8px 24px 24px;
            color: var(--text-secondary);
            font-size: 0.95rem;
            line-height: 1.7;
        }
        
        .modern-modal-body strong {
            color: var(--cta-primary);
            font-weight: 600;
        }
        
        /* Modal Footer */
        .modern-modal-footer {
            padding: 16px 24px 24px;
            display: flex;
            justify-content: flex-end;
            gap: 12px;
            background: var(--bg-surface-alt);
            border-top: 1px solid var(--border-subtle);
        }
        
        /* Buttons */
        .modern-modal-btn {
            padding: 12px 24px;
            border-radius: 12px;
            border: none;
            font-size: 0.9rem;
            font-weight: 600;
            cursor: pointer !important;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
            pointer-events: auto !important;
            position: relative;
        }
        
        .modern-modal-btn:focus-visible,
        .modern-modal-close:focus-visible {
            outline: none;
            box-shadow: var(--focus-ring);
        }

        .modern-modal-btn:active {
            transform: scale(0.97);
        }
        
        .modern-modal-btn-secondary {
            background: var(--bg-surface);
            color: var(--text-primary);
            border: 1px solid var(--border-subtle);
        }
        
        .modern-modal-btn-secondary:hover {
            background: var(--bg-surface-hover);
            color: var(--text-primary);
        }
        
        .modern-modal-btn-primary {
            background: var(--cta-primary);
            color: var(--on-accent);
            box-shadow: var(--shadow-primary);
        }
        
        .modern-modal-btn-primary:hover {
            background: var(--cta-primary-hover);
            transform: translateY(-2px);
            box-shadow: var(--shadow-sm, 0 2px 6px rgba(30, 32, 30, 0.12));
        }
        
        .modern-modal-btn-danger {
            background: var(--status-red);
            color: var(--on-accent);
            box-shadow: var(--shadow-xs, 0 1px 2px rgba(30, 32, 30, 0.08));
        }
        
        .modern-modal-btn-danger:hover {
            transform: translateY(-2px);
            box-shadow: var(--shadow-sm, 0 2px 6px rgba(30, 32, 30, 0.12));
        }
        
        .modern-modal-btn-success {
            background: var(--status-green);
            color: var(--on-accent);
            box-shadow: var(--shadow-xs, 0 1px 2px rgba(30, 32, 30, 0.08));
        }
        
        .modern-modal-btn-success:hover {
            transform: translateY(-2px);
            box-shadow: var(--shadow-sm, 0 2px 6px rgba(30, 32, 30, 0.12));
        }
        
        .modern-modal-btn-warning {
            background: var(--status-amber);
            color: var(--on-accent);
            box-shadow: var(--shadow-xs, 0 1px 2px rgba(30, 32, 30, 0.08));
        }
        
        .modern-modal-btn-warning:hover {
            transform: translateY(-2px);
            box-shadow: var(--shadow-sm, 0 2px 6px rgba(30, 32, 30, 0.12));
        }
        
        /* Input field */
        .modern-modal-input {
            width: 100%;
            padding: 14px 18px;
            background: var(--bg-surface-alt);
            border: 1px solid var(--border-subtle);
            border-radius: 12px;
            color: var(--text-primary);
            font-size: 0.95rem;
            margin-top: 16px;
            transition: all 0.2s;
        }
        
        .modern-modal-input:focus {
            outline: none;
            border-color: var(--cta-primary);
            box-shadow: var(--focus-ring);
            background: var(--bg-surface);
        }
        
        .modern-modal-input::placeholder {
            color: var(--text-muted);
        }
        
        /* Type variants - Header backgrounds */
        .modern-modal.type-primary .modern-modal-header {
            background: var(--cta-primary-soft);
        }

        .modern-modal.type-primary .modern-modal-title .icon {
            background: var(--bg-surface);
            border-color: var(--cta-primary);
            color: var(--cta-primary);
        }

        .modern-modal.type-danger .modern-modal-header,
        .modern-modal.type-error .modern-modal-header {
            background: var(--status-red-soft);
        }
        
        .modern-modal.type-danger .modern-modal-title .icon,
        .modern-modal.type-error .modern-modal-title .icon {
            background: var(--bg-surface);
            border-color: var(--status-red);
        }
        
        .modern-modal.type-warning .modern-modal-header {
            background: var(--status-amber-soft);
        }
        
        .modern-modal.type-warning .modern-modal-title .icon {
            background: var(--bg-surface);
            border-color: var(--status-amber);
        }
        
        .modern-modal.type-success .modern-modal-header {
            background: var(--status-green-soft);
        }
        
        .modern-modal.type-success .modern-modal-title .icon {
            background: var(--bg-surface);
            border-color: var(--status-green);
        }
        
        .modern-modal.type-info .modern-modal-header {
            background: var(--status-teal-soft);
        }
        
        .modern-modal.type-info .modern-modal-title .icon {
            background: var(--bg-surface);
            border-color: var(--status-teal);
        }

        .modern-modal-title .icon i { font-size: 1.25rem; }
        .modern-modal.type-primary .modern-modal-title .icon { color: var(--cta-primary); }
        .modern-modal.type-danger .modern-modal-title .icon,
        .modern-modal.type-error .modern-modal-title .icon { color: var(--status-red); }
        .modern-modal.type-warning .modern-modal-title .icon { color: var(--status-amber); }
        .modern-modal.type-success .modern-modal-title .icon { color: var(--status-green); }
        .modern-modal.type-info .modern-modal-title .icon { color: var(--status-teal); }
    `;
    document.head.appendChild(styles);
})();

// ============================================
// UTILITY FUNCTIONS
// ============================================
function escapeModalHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeInlineStyleAttr(rawStyle) {
    if (!rawStyle) return '';
    const lower = String(rawStyle).toLowerCase();
    if (lower.includes('url(') || lower.includes('expression') || lower.includes('javascript:') || lower.includes('<') || lower.includes('>')) {
        return '';
    }
    const allowedProps = new Set([
        'color',
        'margin',
        'margin-top',
        'margin-bottom',
        'margin-left',
        'margin-right',
        'font-weight',
        'font-size'
    ]);
    const kept = [];
    String(rawStyle).split(';').forEach((decl) => {
        const idx = decl.indexOf(':');
        if (idx <= 0) return;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        const val = decl.slice(idx + 1).trim();
        if (allowedProps.has(prop) && val && !/[{}()<>]/.test(val.replace(/var\(--[a-z0-9-]+\)/gi, ''))) {
            kept.push(`${prop}: ${val}`);
        }
    });
    return kept.join('; ');
}

function sanitizeModalMessage(message, allowHtml = true) {
    const raw = String(message == null ? '' : message);
    if (!allowHtml) {
        return escapeModalHtml(raw).replace(/\r?\n/g, '<br>');
    }

    const withLineBreaks = raw.replace(/\r?\n/g, '<br>');

    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        const tpl = document.createElement('template');
        if (tpl && 'content' in tpl && tpl.content && typeof tpl.content.childNodes !== 'undefined') {
            tpl.innerHTML = withLineBreaks;
            const allowedTags = new Set([
                'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'P', 'DIV', 'SPAN', 'SMALL', 'CODE', 'UL', 'OL', 'LI'
            ]);
            const blockedTags = new Set([
                'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'TITLE'
            ]);

            const serializeNode = (node) => {
                if (!node) return '';
                if (node.nodeType === 3) {
                    return escapeModalHtml(node.nodeValue);
                }
                if (node.nodeType !== 1) {
                    return '';
                }
                const tag = String(node.tagName || '').toUpperCase();
                if (blockedTags.has(tag)) {
                    return '';
                }
                let childrenHtml = '';
                if (node.childNodes && node.childNodes.length) {
                    for (let i = 0; i < node.childNodes.length; i++) {
                        childrenHtml += serializeNode(node.childNodes[i]);
                    }
                }
                if (!allowedTags.has(tag)) {
                    return childrenHtml;
                }
                const lowerTag = tag.toLowerCase();
                if (lowerTag === 'br') {
                    return '<br>';
                }
                const rawStyle = typeof node.getAttribute === 'function' ? node.getAttribute('style') : '';
                const safeStyle = sanitizeInlineStyleAttr(rawStyle);
                const stylePart = safeStyle ? ` style="${escapeModalHtml(safeStyle)}"` : '';
                return `<${lowerTag}${stylePart}>${childrenHtml}</${lowerTag}>`;
            };

            let out = '';
            for (let i = 0; i < tpl.content.childNodes.length; i++) {
                out += serializeNode(tpl.content.childNodes[i]);
            }
            return out;
        }
    }

    return escapeModalHtml(withLineBreaks)
        .replace(/&lt;br\s*\/?&gt;/gi, '<br>')
        .replace(/&lt;(\/?(?:strong|b|em|i|u))&gt;/gi, '<$1>');
}
function createModal(content, type = 'info') {
    const overlay = document.createElement('div');
    overlay.className = 'modern-modal-overlay';
    overlay.innerHTML = `<div class="modern-modal type-${type}">${content}</div>`;
    document.body.appendChild(overlay);

    // Force reflow then add active class for animation
    requestAnimationFrame(() => {
        overlay.classList.add('active');
    });

    return overlay;
}

function closeModal(overlayOrId, callback) {
    let overlay = overlayOrId;
    if (typeof overlayOrId === 'string') {
        overlay = document.getElementById(overlayOrId);
    }

    if (!overlay) return;

    // Check if it's a static modal (exists in DOM initially) or dynamic
    const isStatic = overlay.id && document.getElementById(overlay.id) === overlay && !overlay.classList.contains('modern-modal-overlay');

    overlay.classList.remove('active');

    if (isStatic) {
        // Static modal: Just hide, don't remove
        setTimeout(() => {
            overlay.style.visibility = 'hidden';
            overlay.style.display = '';
            if (callback) callback();
        }, 300);
    } else {
        // Dynamic modal: Remove from DOM
        setTimeout(() => {
            overlay.remove();
            if (callback) callback();
        }, 300);
    }
}

// ============================================
// 5. STATIC MODAL SUPPORT (Legacy/HTML Modals)
// ============================================
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.style.visibility = '';
        modal.style.display = '';
        modal.classList.add('active');
    } else {
        console.error(`Modal with ID '${modalId}' not found.`);
    }
}

function closeStaticModalOverlay(overlay) {
    if (!overlay || (overlay.classList && overlay.classList.contains('modern-modal-overlay'))) {
        return;
    }
    if (overlay.classList) {
        overlay.classList.remove('active');
    }
    if (overlay.style && overlay.style.display === 'flex') {
        overlay.style.display = '';
    }
    if (typeof overlay.getAttribute === 'function' && overlay.getAttribute('aria-hidden') === 'false') {
        overlay.setAttribute('aria-hidden', 'true');
    }
}

(function bindStaticModalDismissHandlers() {
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
        return;
    }

    // Bubbling-phase backdrop click for static .modal-overlay.active (never touches .modern-modal-overlay)
    document.addEventListener('click', function (e) {
        const target = e && e.target;
        if (!target || typeof target.closest !== 'function') return;
        if (target.closest('.modern-modal-overlay')) return;

        const overlay = target.closest('.modal-overlay.active');
        if (!overlay || e.target !== overlay) return;
        if (overlay.dataset && overlay.dataset.staticBackdrop === 'true') return;
        if (typeof overlay.getAttribute === 'function' && overlay.getAttribute('data-static-backdrop') === 'true') return;

        closeStaticModalOverlay(overlay);
    }, false);

    // Bubbling-phase ESC handler for static .modal-overlay.active when no .modern-modal-overlay is active
    document.addEventListener('keydown', function (e) {
        if (!e || e.key !== 'Escape') return;
        if (typeof document.querySelector === 'function' && document.querySelector('.modern-modal-overlay.active')) {
            return;
        }
        if (typeof document.querySelectorAll !== 'function') return;

        const activeStaticModals = document.querySelectorAll('.modal-overlay.active');
        if (!activeStaticModals || activeStaticModals.length === 0) return;

        const topModal = activeStaticModals[activeStaticModals.length - 1];
        if (topModal && (!topModal.classList || !topModal.classList.contains('modern-modal-overlay'))) {
            closeStaticModalOverlay(topModal);
        }
    }, false);
})();

// ============================================

/* ===== Module: 10-confirm-and-alert.js ===== */

// 1. CONFIRM DIALOG (Replacement for confirm())
// ============================================
async function showConfirm(message, titleOrOptions = 'Konfirmasi', optionsParam = {}) {
    let title = titleOrOptions;
    let options = optionsParam;

    // Handle overloaded call: showConfirm(message, options)
    if (typeof titleOrOptions === 'object' && titleOrOptions !== null) {
        options = titleOrOptions;
        title = options.title || 'Konfirmasi';
    }

    const opts = (options && typeof options === 'object') ? options : {};
    const {
        confirmText = 'Ya, Lanjutkan',
        cancelText = 'Batal',
        type = 'warning', // primary, warning, danger, info, success
        allowHtml = true
    } = opts;

    const icons = {
        primary: '<i class="fas fa-circle-question" aria-hidden="true"></i>',
        warning: '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>',
        danger: '<i class="fas fa-trash" aria-hidden="true"></i>',
        info: '<i class="fas fa-circle-info" aria-hidden="true"></i>',
        success: '<i class="fas fa-circle-check" aria-hidden="true"></i>'
    };

    const btnClass = {
        primary: 'primary',
        warning: 'warning',
        danger: 'danger',
        info: 'primary',
        success: 'success'
    };

    return new Promise((resolve) => {
        const formattedMessage = sanitizeModalMessage(message, allowHtml);
        const safeTitle = escapeModalHtml(title == null ? 'Konfirmasi' : title);
        const safeCancelText = escapeModalHtml(cancelText);
        const safeConfirmText = escapeModalHtml(confirmText);
        const resolvedType = icons[type] ? type : 'warning';

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon">${icons[resolvedType]}</span>
                    ${safeTitle}
                </h3>
                <button class="modern-modal-close" data-action="close">&times;</button>
            </div>
            <div class="modern-modal-body">${formattedMessage}</div>
            <div class="modern-modal-footer">
                <button class="modern-modal-btn modern-modal-btn-secondary" data-action="cancel">
                    <i class="fas fa-times"></i> ${safeCancelText}
                </button>
                <button class="modern-modal-btn modern-modal-btn-${btnClass[resolvedType] || 'primary'}" data-action="confirm">
                    <i class="fas fa-check"></i> ${safeConfirmText}
                </button>
            </div>
        `;

        const overlay = createModal(content, resolvedType);
        let resolved = false;

        // ESC key closes
        const handleEsc = (e) => {
            if (e && e.key === 'Escape') {
                handleAction('close');
            }
        };

        const handleAction = (action) => {
            if (resolved) return;
            resolved = true;
            document.removeEventListener('keydown', handleEsc);
            closeModal(overlay, () => resolve(action === 'confirm'));
        };

        // Explicitly attach listeners to buttons
        const buttons = overlay.querySelectorAll('[data-action]');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                handleAction(action);
            });
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                handleAction('close');
            }
        });

        document.addEventListener('keydown', handleEsc);
    });
}

// Adapter for legacy custom-confirm.js callers
function showCustomConfirm(message, title = 'Konfirmasi', options = {}) {
    const opts = (options && typeof options === 'object') ? options : {};
    const mappedOptions = {
        ...opts,
        type: opts.destructive === true ? 'danger' : (opts.type || 'primary'),
        confirmText: opts.confirmText || 'Ya, Lanjutkan',
        cancelText: opts.cancelText || 'Batal',
        allowHtml: typeof opts.allowHtml === 'boolean' ? opts.allowHtml : false
    };
    return showConfirm(message, title || 'Konfirmasi', mappedOptions);
}

// ============================================
// 2. ALERT DIALOG (Replacement for alert())
// ============================================
async function showAlert(message, type = 'info', title = null) {
    const errorConfig = {
        icon: '<i class="fas fa-circle-xmark" aria-hidden="true"></i>',
        title: 'Error'
    };
    const configs = {
        success: { icon: '<i class="fas fa-circle-check" aria-hidden="true"></i>', title: 'Berhasil' },
        error: errorConfig,
        danger: errorConfig,
        warning: { icon: '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>', title: 'Peringatan' },
        info: { icon: '<i class="fas fa-circle-info" aria-hidden="true"></i>', title: 'Informasi' }
    };

    const config = configs[type] || configs.info;
    const modalType = configs[type] ? type : 'info';
    const modalTitle = title || config.title;

    return new Promise((resolve) => {
        const formattedMessage = sanitizeModalMessage(message, true);
        const safeTitle = escapeModalHtml(modalTitle);

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon">${config.icon}</span>
                    ${safeTitle}
                </h3>
                <button class="modern-modal-close" data-action="close">&times;</button>
            </div>
            <div class="modern-modal-body">${formattedMessage}</div>
            <div class="modern-modal-footer">
                <button class="modern-modal-btn modern-modal-btn-primary" data-action="close">
                    <i class="fas fa-check"></i> OK
                </button>
            </div>
        `;

        const overlay = createModal(content, modalType);
        let resolved = false;

        // ESC or Enter closes
        const handleKey = (e) => {
            if (e && (e.key === 'Escape' || e.key === 'Enter')) {
                close();
            }
        };

        const close = () => {
            if (resolved) return;
            resolved = true;
            document.removeEventListener('keydown', handleKey);
            closeModal(overlay, resolve);
        };

        // Explicitly attach listeners to buttons
        const buttons = overlay.querySelectorAll('[data-action]');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                if (action === 'close') {
                    close();
                }
            });
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                close();
            }
        });

        document.addEventListener('keydown', handleKey);
    });
}

if (typeof window !== 'undefined') {
    window.showConfirm = showConfirm;
    window.showCustomConfirm = showCustomConfirm;
    window.showAlert = showAlert;
}

// ============================================

/* ===== Module: 20-prompt-toast-bootstrap.js ===== */

// 3. PROMPT DIALOG (Replacement for prompt())
// ============================================
async function showPrompt(message, defaultValue = '', title = 'Input') {
    return new Promise((resolve) => {
        const inputId = 'prompt_input_' + Date.now();
        const safeTitle = escapeModalHtml(title == null ? 'Input' : title);
        const safeMessage = sanitizeModalMessage(message, false);

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon"><i class="fas fa-pen-to-square" aria-hidden="true"></i></span>
                    ${safeTitle}
                </h3>
                <button class="modern-modal-close" data-action="close">&times;</button>
            </div>
            <div class="modern-modal-body">
                ${safeMessage}
                <input type="text" class="modern-modal-input" id="${inputId}" placeholder="Ketik di sini..." />
            </div>
            <div class="modern-modal-footer">
                <button class="modern-modal-btn modern-modal-btn-secondary" data-action="cancel">
                    <i class="fas fa-times"></i> Batal
                </button>
                <button class="modern-modal-btn modern-modal-btn-primary" data-action="submit">
                    <i class="fas fa-check"></i> OK
                </button>
            </div>
        `;

        const overlay = createModal(content, 'info');
        const input = document.getElementById(inputId) || overlay.querySelector('.modern-modal-input');
        if (input) {
            input.value = defaultValue == null ? '' : String(defaultValue);
        }
        let resolved = false;

        const handleEsc = (e) => {
            if (e && e.key === 'Escape') {
                submit(null);
            }
        };

        const submit = (value) => {
            if (resolved) return;
            resolved = true;
            document.removeEventListener('keydown', handleEsc);
            closeModal(overlay, () => resolve(value));
        };

        // Explicitly attach listeners to buttons
        const buttons = overlay.querySelectorAll('[data-action]');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                if (action === 'submit') {
                    submit(input ? input.value : '');
                } else if (action === 'cancel' || action === 'close') {
                    submit(null);
                }
            });
        });

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                submit(null);
            }
        });

        if (input) {
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    submit(input.value);
                }
            });
        }

        document.addEventListener('keydown', handleEsc);

        // Auto-focus input
        setTimeout(() => {
            if (input) {
                input.focus();
                if (typeof input.select === 'function') {
                    input.select();
                }
            }
        }, 100);
    });
}

if (typeof window !== 'undefined') {
    window.showPrompt = showPrompt;
}

// ============================================
// 4. TOAST NOTIFICATION ADAPTER
// ============================================
(function registerShowToastAdapter() {
    const targetGlobal = typeof window !== 'undefined' ? window : globalThis;
    if (typeof targetGlobal.showToast === 'function') {
        return;
    }

    function normalizeToastArgs(a, b, c) {
        const knownTypes = new Set(['success', 'error', 'danger', 'warning', 'info']);
        let message = a == null ? '' : String(a);
        let type = 'info';
        let duration = 4000;

        if (typeof c === 'string' && knownTypes.has(c)) {
            const title = a == null ? '' : String(a);
            const body = b == null ? '' : String(b);
            message = title && body ? `${title}: ${body}` : (body || title);
            type = c;
        } else if (typeof b === 'number' && Number.isFinite(b)) {
            duration = b;
        } else {
            if (typeof b === 'string' && b.trim()) {
                type = knownTypes.has(b) ? b : 'info';
            }
            if (typeof c === 'number' && Number.isFinite(c)) {
                duration = c;
            }
        }
        return { message, type, duration };
    }

    function renderStandaloneToast(message, type, duration) {
        if (typeof document === 'undefined' || !document.body) return;

        if (!document.getElementById('modern-modal-toast-css')) {
            const styles = document.createElement('style');
            styles.id = 'modern-modal-toast-css';
            styles.textContent = `
                .modern-modal-toast-container {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    z-index: 10001;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .modern-modal-toast {
                    padding: 12px 18px;
                    border-radius: var(--radius-md, 12px);
                    color: var(--on-accent);
                    background: var(--status-teal);
                    box-shadow: var(--shadow-md, 0 6px 18px rgba(30, 32, 30, 0.12));
                    font-size: 0.925rem;
                    font-weight: 500;
                    line-height: 1.4;
                    max-width: 380px;
                    transform: translateX(120%);
                    transition: transform 0.25s ease, opacity 0.25s ease;
                    opacity: 0;
                }
                .modern-modal-toast.show {
                    transform: translateX(0);
                    opacity: 1;
                }
                .modern-modal-toast.type-success { background: var(--status-green); }
                .modern-modal-toast.type-error,
                .modern-modal-toast.type-danger { background: var(--status-red); }
                .modern-modal-toast.type-warning { background: var(--status-amber); }
                .modern-modal-toast.type-info { background: var(--status-teal); }
            `;
            document.head.appendChild(styles);
        }

        let container = document.querySelector('.modern-modal-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'modern-modal-toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `modern-modal-toast type-${type}`;
        toast.setAttribute('role', 'status');
        toast.textContent = message;
        container.appendChild(toast);

        const activate = () => toast.classList.add('show');
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(activate);
        } else {
            activate();
        }

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 250);
        }, duration);
    }

    targetGlobal.showToast = function showToast(a, b, c) {
        const { message, type, duration } = normalizeToastArgs(a, b, c);
        const ui = (typeof window !== 'undefined' && window.UIComponents && typeof window.UIComponents.showToast === 'function')
            ? window.UIComponents
            : (typeof UIComponents !== 'undefined' && UIComponents && typeof UIComponents.showToast === 'function' ? UIComponents : null);

        if (ui) {
            return ui.showToast(message, type, duration);
        }
        return renderStandaloneToast(message, type, duration);
    };
})();

console.log('Modern Modal Library v2.1 loaded');
