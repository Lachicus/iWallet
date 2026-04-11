/**
 * iWallet — Savings Page
 */

const SavingsPage = {
    render() {
        return `
            <div class="page-header">
                <h1 class="page-title">Savings & Loans</h1>
                <p class="page-subtitle">Track your financial goals</p>
            </div>

            <div class="tab-group" id="savings-tabs" style="margin-bottom:20px">
                <button class="tab-btn active" data-tab="savings"><i class="fas fa-piggy-bank"></i> Savings</button>
                <button class="tab-btn" data-tab="loans"><i class="fas fa-handshake"></i> Loans</button>
                <button class="tab-btn" data-tab="categories"><i class="fas fa-folder"></i> Categories</button>
            </div>

            <div id="savings-content">
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
            </div>
        `;
    },

    currentTab: 'savings',

    async init() {
        document.getElementById('savings-tabs')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.tab-btn');
            if (!btn) return;

            document.querySelectorAll('#savings-tabs .tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            this.currentTab = btn.dataset.tab;

            if (this.currentTab === 'categories') {
                // Navigate to categories page
                window.location.hash = '#/categories';
                return;
            }

            this.loadData();
        });

        this.loadData();
    },

    async loadData() {
        if (this.currentTab === 'savings') {
            await this.loadSavings();
        } else {
            await LoansPage.loadData();
        }
    },

    async loadSavings() {
        try {
            const savings = DataStore._isHydrated
                ? DataStore.get('savings')
                : await API.getSavings();
            State.set('savings', savings);
            this.renderSavings(savings);
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderSavings(savings) {
        const container = document.getElementById('savings-content');
        if (!container) return;

        if (!savings.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon"><i class="fas fa-bullseye"></i></div>
                    <div class="empty-title">No savings goals yet</div>
                    <div class="empty-text">Start saving towards something!</div>
                    <button class="btn btn-primary" id="btn-add-savings">Add Savings Goal</button>
                </div>
            `;
            document.getElementById('btn-add-savings')?.addEventListener('click', () => this.showAddModal());
            return;
        }

        const currentMonthKey = new Date().toISOString().slice(0, 7); // YYYY-MM

        container.innerHTML = savings.map(s => {
            const pct = s.target_amount > 0 ? Math.min((s.current_amount / s.target_amount) * 100, 100) : 0;
            const barClass = pct >= 100 ? '' : pct > 60 ? '' : pct > 30 ? 'warning' : 'danger';
            
            let monthlyNeededStr = '';
            if (s.deadline && s.status !== 'completed' && pct < 100) {
                // Calculate months difference
                const end = new Date(s.deadline + '-01');
                const start = new Date(currentMonthKey + '-01');
                let monthsDiff = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
                if (monthsDiff <= 0) monthsDiff = 1; // if due this month or past due, count as 1

                const needed = (s.target_amount - s.current_amount) / monthsDiff;
                monthlyNeededStr = `<div class="text-xs text-muted" style="margin-top:8px">Needed: <strong>${Utils.formatCurrency(needed)}</strong> / month until ${s.deadline}</div>`;
            }

            return `
                <div class="goal-card" data-savings-id="${s.id}">
                    <div class="goal-header">
                        <span class="goal-name">${Utils.escapeHtml(s.name)}</span>
                        <span class="badge ${s.status === 'completed' ? '' : 'badge-warning'}">${s.status}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill ${barClass}" style="width:${pct}%"></div>
                    </div>
                    <div class="goal-amounts">
                        <span>${Utils.formatCurrency(s.current_amount)}</span>
                        <span>${pct.toFixed(0)}%</span>
                        <span>${Utils.formatCurrency(s.target_amount)}</span>
                    </div>
                    ${monthlyNeededStr}
                </div>
            `;
        }).join('') + `
            <button class="btn btn-secondary btn-block" id="btn-add-savings" style="margin-top:12px">+ Add Goal</button>
        `;

        // Click handlers
        container.querySelectorAll('.goal-card').forEach(card => {
            card.addEventListener('click', () => {
                const s = savings.find(x => x.id === card.dataset.savingsId);
                if (s) this.showEditModal(s);
            });
        });

        document.getElementById('btn-add-savings')?.addEventListener('click', () => this.showAddModal());
    },

    showAddModal() {
        App.showModal('New Savings Goal', `
            <div class="input-group">
                <label for="savings-name">Goal Name</label>
                <input type="text" id="savings-name" placeholder="e.g. Emergency Fund" maxlength="100">
            </div>
            <div class="input-group">
                <label for="savings-target">Target Amount (₱)</label>
                <input type="number" id="savings-target" placeholder="e.g. 50000" min="0">
            </div>
            <div class="input-group">
                <label for="savings-current">Starting Amount (₱)</label>
                <input type="number" id="savings-current" value="0" min="0">
            </div>
            <div class="input-group">
                <label for="savings-deadline">Target Month / Year</label>
                <input type="month" id="savings-deadline" placeholder="YYYY-MM">
            </div>
            <button class="btn btn-primary btn-block" id="btn-create-savings">Create Goal</button>
        `);

        document.getElementById('btn-create-savings')?.addEventListener('click', async () => {
            const name = document.getElementById('savings-name').value.trim();
            const target = parseFloat(document.getElementById('savings-target').value);
            const current = parseFloat(document.getElementById('savings-current').value) || 0;
            const deadline = document.getElementById('savings-deadline').value || null;

            if (!name) { App.toast('Name is required', 'warning'); return; }
            if (!target || target <= 0) { App.toast('Target amount is required', 'warning'); return; }

            const btn = document.getElementById('btn-create-savings');
            btn.classList.add('btn-loading');

            try {
                await API.createSavings({ name, target_amount: target, current_amount: current, deadline });
                App.closeModal();
                App.toast('Goal created!', 'success');
                this.loadSavings();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });
    },

    showEditModal(s) {
        App.showModal('Edit Savings Goal', `
            <div class="input-group">
                <label for="edit-savings-name">Goal Name</label>
                <input type="text" id="edit-savings-name" value="${Utils.escapeHtml(s.name)}" maxlength="100">
            </div>
            <div class="input-row">
                <div class="input-group">
                    <label for="edit-savings-current">Current (₱)</label>
                    <input type="number" id="edit-savings-current" value="${s.current_amount}" min="0">
                </div>
                <div class="input-group">
                    <label for="edit-savings-target">Target (₱)</label>
                    <input type="number" id="edit-savings-target" value="${s.target_amount}" min="0">
                </div>
            </div>
            <div class="input-group">
                <label for="edit-savings-deadline">Target Month / Year</label>
                <input type="month" id="edit-savings-deadline" value="${s.deadline || ''}" placeholder="YYYY-MM">
            </div>
            <div class="input-group">
                <label for="edit-savings-status">Status</label>
                <select id="edit-savings-status">
                    <option value="active" ${s.status === 'active' ? 'selected' : ''}>Active</option>
                    <option value="completed" ${s.status === 'completed' ? 'selected' : ''}>Completed</option>
                </select>
            </div>
            <div style="display:flex;gap:8px;margin-top:16px">
                <button class="btn btn-primary" style="flex:1" id="btn-update-savings">Save</button>
                <button class="btn btn-danger btn-sm" id="btn-delete-savings"><i class="fas fa-trash"></i></button>
            </div>
        `);

        document.getElementById('btn-update-savings')?.addEventListener('click', async () => {
            const btn = document.getElementById('btn-update-savings');
            btn.classList.add('btn-loading');

            try {
                await API.updateSavings(s.id, {
                    name: document.getElementById('edit-savings-name').value.trim(),
                    current_amount: parseFloat(document.getElementById('edit-savings-current').value) || 0,
                    target_amount: parseFloat(document.getElementById('edit-savings-target').value),
                    deadline: document.getElementById('edit-savings-deadline').value || null,
                    status: document.getElementById('edit-savings-status').value,
                });
                App.closeModal();
                App.toast('Goal updated!', 'success');
                this.loadSavings();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });

        document.getElementById('btn-delete-savings')?.addEventListener('click', async () => {
            if (!confirm('Delete this savings goal?')) return;

            const btn = document.getElementById('btn-delete-savings');
            btn.classList.add('btn-loading');

            try {
                await API.deleteSavings(s.id);
                App.closeModal();
                App.toast('Goal deleted', 'success');
                this.loadSavings();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });
    },
};
