/**
 * iWallet — Dashboard Page
 * v3.0 — Debit card hero, compact stats, privacy indicator
 */

const DashboardPage = {
    showBalancePercent: false,
    privacyEnabled: false,
    currentBalance: 0,
    currentIncome: 0,
    peekStates: { balance: false, income: false, expenses: false, salary: false },
    cachedReport: null,
    allTransactions: [],

    render() {
        const month = State.get('currentMonth');
        const user = State.get('user') || {};
        const displayName = user.display_name || user.username || 'CARD HOLDER';
        const now = new Date();
        const dateStr = (now.getMonth() + 1).toString().padStart(2, '0') + '/' + now.getFullYear().toString().slice(-2);

        return `
            <div class="page-header">
                <div class="month-selector">
                    <button class="month-btn" id="month-prev" aria-label="Previous month"><i class="fas fa-chevron-left"></i></button>
                    <span class="month-label" id="month-label">${Utils.monthKeyToText(month)}</span>
                    <button class="month-btn" id="month-next" aria-label="Next month"><i class="fas fa-chevron-right"></i></button>
                </div>
            </div>

            <!-- Credit Card Balance -->
            <div class="dashboard-balance animate-card" id="balance-card" title="Tap to toggle view">
                <!-- Top row: Chip + NFC + Mode indicator -->
                <div class="card-top-row">
                    <div class="card-chip-area">
                        <div class="card-chip"></div>
                        <div class="card-nfc"></div>
                    </div>
                    <span class="balance-mode" id="balance-mode-indicator">
                        <i class="fas fa-coins"></i> VALUE
                    </span>
                </div>

                <!-- Center: Balance -->
                <div class="card-balance-area">
                    <div class="balance-label">REMAINING BALANCE</div>
                    <div class="balance-amount animate-count" id="balance-amount">
                        <div class="skeleton skeleton-title" style="margin:4px 0;width:160px;height:32px"></div>
                    </div>
                    <div class="card-number-dots">
                        <div class="dot-group"><span></span><span></span><span></span><span></span></div>
                        <div class="dot-group"><span></span><span></span><span></span><span></span></div>
                        <div class="dot-group"><span></span><span></span><span></span><span></span></div>
                        <span class="last-four" id="balance-txn-count">0000</span>
                    </div>
                </div>

                <!-- Footer: Name + Date + Network -->
                <div class="card-footer">
                    <div class="card-holder-area">
                        <span class="card-holder-label">Card Holder</span>
                        <span class="card-holder-name">${Utils.escapeHtml(displayName)}</span>
                    </div>
                    <div style="display:flex;align-items:flex-end;gap:0">
                        <div class="card-date-area">
                            <span class="card-date-label">Valid Thru</span>
                            <span class="card-date-value">${dateStr}</span>
                        </div>
                        <div class="card-network">
                            <div class="card-network-circle"></div>
                            <div class="card-network-circle"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Compact Stats -->
            <div class="stats-compact animate-stagger" id="stats-compact">
                <div class="stat-compact" id="card-income">
                    <div class="stat-compact-icon income"><i class="fas fa-arrow-down"></i></div>
                    <div class="stat-compact-content">
                        <div class="stat-compact-label">Income</div>
                        <div class="stat-compact-value text-income" id="stat-income">—</div>
                    </div>
                </div>
                <div class="stat-compact" id="card-expenses">
                    <div class="stat-compact-icon expense"><i class="fas fa-arrow-up"></i></div>
                    <div class="stat-compact-content">
                        <div class="stat-compact-label">Expenses</div>
                        <div class="stat-compact-value text-expense" id="stat-expenses">—</div>
                    </div>
                </div>
            </div>

            <!-- Salary Row -->
            <div class="salary-row animate-card" style="animation-delay:180ms" id="salary-row">
                <div class="salary-row-left">
                    <div class="salary-row-icon"><i class="fas fa-wallet"></i></div>
                    <div>
                        <div class="salary-row-label">Salary</div>
                        <div class="salary-row-value" id="stat-salary">—</div>
                    </div>
                </div>
                <div class="salary-row-actions">
                    <button id="btn-toggle-privacy" class="privacy-indicator" title="Toggle Privacy">
                        <i class="fas fa-eye"></i> <span id="privacy-label">VISIBLE</span>
                    </button>
                    <button class="btn btn-ghost btn-sm" id="btn-set-salary" style="padding:6px 12px;font-size:12px;background:var(--color-primary-ghost);border-radius:var(--radius-full)">Set</button>
                </div>
            </div>

            <!-- Dashboard Loans Widget -->
            <div id="loans-widget-container"></div>

            <!-- Charts -->
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Spending Breakdown</span>
                </div>
                <div class="chart-container" id="pie-chart-container">
                    <canvas id="pie-chart"></canvas>
                    <div class="chart-legend" id="pie-legend"></div>
                </div>
            </div>

            <!-- Recent Transactions -->
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Recent Transactions</span>
                    <a href="#/transactions" class="section-action">View All</a>
                </div>
                <div id="recent-transactions">
                    <div class="skeleton skeleton-card"></div>
                    <div class="skeleton skeleton-card"></div>
                </div>
            </div>
        `;
    },

    async init() {
        const user = State.get('user') || {};
        this.privacyEnabled = user.privacy_enabled || false;
        this.showBalancePercent = user.show_percent || false;

        // Update privacy indicator on init
        this.updatePrivacyIndicator();

        // Month navigation
        document.getElementById('month-prev')?.addEventListener('click', (e) => {
            if (e.target.disabled) return;
            const month = Utils.shiftMonthKey(State.get('currentMonth'), -1);
            State.set('currentMonth', month);
            this.loadData();
            document.getElementById('month-label').textContent = Utils.monthKeyToText(month);
        });

        document.getElementById('month-next')?.addEventListener('click', () => {
            const month = Utils.shiftMonthKey(State.get('currentMonth'), 1);
            State.set('currentMonth', month);
            this.loadData();
            document.getElementById('month-label').textContent = Utils.monthKeyToText(month);
        });

        // Set salary button
        document.getElementById('btn-set-salary')?.addEventListener('click', () => {
            this.showSalaryModal();
        });

        // Toggle global privacy
        document.getElementById('btn-toggle-privacy')?.addEventListener('click', async (e) => {
            e.stopPropagation();
            this.privacyEnabled = !this.privacyEnabled;
            this.showBalancePercent = this.privacyEnabled;
            
            this.peekStates = { balance: false, income: false, expenses: false, salary: false };

            this.updatePrivacyIndicator();

            if (this.cachedReport) {
                this.updateStatsUI(this.cachedReport);
            }
            this.renderBalance();
            this.renderRecentTransactions(this.allTransactions || []);

            try {
                await API.updateSettings({ 
                    privacy_enabled: this.privacyEnabled,
                    show_percent: this.showBalancePercent 
                });
                const user = State.get('user');
                if (user) {
                    user.privacy_enabled = this.privacyEnabled;
                    user.show_percent = this.showBalancePercent;
                    State.set('user', user);
                    localStorage.setItem('iwallet_user', JSON.stringify(user));
                }
            } catch (e) {}
        });

        // Balance card tap — toggle between value / percentage
        document.getElementById('balance-card')?.addEventListener('click', () => {
            if (this.privacyEnabled) {
                // Toggle peek
                this.peekStates.balance = !this.peekStates.balance;
                if (this.peekStates.balance) App.toast('Peeking balance...', 'info');
            } else {
                // Toggle percentage view
                this.showBalancePercent = !this.showBalancePercent;
            }
            this.renderBalance();
            this.updateBalanceModeIndicator();
        });

        // Compact stat card peek listeners
        ['income', 'expenses'].forEach(field => {
            document.getElementById(`card-${field}`)?.addEventListener('click', () => {
                if (!this.privacyEnabled) return;
                this.peekStates[field] = !this.peekStates[field];
                if (this.cachedReport) this.updateStatsUI(this.cachedReport);
                if (this.peekStates[field]) App.toast(`Peeking ${field}...`, 'info');
            });
        });

        // Salary row peek — tap to peek when privacy is ON
        document.getElementById('salary-row')?.addEventListener('click', (e) => {
            // Don't trigger peek if clicking on the Set button or Privacy toggle
            if (e.target.closest('#btn-set-salary') || e.target.closest('#btn-toggle-privacy')) return;
            if (!this.privacyEnabled) return;
            this.peekStates.salary = !this.peekStates.salary;
            if (this.cachedReport) this.updateStatsUI(this.cachedReport);
            if (this.peekStates.salary) App.toast('Peeking salary...', 'info');
        });

        this.loadData();
    },

    updatePrivacyIndicator() {
        const indicator = document.getElementById('btn-toggle-privacy');
        const label = document.getElementById('privacy-label');
        if (!indicator || !label) return;

        if (this.privacyEnabled) {
            indicator.classList.add('is-hidden');
            label.textContent = 'HIDDEN';
            indicator.querySelector('i').className = 'fas fa-eye-slash';
        } else {
            indicator.classList.remove('is-hidden');
            label.textContent = 'VISIBLE';
            indicator.querySelector('i').className = 'fas fa-eye';
        }
    },

    updateBalanceModeIndicator() {
        const modeEl = document.getElementById('balance-mode-indicator');
        if (!modeEl) return;

        if (this.privacyEnabled && !this.peekStates.balance) {
            modeEl.innerHTML = '<i class="fas fa-eye-slash"></i> HIDDEN';
        } else if (this.showBalancePercent) {
            modeEl.innerHTML = '<i class="fas fa-percent"></i> PERCENT';
        } else {
            modeEl.innerHTML = '<i class="fas fa-coins"></i> VALUE';
        }
    },

    async loadData() {
        const month = State.get('currentMonth');

        try {
            await DataStore.ensureMonth(month);

            const transactions = DataStore.get('transactions', month);
            const loans = DataStore.get('loans');
            const report = DataStore.computeReport(month);

            State.set('transactions', transactions);
            this.cachedReport = report;
            this.allTransactions = transactions;

            this.currentBalance = report.balance || 0;
            this.currentIncome = report.effective_income || 0;
            this.renderBalance();
            this.updateBalanceModeIndicator();
            
            const balSubEl = document.getElementById('balance-txn-count');
            if (balSubEl) {
                const count = report.transaction_count || 0;
                balSubEl.textContent = count.toString().padStart(4, '0');
                balSubEl.title = `${count} transactions this month`;
            }

            const prevBtn = document.getElementById('month-prev');
            if (prevBtn) {
                prevBtn.disabled = false;
                prevBtn.style.opacity = '1';
                prevBtn.style.cursor = 'pointer';
            }

            if ((!report.salary || report.salary === 0) && !sessionStorage.getItem('salaryPrompted')) {
                sessionStorage.setItem('salaryPrompted', 'true');
                setTimeout(() => this.showSalaryModal(), 500);
            }

            this.updateStatsUI(report);

            // Draw pie chart
            const categories = (report.category_breakdown || []).filter(c => c.amount > 0);
            if (categories.length > 0) {
                Charts.drawPieChart('pie-chart', categories.map((c, i) => ({
                    label: c.name || c.category_name || 'Unknown',
                    value: c.amount,
                    color: Charts.COLORS[i % Charts.COLORS.length],
                    percentage: c.percentage,
                })), { size: 220, donut: true, centerText: `${report.burn_rate || 0}%` });

                document.getElementById('pie-legend').innerHTML = Charts.generateLegend(
                    categories.map((c, i) => ({
                        label: c.name || c.category_name || 'Unknown',
                        color: Charts.COLORS[i % Charts.COLORS.length],
                        percentage: c.percentage,
                    }))
                );
            } else {
                document.getElementById('pie-chart-container').innerHTML = `
                    <div class="empty-state" style="padding:24px 0">
                        <div class="empty-icon"><i class="fas fa-chart-pie"></i></div>
                        <div class="empty-text">No expenses this month</div>
                    </div>
                `;
            }

            this.renderRecentTransactions(transactions);
            this.renderLoansWidget(loans);

        } catch (error) {
            console.error('Dashboard load error:', error);
            App.toast(error.message, 'error');
        }
    },

    updateStatsUI(report) {
        // Income
        const incEl = document.getElementById('stat-income');
        if (incEl) {
            const val = report.effective_income || 0;
            incEl.textContent = Utils.formatValue(val, this.privacyEnabled && !this.peekStates.income);
        }

        // Expenses
        const expEl = document.getElementById('stat-expenses');
        if (expEl) {
            const val = report.total_expenses || 0;
            expEl.textContent = Utils.formatValue(val, this.privacyEnabled && !this.peekStates.expenses);
        }

        // Salary
        const salEl = document.getElementById('stat-salary');
        if (salEl) {
            const val = report.salary || 0;
            salEl.textContent = Utils.formatValue(val, this.privacyEnabled && !this.peekStates.salary);
        }
    },

    renderBalance() {
        const balEl = document.getElementById('balance-amount');
        if (!balEl) return;
        
        const isPeeked = this.peekStates.balance;
        const showPercent = (this.privacyEnabled && !isPeeked) || (!this.privacyEnabled && this.showBalancePercent);
        
        if (this.privacyEnabled && !isPeeked) {
            balEl.textContent = '₱ ••••';
        } else if (showPercent) {
            if (this.currentIncome <= 0) {
                balEl.textContent = '0.0%';
            } else {
                const pct = (this.currentBalance / this.currentIncome) * 100;
                balEl.textContent = pct.toFixed(1) + '%';
            }
        } else {
            balEl.textContent = Utils.formatCurrency(this.currentBalance);
        }

        // Color the text based on balance (on dark card, always use card-text)
        // The card handles its own color via CSS, so we just set the class for accessibility
        balEl.className = `balance-amount animate-count`;
    },

    renderLoansWidget(loans) {
        const container = document.getElementById('loans-widget-container');
        if (!container) return;

        const activeLoans = loans.filter(l => l.status !== 'completed');
        if (activeLoans.length === 0) {
            container.innerHTML = '';
            return;
        }

        const totalRemaining = activeLoans.reduce((sum, l) => sum + ((l.target_amount || 0) - (l.current_amount || 0)), 0);

        container.innerHTML = `
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Active Loans</span>
                    <a href="#/savings" class="section-action">View All</a>
                </div>
                <div class="card" style="padding: 16px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <span class="text-sm text-secondary">Remaining Payables</span>
                        <span class="font-bold text-expense">${Utils.formatCurrency(totalRemaining)}</span>
                    </div>
                    <div style="font-size: 13px; color: var(--color-text-secondary);">
                        You have ${activeLoans.length} active loan${activeLoans.length > 1 ? 's' : ''}.
                    </div>
                </div>
            </div>
        `;
    },

    renderRecentTransactions(transactions) {
        const container = document.getElementById('recent-transactions');
        if (!container) return;

        const recent = transactions.slice(0, 5);

        if (!recent.length) {
            container.innerHTML = `
                <div class="empty-state" style="padding:16px 0">
                    <div class="empty-icon"><i class="fas fa-credit-card"></i></div>
                    <div class="empty-title">No transactions yet</div>
                    <div class="empty-text">Tap the + button to add your first transaction</div>
                </div>
            `;
            return;
        }

        container.innerHTML = recent.map((txn, i) => {
            const isExpense = txn.type === 'expense';
            const date = Utils.parseTimestamp(txn.date);
            return `
                <div class="list-item animate-card" style="animation-delay:${i * 50}ms" data-txn-id="${txn.id}">
                    <div class="list-item-icon" style="background:${isExpense ? 'rgba(239,68,68,0.12)' : 'rgba(46,204,113,0.12)'}; color:${isExpense ? 'var(--color-expense)' : 'var(--color-income)'}">
                        <i class="fas ${isExpense ? 'fa-arrow-up' : 'fa-arrow-down'}"></i>
                    </div>
                    <div class="list-item-content">
                        <div class="list-item-title">${Utils.escapeHtml(txn.category_name || 'Unknown')}</div>
                        <div class="list-item-sub">${txn.note ? Utils.escapeHtml(txn.note) : Utils.formatDate(date, 'relative')}</div>
                    </div>
                    <div class="list-item-right">
                        <div class="list-item-amount ${isExpense ? 'text-expense' : 'text-income'}">
                            ${isExpense ? '-' : '+'}${Utils.formatValue(txn.amount, this.privacyEnabled)}
                        </div>
                        <div class="list-item-date">${Utils.formatDate(date, 'short')}</div>
                    </div>
                </div>
            `;
        }).join('');
    },

    showSalaryModal() {
        const month = State.get('currentMonth');
        App.showModal('Set Monthly Salary', `
            <p class="text-sm text-secondary" style="margin-bottom:16px">
                Set your salary for ${Utils.monthKeyToText(month)}
            </p>
            <div class="input-group">
                <label for="salary-amount">Salary Amount (₱)</label>
                <input type="number" id="salary-amount" placeholder="e.g. 25000" min="0" step="100">
            </div>
            <button class="btn btn-primary btn-block" id="btn-save-salary">
                <span class="btn-text">Save Salary</span>
            </button>
        `);

        document.getElementById('btn-save-salary')?.addEventListener('click', async () => {
            const amount = parseFloat(document.getElementById('salary-amount').value);
            if (!amount || amount <= 0) {
                App.toast('Please enter a valid amount', 'warning');
                return;
            }

            const btn = document.getElementById('btn-save-salary');
            btn.classList.add('btn-loading');

            try {
                await API.setSalary(amount, month);
                App.closeModal();
                App.toast('Salary updated!', 'success');
                this.loadData();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });
    },
};
