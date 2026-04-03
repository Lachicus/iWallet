/**
 * iWallet — Settings Page
 */

const SettingsPage = {
    render() {
        const user = State.get('user') || {};
        const theme = document.documentElement.getAttribute('data-theme') || 'dark';

        return `
            <div class="page-header">
                <h1 class="page-title">Settings</h1>
                <p class="page-subtitle">Customize your iWallet experience</p>
            </div>

            <div class="settings-section">
                <div class="settings-group-title">Appearance</div>
                <div class="settings-group">
                    <div class="settings-item">
                        <div class="settings-item-left">
                            <span class="settings-item-icon"><i class="fas fa-moon"></i></span>
                            <div>
                                <div class="settings-item-label">Dark Mode</div>
                                <div class="settings-item-sub">Toggle light/dark theme</div>
                            </div>
                        </div>
                        <label class="toggle-switch">
                            <input type="checkbox" id="toggle-theme" ${theme === 'dark' ? 'checked' : ''}>
                            <span class="toggle-slider"></span>
                        </label>
                    </div>
                </div>
            </div>

            <div class="settings-section">
                <div class="settings-group-title">Profile</div>
                <div class="settings-group">
                    <div class="settings-item" style="border-bottom:none; padding-bottom:8px">
                        <div class="settings-item-left">
                            <span class="settings-item-icon"><i class="fas fa-user-circle"></i></span>
                            <div>
                                <div class="settings-item-label">Display Name</div>
                                <div class="settings-item-sub">@${Utils.escapeHtml(user.username || '')}</div>
                            </div>
                        </div>
                    </div>
                    <div class="settings-item" style="padding-top:0">
                        <div style="display:flex; gap:10px; width:100%">
                            <input type="text" id="settings-display-name" value="${Utils.escapeHtml(user.display_name || '')}" 
                                   placeholder="Your display name"
                                   style="flex:1; padding:10px 14px; background:var(--color-bg-secondary); border:1px solid var(--color-border-light); border-radius:12px; color:var(--color-text); font-size:14px; outline:none">
                            <button class="btn btn-primary btn-sm" id="btn-save-name" style="padding:0 20px; height:40px">Save</button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="settings-section">
                <div class="settings-group-title">Preferences</div>
                <div class="settings-group">
                    <div class="settings-item">
                        <div class="settings-item-left">
                            <span class="settings-item-icon"><i class="fas fa-exchange-alt"></i></span>
                            <div>
                                <div class="settings-item-label">Currency</div>
                                <div class="settings-item-sub">Philippine Peso (₱)</div>
                            </div>
                        </div>
                        <span class="badge">PHP</span>
                    </div>
                    <div class="settings-item">
                        <div class="settings-item-left">
                            <span class="settings-item-icon"><i class="fas fa-shield-alt"></i></span>
                            <div>
                                <div class="settings-item-label">Privacy Mode</div>
                                <div class="settings-item-sub">Mask values & show percentage</div>
                            </div>
                        </div>
                        <label class="toggle-switch">
                            <input type="checkbox" id="toggle-privacy" ${user.privacy_enabled ? 'checked' : ''}>
                            <span class="toggle-slider"></span>
                        </label>
                    </div>
                </div>
            </div>

            <div class="settings-section">
                <div class="settings-group-title">Data</div>
                <div class="settings-group">
                    <div class="settings-item" style="cursor:pointer" id="btn-reset-data">
                        <div class="settings-item-left">
                            <span class="settings-item-icon"><i class="fas fa-trash-alt"></i></span>
                            <div>
                                <div class="settings-item-label text-expense">Reset All Data</div>
                                <div class="settings-item-sub">Delete all transactions, categories, and goals</div>
                            </div>
                        </div>
                        <i class="fas fa-chevron-right" style="color:var(--color-text-muted); font-size:12px"></i>
                    </div>
                </div>
            </div>

            <div class="settings-section">
                <div class="settings-group-title">Account</div>
                <div class="settings-group">
                    <div class="settings-item" style="cursor:pointer" id="btn-logout">
                        <div class="settings-item-left">
                            <span class="settings-item-icon" style="color:var(--color-expense); background:rgba(255,59,48,0.1)"><i class="fas fa-sign-out-alt"></i></span>
                            <div class="settings-item-label">Log Out</div>
                        </div>
                    </div>
                </div>
            </div>

            <div style="text-align:center; padding:32px 0 16px; color:var(--color-text-muted); font-size:12px; letter-spacing:1px">
                IWALLET v1.0.0
            </div>
        `;
    },

    init() {
        // Theme toggle
        document.getElementById('toggle-theme')?.addEventListener('change', async (e) => {
            const theme = e.target.checked ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', theme);
            // Sync top-bar icon
            const topBarIcon = document.querySelector('#btn-theme-toggle .icon');
            if (topBarIcon) topBarIcon.innerHTML = theme === 'dark' ? '<i class="fas fa-moon"></i>' : '<i class="fas fa-sun"></i>';
            try {
                await API.updateSettings({ theme });
                const user = State.get('user');
                if (user) {
                    user.theme = theme;
                    State.set('user', user);
                    localStorage.setItem('iwallet_user', JSON.stringify(user));
                }
            } catch (e) { /* silent */ }
        });

        // Save display name
        document.getElementById('btn-save-name')?.addEventListener('click', async () => {
            const name = document.getElementById('settings-display-name').value.trim();
            if (!name) { App.toast('Name cannot be empty', 'warning'); return; }
            try {
                await API.updateSettings({ display_name: name });
                const user = State.get('user');
                if (user) { user.display_name = name; State.set('user', user); }
                App.toast('Name updated!', 'success');
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });

        // Toggle privacy mode
        document.getElementById('toggle-privacy')?.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            try {
                await API.updateSettings({ 
                    privacy_enabled: enabled,
                    show_percent: enabled // Sync percentage with privacy
                });
                const user = State.get('user');
                if (user) {
                    user.privacy_enabled = enabled;
                    user.show_percent = enabled;
                    State.set('user', user);
                    localStorage.setItem('iwallet_user', JSON.stringify(user));
                }
                App.toast(`Privacy mode ${enabled ? 'enabled' : 'disabled'}`, 'info');
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });

        // Reset data
        document.getElementById('btn-reset-data')?.addEventListener('click', async () => {
            if (!confirm('This will delete ALL your data (transactions, categories, savings, loans). Are you sure?')) return;
            if (!confirm('This action cannot be undone. Type YES to confirm.')) return;
            try {
                await API.resetData();
                App.toast('All data has been reset', 'success');
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });

        // Logout
        document.getElementById('btn-logout')?.addEventListener('click', () => {
            if (!confirm('Log out?')) return;
            API.logout();
            localStorage.removeItem('iwallet_user');
            App.showAuth();
            App.toast('Logged out', 'info');
        });
    },
};
