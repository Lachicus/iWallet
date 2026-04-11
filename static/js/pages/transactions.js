/**
 * iWallet — Transactions Page
 */

const TransactionsPage = {
    render() {
        const month = State.get('currentMonth');
        return `
            <div class="page-header">
                <h1 class="page-title">Transactions</h1>
                <div class="month-selector" style="margin-top:8px">
                    <button class="month-btn" id="txn-month-prev">‹</button>
                    <span class="month-label" id="txn-month-label">${Utils.monthKeyToText(month)}</span>
                    <button class="month-btn" id="txn-month-next">›</button>
                </div>
            </div>

            <!-- Summary Row -->
            <div class="card card-flat" style="margin-bottom:16px;padding:12px 16px">
                <div class="txn-summary-row">
                    <span class="text-secondary text-sm">Total Expenses</span>
                    <span class="font-semibold text-expense" id="txn-total-expense">₱0</span>
                </div>
                <div class="txn-summary-row">
                    <span class="text-secondary text-sm">Total Income</span>
                    <span class="font-semibold text-income" id="txn-total-income">₱0</span>
                </div>
            </div>

            <!-- Filters -->
            <div class="txn-filters" id="txn-filters">
                <button class="chip active" data-filter="all">All</button>
                <button class="chip" data-filter="expense">Expenses</button>
                <button class="chip" data-filter="income">Income</button>
            </div>

            <!-- Transaction List -->
            <div id="txn-list">
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
            </div>
        `;
    },

    currentFilter: 'all',
    allTransactions: [],

    async init() {
        // Month nav
        document.getElementById('txn-month-prev')?.addEventListener('click', () => {
            const month = Utils.shiftMonthKey(State.get('currentMonth'), -1);
            State.set('currentMonth', month);
            document.getElementById('txn-month-label').textContent = Utils.monthKeyToText(month);
            this.loadData();
        });

        document.getElementById('txn-month-next')?.addEventListener('click', () => {
            const month = Utils.shiftMonthKey(State.get('currentMonth'), 1);
            State.set('currentMonth', month);
            document.getElementById('txn-month-label').textContent = Utils.monthKeyToText(month);
            this.loadData();
        });

        // Filter buttons
        document.getElementById('txn-filters')?.addEventListener('click', (e) => {
            const chip = e.target.closest('.chip');
            if (!chip) return;

            document.querySelectorAll('#txn-filters .chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            this.currentFilter = chip.dataset.filter;
            this.renderList();
        });

        this.loadData();
    },

    async loadData() {
        const month = State.get('currentMonth');

        try {
            // Ensure month data is loaded (no-op if cached)
            await DataStore.ensureMonth(month);
            const transactions = DataStore.get('transactions', month);

            this.allTransactions = transactions;
            State.set('transactions', transactions);

            // Update totals
            const totalExpense = transactions
                .filter(t => t.type === 'expense')
                .reduce((sum, t) => sum + (t.amount || 0), 0);
            const totalIncome = transactions
                .filter(t => t.type === 'income')
                .reduce((sum, t) => sum + (t.amount || 0), 0);

            const expEl = document.getElementById('txn-total-expense');
            const incEl = document.getElementById('txn-total-income');
            if (expEl) expEl.textContent = Utils.formatCurrency(totalExpense);
            if (incEl) incEl.textContent = Utils.formatCurrency(totalIncome);

            this.renderList();
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderList() {
        const container = document.getElementById('txn-list');
        if (!container) return;

        let filtered = this.allTransactions;
        if (this.currentFilter !== 'all') {
            filtered = filtered.filter(t => t.type === this.currentFilter);
        }

        if (!filtered.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon"><i class="fas fa-receipt"></i></div>
                    <div class="empty-title">No transactions found</div>
                    <div class="empty-text">Tap the + button to add one</div>
                </div>
            `;
            return;
        }

        // Group by date
        const grouped = Utils.groupBy(filtered, txn => {
            const d = Utils.parseTimestamp(txn.date);
            return d.toISOString().split('T')[0];
        });

        const sortedDates = Object.keys(grouped).sort().reverse();

        container.innerHTML = sortedDates.map(dateKey => {
            const txns = grouped[dateKey];
            return `
                <div class="date-group">
                    <div class="date-group-label">${Utils.relativeDate(new Date(dateKey + 'T00:00:00'))}</div>
                    ${txns.map(txn => this.renderTransaction(txn)).join('')}
                </div>
            `;
        }).join('');

        // Click handlers for edit
        container.querySelectorAll('.list-item[data-txn-id]').forEach(item => {
            item.addEventListener('click', () => {
                const txn = this.allTransactions.find(t => t.id === item.dataset.txnId);
                if (txn) this.showEditModal(txn);
            });
        });
    },

    renderTransaction(txn) {
        const isExpense = txn.type === 'expense';
        const date = Utils.parseTimestamp(txn.date);
        return `
            <div class="list-item" data-txn-id="${txn.id}">
                <div class="list-item-icon" style="background:${isExpense ? 'rgba(239,68,68,0.12)' : 'rgba(46,204,113,0.12)'}; color:${isExpense ? 'var(--color-expense)' : 'var(--color-income)'}">
                    <i class="fas ${isExpense ? 'fa-arrow-up' : 'fa-arrow-down'}"></i>
                </div>
                <div class="list-item-content">
                    <div class="list-item-title">${Utils.escapeHtml(txn.category_name || 'Unknown')}</div>
                    <div class="list-item-sub">${txn.note ? Utils.escapeHtml(txn.note) : '—'}</div>
                </div>
                <div class="list-item-right">
                    <div class="list-item-amount ${isExpense ? 'text-expense' : 'text-income'}">
                        ${isExpense ? '-' : '+'}${Utils.formatCurrency(txn.amount)}
                    </div>
                </div>
            </div>
        `;
    },

    showEditModal(txn) {
        const categories = State.get('categories') || [];
        const dateVal = txn.date ? Utils.parseTimestamp(txn.date).toISOString().split('T')[0] : Utils.todayString();

        App.showModal('Edit Transaction', `
            <div class="input-group">
                <label>Type</label>
                <div class="tab-group">
                    <button class="tab-btn ${txn.type === 'expense' ? 'active' : ''}" data-type="expense">Expense</button>
                    <button class="tab-btn ${txn.type === 'income' ? 'active' : ''}" data-type="income">Income</button>
                </div>
            </div>
            <div class="input-group">
                <label for="edit-txn-amount">Amount (₱)</label>
                <input type="number" id="edit-txn-amount" value="${txn.amount}" min="0" step="0.01">
            </div>
            <div class="input-group">
                <label for="edit-txn-category">Category</label>
                <select id="edit-txn-category">
                    ${categories.map(c => `<option value="${c.id}" ${c.id === txn.category_id ? 'selected' : ''}>${c.name}</option>`).join('')}
                </select>
            </div>
            <div class="input-group">
                <label for="edit-txn-date">Date</label>
                <input type="date" id="edit-txn-date" value="${dateVal}">
            </div>
            <div class="input-group">
                <label for="edit-txn-note">Note (optional)</label>
                <input type="text" id="edit-txn-note" value="${Utils.escapeHtml(txn.note || '')}" placeholder="Add a note...">
            </div>
            <div style="display:flex;gap:8px;margin-top:16px">
                <button class="btn btn-primary" style="flex:1" id="btn-update-txn">Update</button>
                <button class="btn btn-danger btn-sm" id="btn-delete-txn"><i class="fas fa-trash"></i></button>
            </div>
        `);

        let selectedType = txn.type;

        // Type toggle
        document.querySelectorAll('#modal .tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#modal .tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedType = btn.dataset.type;
            });
        });

        // Update
        document.getElementById('btn-update-txn')?.addEventListener('click', async () => {
            const amount = parseFloat(document.getElementById('edit-txn-amount').value);
            const catSelect = document.getElementById('edit-txn-category');
            const selectedCat = categories.find(c => c.id === catSelect.value);

            const btn = document.getElementById('btn-update-txn');
            btn.classList.add('btn-loading');

            try {
                await API.updateTransaction(txn.id, {
                    amount,
                    type: selectedType,
                    category_id: catSelect.value,
                    category_name: selectedCat ? selectedCat.name : txn.category_name,
                    date: document.getElementById('edit-txn-date').value,
                    note: document.getElementById('edit-txn-note').value,
                });

                App.closeModal();
                App.toast('Transaction updated!', 'success');
                this.loadData();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });

        // Delete
        document.getElementById('btn-delete-txn')?.addEventListener('click', async () => {
            if (!confirm('Delete this transaction?')) return;

            const btn = document.getElementById('btn-delete-txn');
            btn.classList.add('btn-loading');

            try {
                await API.deleteTransaction(txn.id);
                App.closeModal();
                App.toast('Transaction deleted', 'success');
                this.loadData();
            } catch (error) {
                btn.classList.remove('btn-loading');
                App.toast(error.message, 'error');
            }
        });
    },
};
