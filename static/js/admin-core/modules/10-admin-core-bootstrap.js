// Auto-init on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => AdminCore.init());
} else {
    AdminCore.init();
}
