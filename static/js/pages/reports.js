/**
 * iWallet — Reports Page
 */

const ReportsPage = {
    render() {
        const month = State.get('currentMonth');
        return `
            <div class="page-header">
                <h1 class="page-title">Reports</h1>
                <div class="month-selector" style="margin-top:8px">
                    <button class="month-btn" id="rpt-month-prev">‹</button>
                    <span class="month-label" id="rpt-month-label">${Utils.monthKeyToText(month)}</span>
                    <button class="month-btn" id="rpt-month-next">›</button>
                </div>
            </div>

            <!-- Summary Stats -->
            <div class="card" style="margin-bottom:16px" id="report-summary">
                <div class="skeleton skeleton-card" style="height:120px"></div>
            </div>

            <!-- Category Breakdown -->
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Category Breakdown</span>
                </div>
                <div id="category-breakdown">
                    <div class="skeleton skeleton-card"></div>
                </div>
            </div>

            <!-- Trends Chart -->
            <div class="section">
                <div class="section-header">
                    <span class="section-title">Monthly Trends</span>
                </div>
                <div class="chart-container">
                    <canvas id="trends-chart"></canvas>
                </div>
            </div>

            <!-- Share Section -->
            <div class="section" style="text-align:center">
                <a href="#/share" class="btn btn-primary">
                    <i class="fas fa-share-square"></i> Share Your Insights
                </a>
            </div>
        `;
    },

    async init() {
        document.getElementById('rpt-month-prev')?.addEventListener('click', () => {
            const month = Utils.shiftMonthKey(State.get('currentMonth'), -1);
            State.set('currentMonth', month);
            document.getElementById('rpt-month-label').textContent = Utils.monthKeyToText(month);
            this.loadData();
        });

        document.getElementById('rpt-month-next')?.addEventListener('click', () => {
            const month = Utils.shiftMonthKey(State.get('currentMonth'), 1);
            State.set('currentMonth', month);
            document.getElementById('rpt-month-label').textContent = Utils.monthKeyToText(month);
            this.loadData();
        });

        this.loadData();
    },

    async loadData() {
        const month = State.get('currentMonth');

        try {
            // Ensure current month is loaded
            await DataStore.ensureMonth(month);

            // Compute report client-side from DataStore (zero network)
            const report = DataStore.computeReport(month);

            // For trends, ensure we have the last 6 months loaded
            const now = new Date();
            const monthPromises = [];
            for (let i = 0; i < 6; i++) {
                let y = now.getFullYear();
                let m = now.getMonth() + 1 - i;
                while (m <= 0) { m += 12; y--; }
                const mk = `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}`;
                monthPromises.push(DataStore.ensureMonth(mk));
            }
            await Promise.all(monthPromises);
            const trendsData = DataStore.computeTrends(6);

            this.renderSummary(report);
            this.renderCategoryBreakdown(report.category_breakdown || []);
            this.renderTrendsChart(trendsData);
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderSummary(report) {
        const container = document.getElementById('report-summary');
        if (!container) return;

        const burnRate = report.burn_rate || 0;
        const burnClass = burnRate > 80 ? 'danger' : burnRate > 50 ? 'warning' : '';
        
        const topCat = report.category_breakdown?.length 
            ? Utils.escapeHtml(report.category_breakdown[0].category_name || report.category_breakdown[0].name || 'Unknown') 
            : 'None';
        const activeDays = Object.keys(report.daily_spending || {}).length || 1;
        const avgDaily = (report.total_expenses / activeDays).toFixed(2);

        container.innerHTML = `
            <div style="display:flex;justify-content:space-between;margin-bottom:16px">
                <div>
                    <div class="text-xs text-secondary" style="text-transform:uppercase;letter-spacing:0.5px">Income</div>
                    <div class="font-bold text-income" style="font-size:1.25rem">${Utils.formatCurrency(report.effective_income || 0)}</div>
                </div>
                <div style="text-align:right">
                    <div class="text-xs text-secondary" style="text-transform:uppercase;letter-spacing:0.5px">Expenses</div>
                    <div class="font-bold text-expense" style="font-size:1.25rem">${Utils.formatCurrency(report.total_expenses || 0)}</div>
                </div>
            </div>
            <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">
                <span class="text-sm text-secondary">Burn Rate</span>
                <span class="font-semibold ${burnRate > 80 ? 'text-expense' : burnRate > 50 ? 'text-warning' : 'text-income'}">${burnRate}%</span>
            </div>
            <div class="progress-bar">
                <div class="progress-fill ${burnClass}" style="width:${Math.min(burnRate, 100)}%"></div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:space-between;border-bottom:1px solid var(--color-border-light);padding-bottom:12px">
                <span class="text-sm text-secondary">Balance</span>
                <span class="font-bold ${(report.balance || 0) >= 0 ? 'text-income' : 'text-expense'}">${Utils.formatCurrency(report.balance || 0)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;margin-top:12px">
                <div style="text-align:left;flex:1">
                    <div class="text-xs text-secondary">Txns</div>
                    <div class="font-bold font-sm">${report.transaction_count || 0}</div>
                </div>
                <div style="text-align:center;flex:1">
                    <div class="text-xs text-secondary">Top Category</div>
                    <div class="font-bold font-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${topCat}</div>
                </div>
                <div style="text-align:right;flex:1">
                    <div class="text-xs text-secondary">Daily Avg</div>
                    <div class="font-bold font-sm text-expense">₱${avgDaily}</div>
                </div>
            </div>
        `;
    },

    renderCategoryBreakdown(categories) {
        const container = document.getElementById('category-breakdown');
        if (!container) return;

        if (!categories.length) {
            container.innerHTML = '<div class="empty-state"><div class="empty-text">No expense data</div></div>';
            return;
        }

        container.innerHTML = categories.map((cat, i) => {
            const color = Charts.COLORS[i % Charts.COLORS.length];
            return `
                <div class="report-category-bar">
                    <span style="width:100px;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
                        ${Utils.escapeHtml(cat.name || cat.category_name || 'Unknown')}
                    </span>
                    <div class="report-bar-track">
                        <div class="report-bar-fill" style="width:${cat.percentage || 0}%;background:${color}">
                            ${(cat.percentage || 0) > 15 ? `${cat.percentage}%` : ''}
                        </div>
                    </div>
                    <span style="width:80px;text-align:right;font-size:12px;font-weight:600">
                        ${Utils.formatCurrency(cat.amount)}
                    </span>
                </div>
            `;
        }).join('');
    },

    renderTrendsChart(trends) {
        if (!trends.length) return;

        const reversed = [...trends].reverse();
        Charts.drawBarChart('trends-chart', reversed.map((t, i) => ({
            label: t.month.split('-')[1] + '/' + t.month.split('-')[0].slice(2),
            value: t.expenses,
            color: Charts.COLORS[i % Charts.COLORS.length],
        })), { height: 200 });
    },
};
