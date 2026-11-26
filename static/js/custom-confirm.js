/**
 * AUTO-GENERATED FILE.
 * Source modules: static/js/custom-confirm/modules/*.js
 * Use scripts/build_custom_confirm_bundle.sh after editing modules.
 */

/* ===== Module: 00-custom-confirm-core.js ===== */

/**
 * Custom Confirmation Dialog - Global Utility
 * Provides modern, animated confirmation modal for all admin pages
 * Usage: const confirmed = await showCustomConfirm('message', 'title');
 */

// Create modal HTML if not exists
function initCustomConfirmModal() {
    if (document.getElementById('customConfirmModal')) return;

    const modalHTML = `
        <div class="custom-confirm-overlay" id="customConfirmModal" style="display: none;">
            <div class="custom-confirm-modal">
                <div class="custom-confirm-icon">
                    <i class="fas fa-exclamation-triangle"></i>
                </div>
                <div class="custom-confirm-content">
                    <h3 class="custom-confirm-title" id="customConfirmTitle">Konfirmasi</h3>
                    <p class="custom-confirm-message" id="customConfirmMessage">Apakah Anda yakin?</p>
                </div>
                <div class="custom-confirm-actions">
                    <button type="button" class="btn-custom-confirm btn-custom-cancel" id="customConfirmCancelBtn">
                        <i class="fas fa-times"></i> Batal
                    </button>
                    <button type="button" class="btn-custom-confirm btn-custom-ok" id="customConfirmOkBtn">
                        <i class="fas fa-check"></i> Ya, Lanjutkan
                    </button>
                </div>
            </div>
        </div>
    `;

    const modalStyles = `
        <style id="customConfirmStyles">
            .custom-confirm-overlay {
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(30, 32, 30, 0.58);
                z-index: 999999;
                display: flex;
                align-items: center;
                justify-content: center;
                animation: customFadeIn 0.2s ease;
            }
            @keyframes customFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            .custom-confirm-modal {
                background: var(--bg-surface);
                border: 1px solid var(--border-subtle);
                border-radius: var(--radius-lg);
                max-width: 440px;
                width: 90%;
                box-shadow: var(--shadow-md);
                animation: customFadeIn 0.2s ease;
                overflow: hidden;
            }
            .custom-confirm-icon {
                text-align: center;
                padding: 2rem 2rem 0.75rem;
            }
            .custom-confirm-icon i {
                font-size: 2.25rem;
                color: var(--status-amber);
            }
            .custom-confirm-overlay.is-destructive .custom-confirm-icon i {
                color: var(--status-red);
            }
            .custom-confirm-content {
                text-align: center;
                padding: 0 2rem 1.5rem;
            }
            .custom-confirm-title {
                font-size: 1.375rem;
                font-weight: 700;
                color: var(--text-primary);
                margin: 0 0 0.5rem 0;
            }
            .custom-confirm-message {
                font-size: 1rem;
                color: var(--text-secondary);
                line-height: 1.6;
                margin: 0;
                white-space: pre-line;
            }
            .custom-confirm-actions {
                display: flex;
                gap: 0.75rem;
                padding: 1.25rem 2rem 1.5rem;
                background: var(--bg-surface-alt);
                border-top: 1px solid var(--border-subtle);
            }
            .btn-custom-confirm {
                flex: 1;
                min-height: 44px;
                padding: 0.75rem 1.25rem;
                border: 1px solid transparent;
                border-radius: var(--radius-sm);
                font-size: 1rem;
                font-weight: 600;
                cursor: pointer;
                transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 0.5rem;
            }
            .btn-custom-confirm:focus-visible {
                outline: none;
                box-shadow: var(--focus-ring);
            }
            .btn-custom-cancel {
                background: var(--bg-surface);
                color: var(--text-secondary);
                border-color: var(--border-subtle);
            }
            .btn-custom-cancel:hover {
                background: var(--bg-surface-hover);
                color: var(--text-primary);
            }
            .btn-custom-ok {
                background: var(--cta-primary);
                color: var(--on-accent);
            }
            .btn-custom-ok:hover {
                background: var(--cta-primary-hover);
            }
            .custom-confirm-overlay.is-destructive .btn-custom-ok {
                background: var(--status-red);
            }
            .custom-confirm-overlay.is-destructive .btn-custom-ok:hover {
                background: var(--status-red-text);
            }
            .custom-confirm-overlay.closing,
            .custom-confirm-overlay.closing .custom-confirm-modal {
                animation: customFadeOut 0.2s ease forwards;
            }
            @keyframes customFadeOut {
                to { opacity: 0; }
            }
            @media (prefers-reduced-motion: reduce) {
                .custom-confirm-overlay,
                .custom-confirm-modal,
                .custom-confirm-overlay.closing,
                .custom-confirm-overlay.closing .custom-confirm-modal {
                    animation: none;
                }
                .btn-custom-confirm { transition: none; }
            }
        </style>
    `;

    // Add to document
    if (!document.getElementById('customConfirmStyles')) {
        document.head.insertAdjacentHTML('beforeend', modalStyles);
    }
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

/**
 * Show Custom Confirmation Dialog
 * @param {string} message - Message to display
 * @param {string} title - Dialog title (default: 'Konfirmasi')
 * @param {{destructive?: boolean}} [options] - destructive: true renders the OK button red (delete/irreversible actions only)
 * @returns {Promise<boolean>} - Resolves to true if OK, false if Cancel
 */
window.showCustomConfirm = function (message, title = 'Konfirmasi', options = {}) {
    // Initialize modal if needed
    initCustomConfirmModal();

    return new Promise((resolve) => {
        const modal = document.getElementById('customConfirmModal');
        const titleEl = document.getElementById('customConfirmTitle');
        const messageEl = document.getElementById('customConfirmMessage');
        const okBtn = document.getElementById('customConfirmOkBtn');
        const cancelBtn = document.getElementById('customConfirmCancelBtn');

        // Set content
        titleEl.textContent = title;
        messageEl.textContent = message;

        // Show modal
        modal.classList.toggle('is-destructive', options?.destructive === true);
        modal.style.display = 'flex';
        modal.classList.remove('closing');

        // Track if already resolved to prevent double resolve
        let resolved = false;

        // Close with animation, resolve AFTER animation completes
        function closeModal(result) {
            if (resolved) return; // Prevent double resolve
            resolved = true;

            modal.classList.add('closing');

            // Cleanup listeners immediately
            okBtn.removeEventListener('click', handleOk);
            cancelBtn.removeEventListener('click', handleCancel);
            document.removeEventListener('keydown', handleEsc);
            modal.removeEventListener('click', handleClickOutside);

            // Wait for animation to complete, THEN resolve
            setTimeout(() => {
                modal.style.display = 'none';
                modal.classList.remove('closing');
                resolve(result); // Resolve AFTER animation is done
            }, 200);
        }

        // Event handlers
        const handleOk = () => closeModal(true);
        const handleCancel = () => closeModal(false);
        const handleEsc = (e) => {
            if (e.key === 'Escape') closeModal(false);
        };
        const handleClickOutside = (e) => {
            if (e.target === modal) closeModal(false);
        };

        // Attach listeners
        okBtn.addEventListener('click', handleOk);
        cancelBtn.addEventListener('click', handleCancel);
        document.addEventListener('keydown', handleEsc);
        modal.addEventListener('click', handleClickOutside);
    });
};


/* ===== Module: 10-custom-confirm-bootstrap.js ===== */

// Auto-initialize on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCustomConfirmModal);
} else {
    initCustomConfirmModal();
}
