/**
 * iWallet — App Initialization
 * v3.0 — Processing overlays + page animations
 * Boots the app, registers routes, and sets up global handlers.
 */

const App = {
    async boot() {
        // Initialize state
        State.init();

        // Register routes
        Router.register('/dashboard', { render: () => DashboardPage.render(), init: () => DashboardPage.init(), title: 'Dashboard' });
        Router.register('/transactions', { render: () => TransactionsPage.render(), init: () => TransactionsPage.init(), title: 'Transactions' });
        Router.register('/categories', { render: () => CategoriesPage.render(), init: () => CategoriesPage.init(), title: 'Categories' });
        Router.register('/reports', { render: () => ReportsPage.render(), init: () => ReportsPage.init(), title: 'Reports' });
        Router.register('/savings', { render: () => SavingsPage.render(), init: () => SavingsPage.init(), title: 'Savings & Loans' });
        Router.register('/share', { render: () => SharePage.render(), init: () => SharePage.init(), title: 'Share' });
        Router.register('/settings', { render: () => SettingsPage.render(), init: () => SettingsPage.init(), title: 'Settings' });

        // Check auth
        if (API.isAuthenticated()) {
            const userData = localStorage.getItem('iwallet_user');
            if (userData) {
                State.set('user', JSON.parse(userData));
                document.documentElement.setAttribute('data-theme', JSON.parse(userData).theme || 'dark');
            }
            this.showApp();

            // Auto-refresh token if < 7 days remaining
            if (API.tokenDaysRemaining() < 7) {
                API.refreshToken().catch(() => {});
            }

            // ─── DataStore: Quick boot from IndexedDB, then sync ───
            DataStore.quickBoot().then(() => {
                DataStore.startSync();
            }).catch(() => {
                // Fallback: full hydration if quick boot fails
                DataStore.hydrate().then(() => DataStore.startSync());
            });
        } else {
            this.showAuth();
        }

        // Setup global handlers
        this.setupGlobalHandlers();

        // Register service worker
        this.registerServiceWorker();
    },

    showAuth() {
        document.getElementById('auth-screen').classList.add('active');
        document.getElementById('auth-screen').hidden = false;
        document.getElementById('app-shell').classList.remove('active');
        document.getElementById('app-shell').hidden = true;
        Auth.init();
    },

    showApp() {
        document.getElementById('auth-screen').classList.remove('active');
        document.getElementById('auth-screen').hidden = true;
        document.getElementById('app-shell').classList.add('active');
        document.getElementById('app-shell').hidden = false;

        // Start router
        if (!window.location.hash || window.location.hash === '#/' || window.location.hash === '#/login') {
            window.location.hash = '#/dashboard';
        }
        Router.start();
    },

    setupGlobalHandlers() {
        // FAB — Add Transaction
        document.getElementById('fab-add')?.addEventListener('click', () => {
            this.showAddTransactionModal();
        });

        // User menu
        document.getElementById('btn-user-menu')?.addEventListener('click', () => {
            window.location.hash = '#/settings';
        });

        // Modal close
        document.getElementById('modal-close')?.addEventListener('click', () => this.closeModal());
        document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
            if (e.target === document.getElementById('modal-overlay')) this.closeModal();
        });

        // Keyboard close modal
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeModal();
        });

        // Online/offline indicator — slim status bar
        State.on('isOnline', (online) => {
            if (!online) {
                this.showConnectionStatus('offline');
            } else {
                this.showConnectionStatus('online');
                OfflineManager.sync();
            }
        });
    },

    showAddTransactionModal() {
        const categories = State.get('categories') || [];
        const today = Utils.todayString();

        const renderCategoryOptions = (cats, selectedId = null) => {
            if (!cats.length) return '<div class="custom-select-option" data-value="">No categories available</div>';
            return cats.map(c => `
                <div class="custom-select-option ${c.id === selectedId ? 'selected' : ''}" data-value="${c.id}" data-name="${Utils.escapeHtml(c.name)}" data-icon="${c.icon || 'fa-tag'}">
                    <span class="option-icon"><i class="fas ${c.icon || 'fa-tag'}"></i></span>
                    <span class="option-label">${Utils.escapeHtml(c.name)}</span>
                </div>
            `).join('');
        };

        const initialCategory = categories[0] || { id: '', name: 'Select Category', icon: 'fa-tag' };

        this.showModal('Add Transaction', `
            <div class="input-group">
                <label>Type</label>
                <div class="tab-group">
                    <button class="tab-btn active" data-type="expense">Expense</button>
                    <button class="tab-btn" data-type="income">Income</button>
                    <button class="tab-btn" data-type="savings">Savings</button>
                </div>
            </div>
            <div class="input-group">
                <label for="new-txn-amount">Amount (₱)</label>
                <input type="number" id="new-txn-amount" placeholder="0.00" min="0" step="0.01" inputmode="decimal" autofocus>
            </div>
            <div class="input-group">
                <label>Category / Target</label>
                <div class="custom-select" id="new-txn-category-container">
                    <div class="custom-select-trigger" id="new-txn-category-trigger">
                        <div class="trigger-content">
                            <span class="trigger-icon"><i class="fas ${initialCategory.icon}"></i></span>
                            <span class="trigger-label">${Utils.escapeHtml(initialCategory.name)}</span>
                        </div>
                        <i class="fas fa-chevron-down"></i>
                    </div>
                    <div class="custom-select-options" id="new-txn-category-options">
                        ${renderCategoryOptions(categories, initialCategory.id)}
                    </div>
                    <input type="hidden" id="new-txn-category" value="${initialCategory.id}" data-name="${Utils.escapeHtml(initialCategory.name)}">
                </div>
            </div>
            <div class="input-group">
                <label for="new-txn-date">Date</label>
                <input type="date" id="new-txn-date" value="${today}">
            </div>
            <div class="input-group">
                <label for="new-txn-note">Note (optional)</label>
                <input type="text" id="new-txn-note" placeholder="What was this for?" maxlength="200">
            </div>
            <button class="btn btn-primary btn-block" id="btn-save-txn">
                <span class="btn-text">Add Transaction</span>
            </button>
        `);

        const dropdown = document.getElementById('new-txn-category-container');
        const trigger = document.getElementById('new-txn-category-trigger');
        const hiddenInput = document.getElementById('new-txn-category');

        trigger.addEventListener('click', () => {
            dropdown.classList.toggle('active');
        });

        const setupOptionListeners = () => {
            document.querySelectorAll('.custom-select-option').forEach(option => {
                option.addEventListener('click', () => {
                    const val = option.dataset.value;
                    const name = option.dataset.name;
                    const icon = option.dataset.icon;

                    hiddenInput.value = val;
                    hiddenInput.dataset.name = name;

                    trigger.querySelector('.trigger-icon').innerHTML = `<i class="fas ${icon}"></i>`;
                    trigger.querySelector('.trigger-label').textContent = name;

                    document.querySelectorAll('.custom-select-option').forEach(opt => opt.classList.remove('selected'));
                    option.classList.add('selected');

                    dropdown.classList.remove('active');
                });
            });
        };

        setupOptionListeners();

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target)) dropdown.classList.remove('active');
        }, { once: true });

        let txnType = 'expense';
        document.querySelectorAll('#modal .tab-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                document.querySelectorAll('#modal .tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                txnType = btn.dataset.type;

                const optionsContainer = document.getElementById('new-txn-category-options');
                if (txnType === 'savings') {
                    try {
                        const savings = await API.getSavings();
                        const activeSavings = savings.filter(s => s.status !== 'completed');
                        if (activeSavings.length) {
                             const data = activeSavings.map(s => ({ id: s.id, name: s.name, icon: 'fa-piggy-bank' }));
                             optionsContainer.innerHTML = renderCategoryOptions(data);
                             const first = data[0];
                             hiddenInput.value = first.id;
                             hiddenInput.dataset.name = first.name;
                             trigger.querySelector('.trigger-icon').innerHTML = `<i class="fas ${first.icon}"></i>`;
                             trigger.querySelector('.trigger-label').textContent = first.name;
                        } else {
                             optionsContainer.innerHTML = '<div class="custom-select-option" data-value="">No active savings goals...</div>';
                             hiddenInput.value = '';
                             trigger.querySelector('.trigger-label').textContent = 'No goals';
                        }
                    } catch(e) {}
                } else {
                    optionsContainer.innerHTML = renderCategoryOptions(categories, categories[0]?.id);
                    const first = categories[0] || { id: '', name: 'Select Category', icon: 'fa-tag' };
                    hiddenInput.value = first.id;
                    hiddenInput.dataset.name = first.name;
                    trigger.querySelector('.trigger-icon').innerHTML = `<i class="fas ${first.icon}"></i>`;
                    trigger.querySelector('.trigger-label').textContent = first.name;
                }
                setupOptionListeners();
            });
        });

        document.getElementById('btn-save-txn')?.addEventListener('click', async () => {
            const amount = parseFloat(document.getElementById('new-txn-amount').value);
            const categoryId = hiddenInput.value;
            
            if (!categoryId && txnType === 'savings') {
                this.toast('You must create a Savings Goal first', 'warning'); return;
            }

            if (!amount || amount <= 0) { this.toast('Please enter an amount', 'warning'); return; }

            const btn = document.getElementById('btn-save-txn');
            btn.classList.add('btn-loading');
            this.showProcessing('Adding transaction...');

            try {
                await API.createTransaction({
                    amount,
                    type: txnType,
                    category_id: categoryId,
                    category_name: hiddenInput.dataset.name || 'Unknown',
                    date: document.getElementById('new-txn-date').value,
                    note: document.getElementById('new-txn-note').value.trim(),
                });
                this.hideProcessing();
                this.closeModal();
                this.toast(txnType === 'savings' ? 'Saved to Goal!' : 'Transaction added!', 'success');
                Router.navigate();
            } catch (error) {
                this.hideProcessing();
                btn.classList.remove('btn-loading');
                this.toast(error.message, 'error');
            }
        });
    },

    // ─── Modal ───

    showModal(title, bodyHtml) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-body').innerHTML = bodyHtml;
        const overlay = document.getElementById('modal-overlay');
        // Reset state first (ensure modal starts at translateY(100%))
        overlay.classList.remove('show');
        // Double RAF to ensure the browser paints the reset state before animating
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                overlay.classList.add('show');
            });
        });
    },

    closeModal() {
        const overlay = document.getElementById('modal-overlay');
        overlay.classList.remove('show');
        // Wait for slide-down transition to finish before clearing content
        setTimeout(() => {
            document.getElementById('modal-body').innerHTML = '';
        }, 450);
    },

    // ─── Toast ───

    toast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        // Sanitize error messages
        const displayMessage = (type === 'error')
            ? Utils.sanitizeErrorMessage(message)
            : message;

        const icons = { success: '<i class="fas fa-check-circle"></i>', error: '<i class="fas fa-times-circle"></i>', warning: '<i class="fas fa-exclamation-triangle"></i>', info: '<i class="fas fa-info-circle"></i>' };
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `<span class="toast-icon">${icons[type] || '<i class="fas fa-info-circle"></i>'}</span><span>${Utils.escapeHtml(displayMessage)}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    // ─── Processing Overlay (for async operations) ───

    showProcessing(message = 'Processing...') {
        // Remove existing if any
        this.hideProcessing();
        const overlay = document.createElement('div');
        overlay.id = 'processing-overlay';
        overlay.className = 'processing-overlay';
        overlay.innerHTML = `
            <div class="processing-spinner"></div>
            <div class="processing-text">${Utils.escapeHtml(message)}</div>
        `;
        document.body.appendChild(overlay);
    },

    hideProcessing() {
        const overlay = document.getElementById('processing-overlay');
        if (overlay) {
            overlay.style.opacity = '0';
            overlay.style.transition = 'opacity 0.2s ease';
            setTimeout(() => overlay.remove(), 200);
        }
    },

    // ─── Connection Status Bar ───

    _connectionBarTimer: null,

    showConnectionStatus(status) {
        let bar = document.getElementById('connection-status-bar');
        if (!bar) return;

        if (this._connectionBarTimer) {
            clearTimeout(this._connectionBarTimer);
            this._connectionBarTimer = null;
        }

        bar.className = 'connection-bar ' + status;
        bar.querySelector('.connection-bar-label').textContent =
            status === 'offline' ? 'Connection Offline' : 'Back Online';
        bar.hidden = false;

        bar.classList.remove('visible');
        void bar.offsetWidth;
        bar.classList.add('visible');

        if (status === 'online') {
            this._connectionBarTimer = setTimeout(() => {
                bar.classList.remove('visible');
                setTimeout(() => { bar.hidden = true; }, 400);
            }, 3000);
        }
    },

    // ─── Service Worker ───

    async registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            let refreshing = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (refreshing) return;
                refreshing = true;
                window.location.reload();
            });

            try {
                const registration = await navigator.serviceWorker.register('/static/sw.js');
                
                registration.onupdatefound = () => {
                    const installingWorker = registration.installing;
                    if (installingWorker) {
                        installingWorker.onstatechange = () => {
                            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                console.log('New update installed. Triggering controller change...');
                            }
                        };
                    }
                };
            } catch (e) {
                console.warn('SW registration failed:', e);
            }
        }
    },
};

// Boot on DOM ready
document.addEventListener('DOMContentLoaded', () => App.boot());
