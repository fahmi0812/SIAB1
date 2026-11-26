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
