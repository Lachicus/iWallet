/**
 * iWallet — Loans Page
 * Tracks credit cards, loan apps, and personal loans.
 */

const LoansPage = {

    async loadData() {
        try {
            const loans = DataStore._isHydrated
                ? DataStore.get('loans')
                : await API.getLoans();
            State.set('loans', loans);
            this.renderLoans(loans);
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderLoans(loans) {
        const container = document.getElementById('savings-content');
        if (!container) return;

        if (!loans.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon"><i class="fas fa-credit-card"></i></div>
                    <div class="empty-title">No loans tracked</div>
                    <div class="empty-text">Track your credit cards, loan apps, and personal debts</div>
                    <button class="btn btn-primary" id="btn-add-loan">Add Loan</button>
                </div>
            `;
            document.getElementById('btn-add-loan')?.addEventListener('click', () => this.showAddModal());
            return;
        }

        const unpaid = loans.filter(l => l.status === 'unpaid');
        const paid = loans.filter(l => l.status === 'paid');

        const totalUnpaid = unpaid.reduce((s, l) => s + l.amount, 0);

        container.innerHTML = `
            <div class="loan-summary">
                <div class="loan-summary-card" style="grid-column: 1 / -1;">
                    <div class="loan-summary-label">Total Outstanding Debt</div>
                    <div class="loan-summary-amount text-expense">${Utils.formatCurrency(totalUnpaid)}</div>
                    <div class="loan-summary-count">${unpaid.length} active loans</div>
                </div>
            </div>

            ${this._renderLoanSection('Active Liabilities', unpaid)}
            ${this._renderLoanSection('Settled', paid)}

            <button class="btn btn-secondary btn-block" id="btn-add-loan" style="margin-top:12px">+ Add Loan</button>
        `;

        // Click handlers
        container.querySelectorAll('.loan-card[data-loan-id]').forEach(card => {
            card.addEventListener('click', (e) => {
                // Ignore if clicked on a button inside
                if (e.target.tagName === 'BUTTON') return;
                const loan = loans.find(l => l.id === card.dataset.loanId);
                if (loan) this.showEditModal(loan);
            });
        });

        container.querySelectorAll('.btn-pay-loan').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const loanId = btn.dataset.loanId;
                try {
                    await API.updateLoan(loanId, { status: 'paid' });
                    App.toast('Loan marked as paid!', 'success');
                    this.loadData();
                } catch (err) { App.toast(err.message, 'error'); }
            });
        });

        document.getElementById('btn-add-loan')?.addEventListener('click', () => this.showAddModal());
    },

    _renderLoanSection(title, loans) {
        if (!loans.length) return '';

        return `
            <div class="section" style="margin-top:16px">
                <div class="section-header" style="margin-bottom:8px">
                    <span class="section-title">${title}</span>
                </div>
                ${loans.map(loan => this._renderLoanCard(loan)).join('')}
            </div>
        `;
    },

    _renderLoanCard(loan) {
        const isPaid = loan.status === 'paid';
        const date = loan.due_date ? Utils.parseTimestamp(loan.due_date) : null;
        const isOverdue = date && !isPaid && date < new Date();
        const iconMap = { 'credit_card': 'fa-credit-card', 'loan_app': 'fa-mobile-alt', 'person': 'fa-user' };

        const monthly = (loan.months && loan.months > 1) 
            ? `${Utils.formatCurrency(loan.amount / loan.months)} / month` 
            : `One-time payment`;

        return `
            <div class="loan-card ${isPaid ? 'loan-paid' : ''} ${isOverdue ? 'loan-overdue' : ''}" data-loan-id="${loan.id}">
                <div class="loan-card-header">
                    <div class="loan-card-person">
                        <span class="loan-card-icon"><i class="fas ${iconMap[loan.category] || 'fa-money-bill-wave'}"></i></span>
                        <div>
                            <div class="loan-card-name">${Utils.escapeHtml(loan.person_name)}</div>
                            <div class="loan-card-direction">${loan.payment_type === 'auto' ? '<i class="fas fa-bolt"></i> Auto-Deduct' : '<i class="fas fa-hand-holding-usd"></i> Manual'} • ${loan.months || 1} Months</div>
                        </div>
                    </div>
                    <div class="loan-card-amount text-expense">
                        ${Utils.formatCurrency(loan.amount)}
                    </div>
                </div>
                <div class="loan-card-footer" style="justify-content: space-between; margin-top: 8px;">
                    <div>
                        <span class="badge ${isPaid ? '' : isOverdue ? 'badge-danger' : 'badge-warning'}">
                            ${isPaid ? '<i class="fas fa-check"></i> Paid' : isOverdue ? '<i class="fas fa-clock"></i> Overdue' : '<i class="fas fa-hourglass-half"></i> Unpaid'}
                        </span>
                        <span class="text-xs text-secondary" style="margin-left: 6px;">${monthly}</span>
                    </div>
                    ${!isPaid ? `<button class="btn btn-primary btn-sm btn-pay-loan" style="padding: 4px 12px;" data-loan-id="${loan.id}">Pay Now</button>` : ''}
                </div>
            </div>
        `;
    },

    showAddModal() {
        App.showModal('Add Loan', `
            <div class="input-group">
                <label>Category</label>
                <div class="tab-group" id="loan-cat-tabs">
                    <button class="tab-btn active" data-cat="credit_card"><i class="fas fa-credit-card"></i> Credit Card</button>
                    <button class="tab-btn" data-cat="loan_app"><i class="fas fa-mobile-alt"></i> Loan App</button>
                    <button class="tab-btn" data-cat="person"><i class="fas fa-user"></i> Person</button>
                </div>
            </div>
            <div class="input-group">
                <label for="loan-person">Institution / Name</label>
                <input type="text" id="loan-person" placeholder="e.g. BDO, Tala, John..." maxlength="100">
            </div>
            <div class="input-group">
                <label for="loan-amount">Total Amount (₱)</label>
                <input type="number" id="loan-amount" placeholder="0.00" min="0" step="0.01" inputmode="decimal">
            </div>
            <div class="input-row">
                <div class="input-group">
                    <label for="loan-months">Duration (Months)</label>
                    <input type="number" id="loan-months" value="1" min="1" step="1">
                </div>
                <div class="input-group">
                    <label for="loan-payment-type">Payment Mode</label>
                    <select id="loan-payment-type">
                        <option value="manual"><i class="fas fa-hand-holding-usd"></i> Manual Pay</option>
                        <option value="auto"><i class="fas fa-bolt"></i> Auto-Deduct</option>
                    </select>
                </div>
            </div>
            <div class="input-group">
                <label for="loan-due">Due Date (optional)</label>
                <input type="date" id="loan-due">
            </div>
            <button class="btn btn-primary btn-block" id="btn-create-loan">Add Loan</button>
        `);

        let category = 'credit_card';
        document.querySelectorAll('#loan-cat-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#loan-cat-tabs .tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                category = btn.dataset.cat;
            });
        });

        document.getElementById('btn-create-loan')?.addEventListener('click', async () => {
            const person = document.getElementById('loan-person').value.trim();
            const amount = parseFloat(document.getElementById('loan-amount').value);
            const months = parseInt(document.getElementById('loan-months').value) || 1;
            const payment_type = document.getElementById('loan-payment-type').value;
            const due_date = document.getElementById('loan-due').value || null;

            if (!person) { App.toast('Name is required', 'warning'); return; }
            if (!amount || amount <= 0) { App.toast('Enter a valid amount', 'warning'); return; }

            try {
                await API.createLoan({ person_name: person, amount, category, months, payment_type, due_date });
                App.closeModal();
                App.toast('Loan added!', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });
    },

    showEditModal(loan) {
        const dateVal = loan.due_date ? Utils.parseTimestamp(loan.due_date).toISOString().split('T')[0] : '';

        App.showModal('Edit Loan', `
            <div class="input-group">
                <label>Category</label>
                <div class="tab-group" id="edit-loan-cat-tabs">
                    <button class="tab-btn ${loan.category === 'credit_card' ? 'active' : ''}" data-cat="credit_card"><i class="fas fa-credit-card"></i> Credit Card</button>
                    <button class="tab-btn ${loan.category === 'loan_app' ? 'active' : ''}" data-cat="loan_app"><i class="fas fa-mobile-alt"></i> Loan App</button>
                    <button class="tab-btn ${loan.category === 'person' ? 'active' : ''}" data-cat="person"><i class="fas fa-user"></i> Person</button>
                </div>
            </div>
            <div class="input-group">
                <label for="edit-loan-person">Institution / Name</label>
                <input type="text" id="edit-loan-person" value="${Utils.escapeHtml(loan.person_name)}" maxlength="100">
            </div>
            <div class="input-group">
                <label for="edit-loan-amount">Total Amount (₱)</label>
                <input type="number" id="edit-loan-amount" value="${loan.amount}" min="0" step="0.01">
            </div>
            <div class="input-row">
                <div class="input-group">
                    <label for="edit-loan-months">Duration (Months)</label>
                    <input type="number" id="edit-loan-months" value="${loan.months || 1}" min="1" step="1">
                </div>
                <div class="input-group">
                    <label for="edit-loan-payment-type">Payment Mode</label>
                    <select id="edit-loan-payment-type">
                        <option value="manual" ${loan.payment_type === 'manual' ? 'selected' : ''}><i class="fas fa-hand-holding-usd"></i> Manual Pay</option>
                        <option value="auto" ${loan.payment_type === 'auto' ? 'selected' : ''}><i class="fas fa-bolt"></i> Auto-Deduct</option>
                    </select>
                </div>
            </div>
            <div class="input-group">
                <label for="edit-loan-status">Status</label>
                <select id="edit-loan-status">
                    <option value="unpaid" ${loan.status === 'unpaid' ? 'selected' : ''}><i class="fas fa-hourglass-half"></i> Unpaid</option>
                    <option value="paid" ${loan.status === 'paid' ? 'selected' : ''}><i class="fas fa-check"></i> Paid</option>
                </select>
            </div>
            <div class="input-group">
                <label for="edit-loan-due">Due Date</label>
                <input type="date" id="edit-loan-due" value="${dateVal}">
            </div>
            <div style="display:flex;gap:8px;margin-top:16px">
                <button class="btn btn-primary" style="flex:1" id="btn-update-loan">Save</button>
                <button class="btn btn-danger btn-sm" id="btn-delete-loan"><i class="fas fa-trash"></i></button>
            </div>
        `);

        let selectedCat = loan.category;
        document.querySelectorAll('#edit-loan-cat-tabs .tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#edit-loan-cat-tabs .tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedCat = btn.dataset.cat;
            });
        });

        document.getElementById('btn-update-loan')?.addEventListener('click', async () => {
            try {
                await API.updateLoan(loan.id, {
                    person_name: document.getElementById('edit-loan-person').value.trim(),
                    amount: parseFloat(document.getElementById('edit-loan-amount').value),
                    category: selectedCat,
                    months: parseInt(document.getElementById('edit-loan-months').value) || 1,
                    payment_type: document.getElementById('edit-loan-payment-type').value,
                    status: document.getElementById('edit-loan-status').value,
                    due_date: document.getElementById('edit-loan-due').value || null,
                });
                App.closeModal();
                App.toast('Loan updated!', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });

        document.getElementById('btn-delete-loan')?.addEventListener('click', async () => {
            if (!confirm('Delete this loan?')) return;
            try {
                await API.deleteLoan(loan.id);
                App.closeModal();
                App.toast('Loan deleted', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });
    },
};
