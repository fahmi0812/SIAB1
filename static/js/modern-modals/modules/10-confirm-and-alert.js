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
