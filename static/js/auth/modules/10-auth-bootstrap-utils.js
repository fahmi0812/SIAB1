// Global auth instance
window.auth = new AuthManager();
const auth = window.auth; // Maintain local reference


// Auto-apply role-based UI when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    auth.updateUserDisplay();
    auth.applyRoleBasedUI();
});

// Utility functions (continued from original file - keeping only essential ones)
var formatDate = (typeof window !== 'undefined' && typeof window.formatDate === 'function')
    ? window.formatDate
    : function authFormatDate(dateString, options) {
        if (typeof window !== 'undefined' && typeof window.formatDate === 'function' && window.formatDate !== authFormatDate) {
            return window.formatDate(dateString, options);
        }
        if (dateString === null || dateString === undefined || (typeof dateString === 'string' && dateString.trim() === '')) {
            return '-';
        }
        const date = dateString instanceof Date ? dateString : new Date(dateString);
        if (Number.isNaN(date.getTime())) {
            return '-';
        }
        try {
            return date.toLocaleDateString('id-ID', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                ...(options && typeof options === 'object' ? options : {})
            });
        } catch (_) {
            return '-';
        }
    };
if (typeof window !== 'undefined' && typeof window.formatDate !== 'function') {
    window.formatDate = formatDate;
}

function formatDuration(minutes) {
    if (minutes < 60) return `${minutes} menit`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours} jam ${mins} menit` : `${hours} jam`;
}
