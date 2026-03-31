/**
 * iWallet — Authentication Page Logic
 * Handles login/register form, tab switching, and auth flow.
 */

const Auth = {
    currentTab: 'login',

    init() {
        // Tab switching
        document.querySelectorAll('.auth-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                this.switchTab(tab.dataset.tab);
            });
        });

        // Form submission
        const form = document.getElementById('auth-form');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleSubmit();
            });
        }
    },

    switchTab(tab) {
        this.currentTab = tab;

        document.querySelectorAll('.auth-tab').forEach(t => {
            t.classList.toggle('active', t.dataset.tab === tab);
        });

        const submitBtn = document.getElementById('auth-submit');
        if (submitBtn) {
            submitBtn.querySelector('.btn-text').textContent =
                tab === 'login' ? 'Log In' : 'Create Account';
        }

        // Clear error
        this.hideError();
    },

    async handleSubmit() {
        const username = document.getElementById('auth-username').value.trim();
        const passcode = document.getElementById('auth-passcode').value;

        if (!username || !passcode) {
            this.showError('Please enter both username and passcode.');
            return;
        }

        this.setLoading(true);
        this.hideError();

        try {
            let data;
            if (this.currentTab === 'login') {
                data = await API.login(username, passcode);
            } else {
                data = await API.register(username, passcode);
            }

            // Store user data
            State.set('user', data.user);
            localStorage.setItem('iwallet_user', JSON.stringify(data.user));

            // Apply theme
            document.documentElement.setAttribute('data-theme', data.user.theme || 'dark');

            // Preload Categories
            try {
                const cats = await API.getCategories();
                State.set('categories', cats);
            } catch (ignore) {}

            // Show app
            App.showApp();
            App.toast(this.currentTab === 'login' ? 'Welcome back!' : 'Account created!', 'success');
        } catch (error) {
            this.showError(error.message);
        } finally {
            this.setLoading(false);
        }
    },

    showError(message) {
        const el = document.getElementById('auth-error');
        if (el) {
            el.textContent = message;
            el.hidden = false;
        }
    },

    hideError() {
        const el = document.getElementById('auth-error');
        if (el) el.hidden = true;
    },

    setLoading(loading) {
        const btn = document.getElementById('auth-submit');
        if (!btn) return;

        const text = btn.querySelector('.btn-text');
        const loader = btn.querySelector('.btn-loader');

        btn.disabled = loading;
        if (text) text.hidden = loading;
        if (loader) loader.hidden = !loading;
    },
};
