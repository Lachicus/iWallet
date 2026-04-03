/**
 * iWallet — API Client
 * Fetch wrapper with JWT authentication.
 * Reads delegate to DataStore; mutations update DataStore after success.
 */

const API = {
    BASE_URL: '/api',
    TOKEN_KEY: 'iwallet_token',

    /**
     * Get stored JWT token.
     */
    getToken() {
        return localStorage.getItem(this.TOKEN_KEY);
    },

    /**
     * Store JWT token.
     */
    setToken(token) {
        localStorage.setItem(this.TOKEN_KEY, token);
    },

    /**
     * Remove JWT token.
     */
    clearToken() {
        localStorage.removeItem(this.TOKEN_KEY);
    },

    /**
     * Check if user is authenticated.
     */
    isAuthenticated() {
        const token = this.getToken();
        if (!token) return false;

        // Check token expiry (decode JWT without verification)
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            return payload.exp * 1000 > Date.now();
        } catch (e) {
            return false;
        }
    },

    /**
     * Get days until token expires.
     */
    tokenDaysRemaining() {
        const token = this.getToken();
        if (!token) return 0;
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const msRemaining = payload.exp * 1000 - Date.now();
            return Math.floor(msRemaining / (1000 * 60 * 60 * 24));
        } catch (e) {
            return 0;
        }
    },

    /**
     * Core fetch wrapper.
     */
    async request(method, path, body = null, options = {}) {
        const url = this.BASE_URL + path;
        const headers = { 'Content-Type': 'application/json' };

        const token = this.getToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        const config = {
            method,
            headers,
        };

        if (body && method !== 'GET') {
            // Generate client ID and timestamp for mutations
            if (!body.client_id) body.client_id = Utils.uid();
            if (!body.action_timestamp) body.action_timestamp = Date.now();
            config.body = JSON.stringify(body);

            // Track mutation in flight to prevent sync overwrite
            if (typeof DataStore !== 'undefined') {
                DataStore._pendingMutations.add(body.client_id);
                if (body.id) DataStore._pendingMutations.add(body.id);
            }
        }

        // Offline interception for mutations
        if (!navigator.onLine && !options.skipQueue && method !== 'GET') {
            await OfflineManager.queueRequest(method, url, body);
            
            const fakeId = body.client_id;
            const optimisticObj = { ...body, id: fakeId, _isOffline: true };
            
            // Remove from pending set if going to offline queue (it stands on its own now)
            if (typeof DataStore !== 'undefined') {
                DataStore._pendingMutations.delete(body.client_id);
            }

            return {
                message: 'Saved offline. Waiting to sync.',
                transaction: optimisticObj,
                category: optimisticObj,
                savings: optimisticObj,
                loan: optimisticObj,
                salary: body.amount || 0
            };
        }

        try {
            const response = await fetch(url, config);

            // Cleanup pending mutation tracking
            if (body?.client_id && typeof DataStore !== 'undefined') {
                DataStore._pendingMutations.delete(body.client_id);
                if (body.id) DataStore._pendingMutations.delete(body.id);
            }

            // Handle token expiry
            if (response.status === 401) {
                const data = await response.json();
                if (data.code === 'TOKEN_EXPIRED') {
                    this.clearToken();
                    window.location.hash = '#/login';
                    App.showAuth();
                }
                throw new Error(data.error || 'Authentication failed');
            }

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error || `Request failed (${response.status})`);
            }

            // Handle binary responses (images)
            if (options.blob) {
                return await response.blob();
            }

            return await response.json();
        } catch (error) {
            if (error.message === 'Failed to fetch' && !navigator.onLine) {
                throw new Error('You are offline. Please check your connection.');
            }
            throw error;
        }
    },

    // ─── Shorthand Methods ───

    get(path) { return this.request('GET', path); },
    post(path, body) { return this.request('POST', path, body); },
    put(path, body) { return this.request('PUT', path, body); },
    del(path) { return this.request('DELETE', path); },

    // ─── Auth ───

    async register(username, passcode) {
        const data = await this.post('/auth/register', { username, passcode });
        this.setToken(data.token);
        return data;
    },

    async login(username, passcode) {
        const data = await this.post('/auth/login', { username, passcode });
        this.setToken(data.token);
        return data;
    },

    async refreshToken() {
        const data = await this.post('/auth/refresh');
        this.setToken(data.token);
        return data;
    },

    logout() {
        this.clearToken();
        DataStore.reset();
        State.reset();
    },

    // ─── Transactions ───
    // Reads delegate to DataStore. Mutations hit the server, then update DataStore.

    async getTransactions(month) {
        // Serve from DataStore (zero network)
        if (DataStore._isHydrated && DataStore.hasMonth(month)) {
            return DataStore.get('transactions', month);
        }
        // Month not yet loaded — fetch it
        return await DataStore.ensureMonth(month);
    },

    async createTransaction(txn) {
        const data = await this.post('/transactions', txn);
        // Update local store immediately
        if (data.transaction) {
            DataStore.applyMutation('transactions', 'create', data);
            // If savings type, also update savings in store
            if (txn.type === 'savings' && txn.category_id) {
                const savings = DataStore.get('savings');
                const goal = savings.find(s => s.id === txn.category_id);
                if (goal) {
                    goal.current_amount = (goal.current_amount || 0) + (txn.amount || 0);
                    DataStore.applyMutation('savings', 'update', { savings: goal });
                }
            }
        }
        return data;
    },

    async updateTransaction(id, txn) {
        const data = await this.put(`/transactions/${id}`, txn);
        if (data.transaction) {
            DataStore.applyMutation('transactions', 'update', data);
        }
        return data;
    },

    async deleteTransaction(id) {
        // Get the txn before deleting for local state update
        const month = State.get('currentMonth');
        const existing = DataStore.get('transactions', month).find(t => t.id === id);
        const data = await this.del(`/transactions/${id}`);
        DataStore.applyMutation('transactions', 'delete', { id, transaction: existing || { id } });
        return data;
    },

    // ─── Categories ───

    async getCategories() {
        // Always serve from DataStore
        if (DataStore._isHydrated) {
            return DataStore.get('categories');
        }
        // Fallback for pre-hydration
        const data = await this.get('/categories');
        return data.categories;
    },

    async createCategory(cat) {
        const data = await this.post('/categories', cat);
        if (data.category) {
            DataStore.applyMutation('categories', 'create', data);
        }
        return data;
    },

    async updateCategory(id, cat) {
        const data = await this.put(`/categories/${id}`, cat);
        if (data.category) {
            DataStore.applyMutation('categories', 'update', data);
        }
        return data;
    },

    async deleteCategory(id) {
        const data = await this.del(`/categories/${id}`);
        DataStore.applyMutation('categories', 'delete', { id, category: { id } });
        return data;
    },

    // ─── Salary ───

    async getSalary(month) {
        // Serve from DataStore
        if (DataStore._isHydrated && DataStore.hasMonth(month)) {
            return DataStore.get('salary', month);
        }
        const data = await this.get(`/salary?month=${month}`);
        return data.salary;
    },

    async setSalary(amount, month) {
        const data = await this.post('/salary', { amount, month });
        DataStore.applyMutation('salary', 'update', { amount, month });
        return data;
    },

    // ─── Savings ───

    async getSavings() {
        if (DataStore._isHydrated) {
            return DataStore.get('savings');
        }
        const data = await this.get('/savings');
        return data.savings;
    },

    async createSavings(savings) {
        const data = await this.post('/savings', savings);
        if (data.savings) {
            DataStore.applyMutation('savings', 'create', data);
        }
        return data;
    },

    async updateSavings(id, savings) {
        const data = await this.put(`/savings/${id}`, savings);
        if (data.savings) {
            DataStore.applyMutation('savings', 'update', data);
        }
        return data;
    },

    async deleteSavings(id) {
        const data = await this.del(`/savings/${id}`);
        DataStore.applyMutation('savings', 'delete', { id, savings: { id } });
        return data;
    },

    // ─── Loans ───

    async getLoans() {
        if (DataStore._isHydrated) {
            return DataStore.get('loans');
        }
        const data = await this.get('/loans');
        return data.loans;
    },

    async createLoan(loan) {
        const data = await this.post('/loans', loan);
        if (data.loan) {
            DataStore.applyMutation('loans', 'create', data);
        }
        return data;
    },

    async updateLoan(id, loan) {
        const data = await this.put(`/loans/${id}`, loan);
        if (data.loan) {
            DataStore.applyMutation('loans', 'update', data);
        }
        return data;
    },

    async deleteLoan(id) {
        const data = await this.del(`/loans/${id}`);
        DataStore.applyMutation('loans', 'delete', { id, loan: { id } });
        return data;
    },

    // ─── Reports ───

    async getMonthlyReport(month) {
        // Compute client-side from DataStore if hydrated
        if (DataStore._isHydrated && DataStore.hasMonth(month)) {
            return DataStore.computeReport(month);
        }
        // Fallback to server
        return await this.get(`/reports/monthly?month=${month}`);
    },

    async getTrends(months = 6) {
        // Compute client-side if we have enough months
        if (DataStore._isHydrated) {
            return { trends: DataStore.computeTrends(months) };
        }
        return await this.get(`/reports/trends?months=${months}`);
    },

    // ─── Share ───

    async getInsights(month) {
        return await this.get(`/share/insights?month=${month}`);
    },

    // ─── Settings ───

    async getSettings() {
        if (DataStore._isHydrated) {
            return { settings: DataStore.get('settings') };
        }
        return await this.get('/settings');
    },

    async updateSettings(settings) {
        const data = await this.put('/settings', settings);
        DataStore.applyMutation('settings', 'update', settings);
        return data;
    },

    async resetData() {
        const data = await this.post('/settings/reset', { confirm: true });
        // Full re-hydrate after reset
        await DataStore.hydrate();
        return data;
    },
};
