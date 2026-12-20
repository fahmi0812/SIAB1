/**
 * AUTO-GENERATED FILE.
 * Source modules: static/js/admin-core/modules/*.js
 * Use scripts/build_admin_core_bundle.sh after editing modules.
 */

/* ===== Module: 00-admin-core-object.js ===== */

/**
 * Unified Admin Shell Core (Deep Module)
 * Consolidates sidebar.html inline script, sidebar-loader.js, mobile-nav.js, header-user.js, and legacy admin-core.js.
 */

const AdminCore = {
    user: null,
    sidebar: null,
    overlay: null,
    mobileToggle: null,
    _roleVisibilityApplied: false,
    _globalListenersBound: false,

    init() {
        this.user = this.getUser();
        this.sidebar = document.getElementById('main-sidebar');
        this.mobileToggle = document.getElementById('mobile-menu-toggle');
        this.overlay = this.ensureOverlay();

        this.setupRoleVisibility();
        this.setupActiveState();
        this.setupSubmenus();
        this.setupMobileNav();
        this.setupThemeToggle();
        this.setupHiddenSettingsShortcut();
        this.setupHeaderUser();
        this.setupLogout();
        this.bindGlobalListeners();

        window.sidebarInitialized = true;
    },

    getUser() {
        if (window.auth && typeof window.auth.getUser === 'function') {
            const authUser = window.auth.getUser();
            if (authUser) return authUser;
        }
        try {
            return JSON.parse(localStorage.getItem('user') || 'null');
        } catch (_) {
            return null;
        }
    },

    isAdminScope(user) {
        const role = String(user?.role || '').toLowerCase();
        return role === 'admin' || role === 'developer';
    },

    setupRoleVisibility() {
        const user = this.getUser();
        this.user = user;
        if (!user || this._roleVisibilityApplied) return;
        this._roleVisibilityApplied = true;

        const role = String(user.role || '').toLowerCase();
        const isPengawas = role === 'gurupengawas';
        const isAdminScope = role === 'admin' || role === 'developer';
        const isTeacherScope = isAdminScope || role === 'teacher';

        if (isPengawas) {
            ['menu-dashboard', 'menu-exam-management', 'menu-results-analytics', 'settings-menu-container'].forEach((id) => {
                const el = document.getElementById(id);
                if (el) el.remove();
            });

            const usersMonitorMenu = document.getElementById('menu-users-monitor');
            if (usersMonitorMenu) {
                usersMonitorMenu.classList.remove('admin-teacher-only');
                const topToggle = usersMonitorMenu.querySelector('.nav-link.submenu-toggle');
                const iconEl = topToggle ? topToggle.querySelector('i:not(.submenu-arrow)') : null;
                const textEl = topToggle ? topToggle.querySelector('span') : null;
                if (iconEl) iconEl.className = 'fas fa-shield-halved';
                if (textEl) textEl.textContent = 'Monitor Ujian';
                if (topToggle) topToggle.setAttribute('aria-expanded', 'true');

                const submenu = usersMonitorMenu.querySelector('.submenu');
                if (submenu) {
                    submenu.innerHTML = [
                        '<li><a href="/admin/exams.html" data-page="exams"><i class="fas fa-list-check" aria-hidden="true"></i> Manajemen Ujian</a></li>',
                        '<li><a href="/admin/monitoring.html" data-page="monitoring"><i class="fas fa-computer" aria-hidden="true"></i> Sesi Aktif</a></li>',
                        '<li><a href="/admin/results.html" data-page="results"><i class="fas fa-square-poll-vertical" aria-hidden="true"></i> Semua Hasil</a></li>',
                        '<li><a href="/admin/violations.html" data-page="violations"><i class="fas fa-triangle-exclamation" aria-hidden="true"></i> Pelanggaran</a></li>',
                        '<li><a href="/admin/account-security.html" data-page="account-security"><i class="fas fa-user-shield" aria-hidden="true"></i> Keamanan Akun</a></li>'
                    ].join('');
                }

                usersMonitorMenu.classList.add('open');
            }
        }

        if (!isAdminScope) {
            document.querySelectorAll('.admin-only').forEach((el) => el.remove());
        }

        if (!isTeacherScope && !isPengawas) {
            document.querySelectorAll('.admin-teacher-only, .teacher-only').forEach((el) => el.remove());
        }
    },

    setupActiveState() {
        const sidebar = this.sidebar || document.getElementById('main-sidebar');
        if (!sidebar) return;

        const rawPath = String(window.location.pathname || '');
        const lastSegment = rawPath.split('/').pop() || '';
        const cleanPage = lastSegment.replace(/\.html$/i, '');
        const currentPage = (!cleanPage || cleanPage === 'admin') ? 'dashboard' : cleanPage;

        const pageMap = {
            'bulk-users': 'users',
            'exam-builder': 'exams',
            'exam-templates': 'exam-templates',
            'grading': 'grading',
            'results': 'results',
            'analytics': 'analytics',
            'exam-analytics': 'exam-analytics',
            'system-monitor': 'system-monitor',
            'monitoring': 'monitoring',
            'violations': 'violations',
            'account-security': 'account-security',
            'seb-builder': 'seb-builder',
            'activity': 'activity',
            'settings': 'settings'
        };

        const targetPage = pageMap[currentPage] || currentPage;

        sidebar.querySelectorAll('a.active').forEach((el) => el.classList.remove('active'));

        let matched = false;
        sidebar.querySelectorAll('a[data-page]').forEach((link) => {
            if (link.getAttribute('data-page') === targetPage) {
                link.classList.add('active');
                matched = true;
                const parentSubmenu = link.closest('.has-submenu');
                if (parentSubmenu) {
                    parentSubmenu.classList.add('open');
                    const parentToggle = parentSubmenu.querySelector('.submenu-toggle');
                    if (parentToggle) {
                        parentToggle.classList.add('active');
                        parentToggle.setAttribute('aria-expanded', 'true');
                    }
                }
            }
        });

        if (!matched) {
            const hrefLink = sidebar.querySelector(`a[href$="/${currentPage}.html"]`);
            if (hrefLink) {
                hrefLink.classList.add('active');
                matched = true;
                const parentSubmenu = hrefLink.closest('.has-submenu');
                if (parentSubmenu) {
                    parentSubmenu.classList.add('open');
                    const parentToggle = parentSubmenu.querySelector('.submenu-toggle');
                    if (parentToggle) {
                        parentToggle.classList.add('active');
                        parentToggle.setAttribute('aria-expanded', 'true');
                    }
                }
            } else if (currentPage.startsWith('exam-')) {
                const examsMenu = document.getElementById('menu-exam-management');
                if (examsMenu) {
                    examsMenu.classList.add('open');
                    const toggle = examsMenu.querySelector('.submenu-toggle');
                    if (toggle) toggle.setAttribute('aria-expanded', 'true');
                }
            }
        }
    },

    setupSubmenus() {
        const sidebar = this.sidebar || document.getElementById('main-sidebar');
        if (!sidebar) return;

        sidebar.querySelectorAll('.submenu-toggle').forEach((toggle) => {
            const parent = toggle.closest('.has-submenu');
            if (parent) {
                toggle.setAttribute('aria-expanded', parent.classList.contains('open') ? 'true' : 'false');
            }
            if (toggle.dataset.siabSubmenuBound === '1') return;
            toggle.dataset.siabSubmenuBound = '1';

            toggle.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!parent) return;
                const isOpen = parent.classList.toggle('open');
                toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            });
        });
    },

    ensureOverlay() {
        let overlay = document.getElementById('mobile-overlay') || document.querySelector('.mobile-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'mobile-overlay';
            overlay.className = 'mobile-overlay';
            overlay.setAttribute('aria-hidden', 'true');
            document.body.appendChild(overlay);
        }
        return overlay;
    },

    setupMobileNav() {
        if (!this.sidebar) return;

        if (this.mobileToggle && this.mobileToggle.dataset.siabMobileToggleBound !== '1') {
            this.mobileToggle.dataset.siabMobileToggleBound = '1';
            this.mobileToggle.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.toggleMenu();
            });
        }

        if (this.overlay && this.overlay.dataset.siabOverlayBound !== '1') {
            this.overlay.dataset.siabOverlayBound = '1';
            this.overlay.addEventListener('click', () => this.closeMenu());
        }

        this.sidebar.querySelectorAll('a:not(.submenu-toggle)').forEach((link) => {
            if (link.dataset.siabMobileLinkBound === '1') return;
            link.dataset.siabMobileLinkBound = '1';
            link.addEventListener('click', () => {
                if (window.innerWidth <= 768) {
                    this.closeMenu();
                }
            });
        });
    },

    toggleMenu() {
        if (!this.sidebar) return;
        if (this.sidebar.classList.contains('active')) {
            this.closeMenu();
        } else {
            this.openMenu();
        }
    },

    openMenu() {
        if (!this.sidebar) return;
        this.sidebar.classList.add('active');
        if (this.overlay) {
            this.overlay.classList.add('active');
            this.overlay.setAttribute('aria-hidden', 'false');
        }
        if (this.mobileToggle) {
            this.mobileToggle.classList.add('active');
            this.mobileToggle.setAttribute('aria-expanded', 'true');
        }
        document.body.style.overflow = 'hidden';
    },

    closeMenu() {
        if (this.sidebar) {
            this.sidebar.classList.remove('active');
        }
        if (this.overlay) {
            this.overlay.classList.remove('active');
            this.overlay.setAttribute('aria-hidden', 'true');
        }
        if (this.mobileToggle) {
            this.mobileToggle.classList.remove('active');
            this.mobileToggle.setAttribute('aria-expanded', 'false');
        }
        document.body.style.overflow = '';
    },

    getSavedTheme() {
        try {
            const saved = localStorage.getItem('siab1_theme');
            if (saved === 'dark' || saved === 'light') {
                return saved;
            }
            const prefersDark = typeof window !== 'undefined'
                && window.matchMedia
                && window.matchMedia('(prefers-color-scheme: dark)').matches;
            return prefersDark ? 'dark' : 'light';
        } catch (_) {
            return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        }
    },

    applyTheme(theme) {
        const normalized = theme === 'dark' ? 'dark' : 'light';
        const isDark = normalized === 'dark';
        document.documentElement.dataset.theme = normalized;

        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) {
            themeMeta.setAttribute('content', isDark ? '#0F1F10' : '#F7F7F7');
        }

        const themeToggle = document.getElementById('sidebar-theme-toggle');
        if (themeToggle) {
            themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
            themeToggle.setAttribute('title', isDark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap');
            const labelEl = themeToggle.querySelector('span');
            if (labelEl) {
                labelEl.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
            }
            const iconEl = themeToggle.querySelector('i');
            if (iconEl) {
                iconEl.classList.toggle('is-dark', isDark);
                iconEl.classList.toggle('is-light', !isDark);
            }
        }

        window.dispatchEvent(new CustomEvent('siab:theme-change', { detail: { theme: normalized } }));
    },

    setupThemeToggle() {
        this.applyTheme(this.getSavedTheme());

        const themeToggle = document.getElementById('sidebar-theme-toggle');
        if (!themeToggle || themeToggle.dataset.siabThemeBound === '1') return;
        themeToggle.dataset.siabThemeBound = '1';

        themeToggle.addEventListener('click', () => {
            const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            try {
                localStorage.setItem('siab1_theme', nextTheme);
            } catch (_) {
                // Ignore storage errors in restricted WebViews
            }
            this.applyTheme(nextTheme);
        });
    },

    toggleSettingsNav() {
        const user = this.getUser();
        if (!this.isAdminScope(user)) {
            if (typeof showToast === 'function') {
                showToast('Akses ditolak: Hanya admin', 'error');
            }
            return;
        }

        const generalItem = document.getElementById('settings-general-item');
        const settingsMenu = document.getElementById('settings-menu-container');
        if (!generalItem) {
            if (typeof showToast === 'function') {
                showToast('Item menu tidak ditemukan (refresh halaman)', 'error');
            }
            return;
        }

        const computedDisplay = window.getComputedStyle(generalItem).display;
        const isHidden = computedDisplay === 'none' || generalItem.style.display === 'none';

        if (isHidden) {
            generalItem.style.display = 'list-item';
            generalItem.style.animation = 'fadeIn 0.3s ease-out';
            if (settingsMenu) {
                settingsMenu.classList.add('open');
                const toggle = settingsMenu.querySelector('.submenu-toggle');
                if (toggle) toggle.setAttribute('aria-expanded', 'true');
            }
            if (typeof showToast === 'function') {
                showToast('Menu Umum ditampilkan', 'success');
            }
        } else {
            generalItem.style.display = 'none';
            if (typeof showToast === 'function') {
                showToast('Menu Umum disembunyikan', 'info');
            }
        }
    },

    setupHiddenSettingsShortcut() {
        window.toggleSettingsNav = () => this.toggleSettingsNav();
    },

    sanitizeAvatarUrl(rawUrl) {
        const value = rawUrl == null ? '' : String(rawUrl).trim();
        if (!value || /^[\\/]{2}/.test(value)) return '';

        if (/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value) || value.startsWith('blob:')) {
            return value;
        }

        if (/^(\/(?!\/)|\.\/|\.\.\/)/.test(value)) {
            return value;
        }

        try {
            const origin = typeof window !== 'undefined' && window.location && window.location.origin
                ? window.location.origin
                : 'http://localhost';
            const parsed = new URL(value, origin);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                return parsed.href;
            }
        } catch (_) {
            return '';
        }

        return '';
    },

    setAvatarContent(container, profilePicture, fallbackText) {
        if (!container) return;

        const safeUrl = this.sanitizeAvatarUrl(profilePicture);
        container.replaceChildren();

        if (safeUrl) {
            const image = document.createElement('img');
            image.src = safeUrl;
            image.alt = 'Profile';
            image.style.width = '100%';
            image.style.height = '100%';
            image.style.objectFit = 'cover';
            image.style.borderRadius = '50%';
            container.appendChild(image);
            return;
        }

        container.textContent = fallbackText;
    },

    setupHeaderUser() {
        const user = this.getUser();
        if (user && user.id) {
            const userNameEl = document.getElementById('user-name');
            const userRoleEl = document.getElementById('user-role');
            const userAvatarEl = document.getElementById('user-avatar');

            if (userNameEl) {
                userNameEl.textContent = user.full_name || user.username || 'User';
            }

            if (userRoleEl) {
                const roleLabels = {
                    developer: 'Developer',
                    admin: 'Administrator',
                    teacher: 'Guru',
                    gurupengawas: 'Guru Pengawas',
                    student: 'Siswa',
                    guruplus: 'GuruPlus'
                };
                userRoleEl.textContent = roleLabels[user.role] || user.role || '';
            }

            if (userAvatarEl) {
                const fallbackInitial = (user.full_name || user.username || 'U').charAt(0).toUpperCase();
                this.setAvatarContent(userAvatarEl, user.profile_picture, fallbackInitial);
            }
        }

        document.querySelectorAll('.user-dropdown .user-btn').forEach((btn) => {
            if (btn.dataset.siabUserBtnBound === '1') return;
            btn.dataset.siabUserBtnBound = '1';
            btn.addEventListener('click', (e) => {
                const dropdown = btn.closest('.user-dropdown');
                if (!dropdown) return;
                const isOpen = dropdown.classList.toggle('open');
                btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
                if (!isOpen) {
                    btn.blur();
                }
                e.stopPropagation();
            });
        });

        document.querySelectorAll('.dropdown-item').forEach((btn) => {
            if (btn.dataset.siabProfileBound === '1') return;
            const text = btn.textContent.trim().toLowerCase();
            if (text.includes('profil') && !text.includes('logout')) {
                btn.dataset.siabProfileBound = '1';
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    if (typeof ProfileModal !== 'undefined' && typeof ProfileModal.open === 'function') {
                        ProfileModal.open();
                    }
                });
            }
        });

        this.bindLogoutElement(document.getElementById('logout-btn-2'));
    },

    handleLogout(event) {
        if (event) event.preventDefault();
        if (window.auth && typeof window.auth.confirmLogout === 'function') {
            window.auth.confirmLogout();
        } else if (window.auth && typeof window.auth.logout === 'function') {
            window.auth.logout();
        } else {
            window.location.href = '/logout';
        }
    },

    bindLogoutElement(btn) {
        if (!btn || btn.dataset.siabLogoutBound === '1') return;
        btn.dataset.siabLogoutBound = '1';
        btn.addEventListener('click', (e) => this.handleLogout(e));
    },

    setupLogout() {
        this.bindLogoutElement(document.getElementById('logout-btn'));
        this.bindLogoutElement(document.getElementById('logout-btn-2'));
    },

    bindGlobalListeners() {
        if (this._globalListenersBound) return;
        this._globalListenersBound = true;

        document.addEventListener('click', (e) => {
            if (
                window.innerWidth <= 768 &&
                this.sidebar &&
                this.sidebar.classList.contains('active') &&
                !this.sidebar.contains(e.target) &&
                !(this.mobileToggle && this.mobileToggle.contains(e.target))
            ) {
                this.closeMenu();
            }

            document.querySelectorAll('.user-dropdown.open').forEach((dropdown) => {
                if (!dropdown.contains(e.target)) {
                    dropdown.classList.remove('open');
                    const btn = dropdown.querySelector('.user-btn');
                    if (btn) btn.setAttribute('aria-expanded', 'false');
                }
            });
        });

        document.addEventListener(
            'keydown',
            (e) => {
                if (e.key === 'Escape' && this.sidebar && this.sidebar.classList.contains('active')) {
                    this.closeMenu();
                    return;
                }

                if (
                    e.ctrlKey &&
                    e.shiftKey &&
                    e.altKey &&
                    (e.code === 'KeyL' || String(e.key || '').toLowerCase() === 'l')
                ) {
                    if (e.__siab1SettingsToggled) return;
                    e.__siab1SettingsToggled = true;
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    this.toggleSettingsNav();
                }
            },
            true
        );

        window.addEventListener('resize', () => {
            if (window.innerWidth > 768) {
                this.closeMenu();
            }
        });

        window.addEventListener('storage', (e) => {
            if (e.key === 'siab1_theme') {
                this.applyTheme(e.newValue === 'dark' ? 'dark' : 'light');
            }
        });
    }
};

window.AdminCore = AdminCore;
window.initSidebar = function initSidebar() {
    AdminCore.init();
};
window.initHeaderUser = function initHeaderUser() {
    AdminCore.setupHeaderUser();
};

/* ===== Module: 10-admin-core-bootstrap.js ===== */

// Auto-init on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => AdminCore.init());
} else {
    AdminCore.init();
}
