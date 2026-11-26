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
    if (document.getElementById('modern-modal-styles')) return;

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
        .modern-modal.type-danger .modern-modal-header {
            background: var(--status-red-soft);
        }
        
        .modern-modal.type-danger .modern-modal-title .icon {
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

    const {
        confirmText = 'Ya, Lanjutkan',
        cancelText = 'Batal',
        type = 'warning' // warning, danger, info, success
    } = options;

    const icons = {
        warning: '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>',
        danger: '<i class="fas fa-trash" aria-hidden="true"></i>',
        info: '<i class="fas fa-circle-info" aria-hidden="true"></i>',
        success: '<i class="fas fa-circle-check" aria-hidden="true"></i>'
    };

    const btnClass = {
        warning: 'warning',
        danger: 'danger',
        info: 'primary',
        success: 'success'
    };

    return new Promise((resolve) => {
        // Convert \n to <br> for proper line breaks
        const formattedMessage = message.replace(/\n/g, '<br>');

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon">${icons[type] || icons.warning}</span>
                    ${title}
                </h3>
                <button class="modern-modal-close" data-action="close">&times;</button>
            </div>
            <div class="modern-modal-body">${formattedMessage}</div>
            <div class="modern-modal-footer">
                <button class="modern-modal-btn modern-modal-btn-secondary" data-action="cancel">
                    <i class="fas fa-times"></i> ${cancelText}
                </button>
                <button class="modern-modal-btn modern-modal-btn-${btnClass[type] || 'primary'}" data-action="confirm">
                    <i class="fas fa-check"></i> ${confirmText}
                </button>
            </div>
        `;

        const overlay = createModal(content, type);
        let resolved = false;

        const handleAction = (action) => {
            if (resolved) return;
            resolved = true;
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

        // ESC key closes
        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                handleAction('close');
                document.removeEventListener('keydown', handleEsc);
            }
        };
        document.addEventListener('keydown', handleEsc);
    });
}

// ============================================
// 2. ALERT DIALOG (Replacement for alert())
// ============================================
async function showAlert(message, type = 'info', title = null) {
    const configs = {
        success: { icon: '<i class="fas fa-circle-check" aria-hidden="true"></i>', title: 'Berhasil' },
        error: { icon: '<i class="fas fa-circle-xmark" aria-hidden="true"></i>', title: 'Error' },
        warning: { icon: '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>', title: 'Peringatan' },
        info: { icon: '<i class="fas fa-circle-info" aria-hidden="true"></i>', title: 'Informasi' }
    };

    const config = configs[type] || configs.info;
    const modalTitle = title || config.title;

    return new Promise((resolve) => {
        // Convert \n to <br> for proper line breaks
        const formattedMessage = message.replace(/\n/g, '<br>');

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon">${config.icon}</span>
                    ${modalTitle}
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

        const overlay = createModal(content, type);

        const close = () => {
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

        // ESC or Enter closes
        const handleKey = (e) => {
            if (e.key === 'Escape' || e.key === 'Enter') {
                close();
                document.removeEventListener('keydown', handleKey);
            }
        };
        document.addEventListener('keydown', handleKey);
    });
}

// ============================================

/* ===== Module: 20-prompt-toast-bootstrap.js ===== */

// 3. PROMPT DIALOG (Replacement for prompt())
// ============================================
async function showPrompt(message, defaultValue = '', title = 'Input') {
    return new Promise((resolve) => {
        const inputId = 'prompt_input_' + Date.now();

        const content = `
            <div class="modern-modal-header">
                <h3 class="modern-modal-title">
                    <span class="icon"><i class="fas fa-pen-to-square" aria-hidden="true"></i></span>
                    ${title}
                </h3>
                <button class="modern-modal-close" data-action="close">&times;</button>
            </div>
            <div class="modern-modal-body">
                ${message}
                <input type="text" class="modern-modal-input" id="${inputId}" value="${defaultValue.replace(/"/g, '&quot;')}" placeholder="Ketik di sini..." />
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
        const input = document.getElementById(inputId);
        let resolved = false;

        const submit = (value) => {
            if (resolved) return;
            resolved = true;
            closeModal(overlay, () => resolve(value));
        };

        // Explicitly attach listeners to buttons
        const buttons = overlay.querySelectorAll('[data-action]');
        buttons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const action = btn.dataset.action;
                if (action === 'submit') {
                    submit(input.value);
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

        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                submit(input.value);
            }
        });

        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                submit(null);
                document.removeEventListener('keydown', handleEsc);
            }
        };
        document.addEventListener('keydown', handleEsc);

        // Auto-focus input
        setTimeout(() => {
            input.focus();
            input.select();
        }, 100);
    });
}

// ============================================
// 4. TOAST NOTIFICATION (Bonus)
// ============================================
function showToast(message, type = 'info', duration = 3000) {
    // Inject toast styles if not present
    if (!document.getElementById('toast-styles')) {
        const styles = document.createElement('style');
        styles.id = 'toast-styles';
        styles.textContent = `
            .modern-toast-container {
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 10001;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .modern-toast {
                padding: 14px 20px;
                border-radius: 12px;
                background: var(--bg-surface);
                border: 1px solid var(--border-subtle);
                box-shadow: var(--shadow-md);
                color: var(--text-primary);
                font-size: 14px;
                display: flex;
                align-items: center;
                gap: 12px;
                transform: translateX(120%);
                transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                border-left: 4px solid;
            }
            .modern-toast.show { transform: translateX(0); }
            .modern-toast.type-success { border-color: var(--status-green); }
            .modern-toast.type-error { border-color: var(--status-red); }
            .modern-toast.type-warning { border-color: var(--status-amber); }
            .modern-toast.type-info { border-color: var(--status-teal); }
        `;
        document.head.appendChild(styles);
    }

    let container = document.querySelector('.modern-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'modern-toast-container';
        document.body.appendChild(container);
    }

    const icons = {
        success: '<i class="fas fa-circle-check" aria-hidden="true"></i>',
        error: '<i class="fas fa-circle-xmark" aria-hidden="true"></i>',
        warning: '<i class="fas fa-triangle-exclamation" aria-hidden="true"></i>',
        info: '<i class="fas fa-circle-info" aria-hidden="true"></i>'
    };

    const toast = document.createElement('div');
    toast.className = `modern-toast type-${type}`;
    toast.innerHTML = `<span>${icons[type] || icons.info}</span><span>${message}</span>`;
    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

console.log('Modern Modal Library v2.1 loaded');
