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
