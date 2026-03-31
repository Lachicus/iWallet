/**
 * iWallet — Dashboard Page
 */

const DashboardPage = {
    showBalancePercent: false,
    privacyEnabled: false,
    currentBalance: 0,
    currentIncome: 0,
    cachedReport: null,

    render() {
        const month = State.get('currentMonth');
        return `
            <div class="page-header">
                <div class="month-selector">
                    <button class="month-btn" id="month-prev" aria-label="Previous month"><i class="fas fa-chevron-left"></i></button>
                    <span class="month-label" id="month-label">${Utils.monthKeyToText(month)}</span>
                    <button class="month-btn" id="month-next" aria-label="Next month"><i class="fas fa-chevron-right"></i></button>
                </div>
            </div>

            <!-- Balance Card -->
            <div class="dashboard-balance" id="balance-card" style="cursor: pointer;" title="Tap to toggle format">
                <div class="balance-label">Remaining Balance</div>
                <div class="balance-amount" id="balance-amount">
                    <div class="skeleton skeleton-title" style="margin:8px auto;width:180px;height:36px"></div>
                </div>
                <div class="balance-sub" id="balance-sub"></div>
            </div>

            <!-- Stats Grid -->
            <div class="stats-grid" id="stats-grid">
                <div class="stat-card">
                    <div class="stat-label">Income</div>
                    <div class="stat-value text-income" id="stat-income">—</div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">Expenses</div>
                    <div class="stat-value text-expense" id="stat-expenses">—</div>
                </div>
                <div class="stat-card" style="grid-column: span 2;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <div class="stat-label" style="display:flex;align-items:center;gap:8px">Salary <button id="btn-toggle-privacy" class="btn btn-ghost btn-sm" style="padding:0;height:auto"><i class="fas fa-eye"></i></button></div>
                            <div class="stat-value" id="stat-salary">—</div>
                        </div>
                        <button class="btn btn-ghost btn-sm" id="btn-set-salary" style="padding:6px 12px;font-size:12px;background:var(--color-primary-ghost);border-radius:var(--radius-full)">Set</button>
                    </div>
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

        // Toggle privacy
        document.getElementById('btn-toggle-privacy')?.addEventListener('click', async () => {
            this.privacyEnabled = !this.privacyEnabled;
            // Trigger UI update using cached report
            if (this.cachedReport) {
                this.updateStatsUI(this.cachedReport);
            }
            this.renderBalance();

            // Persist
            try {
                await API.updateSettings({ privacy_enabled: this.privacyEnabled });
                const user = State.get('user');
                if (user) {
                    user.privacy_enabled = this.privacyEnabled;
                    State.set('user', user);
                    localStorage.setItem('iwallet_user', JSON.stringify(user));
                }
            } catch (e) {}
        });

        // Toggle balance format
        document.getElementById('balance-card')?.addEventListener('click', async () => {
            if (this.privacyEnabled) return;
            this.showBalancePercent = !this.showBalancePercent;
            this.renderBalance();

            // Persist
            try {
                await API.updateSettings({ show_percent: this.showBalancePercent });
                const user = State.get('user');
                if (user) {
                    user.show_percent = this.showBalancePercent;
                    State.set('user', user);
                    localStorage.setItem('iwallet_user', JSON.stringify(user));
                }
            } catch (e) {}
        });

        this.loadData();
    },

    async loadData() {
        const month = State.get('currentMonth');

        try {
            const [report, transactions, loans] = await Promise.all([
                API.getMonthlyReport(month),
                API.getTransactions(month),
                API.getLoans().catch(() => [])
            ]);

            State.set('transactions', transactions);
            this.cachedReport = report;

            // Update balance
            this.currentBalance = report.balance || 0;
            this.currentIncome = report.effective_income || 0;
            this.renderBalance();
            
            const balSubEl = document.getElementById('balance-sub');
            if (balSubEl) {
                balSubEl.textContent = `${report.transaction_count || 0} transactions this month`;
            }

            // Removed `first_month_key` blocking navigation
            const prevBtn = document.getElementById('month-prev');
            if (prevBtn) {
                prevBtn.disabled = false;
                prevBtn.style.opacity = '1';
                prevBtn.style.cursor = 'pointer';
            }

            // Auto prompt salary
            if ((!report.salary || report.salary === 0) && !sessionStorage.getItem('salaryPrompted')) {
                sessionStorage.setItem('salaryPrompted', 'true');
                setTimeout(() => this.showSalaryModal(), 500);
            }

            // Update stats UI dynamically based on privacy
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

            // Recent transactions
            this.renderRecentTransactions(transactions);

            // Render loans widget
            this.renderLoansWidget(loans);

        } catch (error) {
            console.error('Dashboard load error:', error);
            App.toast(error.message, 'error');
        }
    },

    updateStatsUI(report) {
        const incomeEl = document.getElementById('stat-income');
        const expenseEl = document.getElementById('stat-expenses');
        const salaryEl = document.getElementById('stat-salary');
        if (incomeEl) incomeEl.textContent = this.privacyEnabled ? '₱ *****' : Utils.formatCurrency(report.effective_income || 0);
        if (expenseEl) expenseEl.textContent = this.privacyEnabled ? '₱ *****' : Utils.formatCurrency(report.total_expenses || 0);
        if (salaryEl) salaryEl.textContent = this.privacyEnabled ? '₱ *****' : Utils.formatCurrency(report.salary || 0);
    },

    renderBalance() {
        const balEl = document.getElementById('balance-amount');
        if (!balEl) return;
        
        if (this.showBalancePercent) {
            if (this.currentIncome <= 0) {
                balEl.textContent = '0.0%';
            } else {
                const pct = (this.currentBalance / this.currentIncome) * 100;
                balEl.textContent = pct.toFixed(1) + '%';
            }
        } else {
            balEl.textContent = Utils.formatCurrency(this.currentBalance);
        }
        balEl.className = `balance-amount ${this.currentBalance >= 0 ? 'text-income' : 'text-expense'}`;
    },

    renderLoansWidget(loans) {
        const container = document.getElementById('loans-widget-container');
        if (!container) return;

        const activeLoans = loans.filter(l => l.status !== 'completed');
        if (activeLoans.length === 0) {
            container.innerHTML = ''; // Hide if no active loans
            return;
        }

        const totalRemaining = activeLoans.reduce((sum, l) => sum + ((l.target_amount || 0) - (l.current_amount || 0)), 0);

        container.innerHTML = `
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Active Loans</span>
                    <a href="#/savings" class="section-action">View All</a>
                </div>
                <div class="card card-flat" style="padding: 16px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <span class="text-sm text-secondary">Remaining Payables</span>
                        <span class="font-bold text-expense">${Utils.formatCurrency(totalRemaining)}</span>
                    </div>
                    <div style="font-size: 13px; color: var(--color-secondary);">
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

        container.innerHTML = recent.map(txn => {
            const isExpense = txn.type === 'expense';
            const date = Utils.parseTimestamp(txn.date);
            return `
                <div class="list-item" data-txn-id="${txn.id}">
                    <div class="list-item-icon" style="background:${isExpense ? 'rgba(239,68,68,0.12)' : 'rgba(46,204,113,0.12)'}; color:${isExpense ? 'var(--color-expense)' : 'var(--color-income)'}">
                        <i class="fas ${isExpense ? 'fa-arrow-up' : 'fa-arrow-down'}"></i>
                    </div>
                    <div class="list-item-content">
                        <div class="list-item-title">${Utils.escapeHtml(txn.category_name || 'Unknown')}</div>
                        <div class="list-item-sub">${txn.note ? Utils.escapeHtml(txn.note) : Utils.formatDate(date, 'relative')}</div>
                    </div>
                    <div class="list-item-right">
                        <div class="list-item-amount ${isExpense ? 'text-expense' : 'text-income'}">
                            ${isExpense ? '-' : '+'}${Utils.formatCurrency(txn.amount)}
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
            <button class="btn btn-primary btn-block" id="btn-save-salary">Save Salary</button>
        `);

        document.getElementById('btn-save-salary')?.addEventListener('click', async () => {
            const amount = parseFloat(document.getElementById('salary-amount').value);
            if (!amount || amount <= 0) {
                App.toast('Please enter a valid amount', 'warning');
                return;
            }

            try {
                await API.setSalary(amount, month);
                App.closeModal();
                App.toast('Salary updated!', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });
    },
};
