/**
 * iWallet — API Client
 * Fetch wrapper with JWT authentication and caching.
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
        }

        // Offline interception for mutations
        if (!navigator.onLine && !options.skipQueue && method !== 'GET') {
            await OfflineManager.queueRequest(method, url, body);
            
            const fakeId = body.client_id;
            const optimisticObj = { ...body, id: fakeId, _isOffline: true };
            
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
        Cache.clearAll();
        State.reset();
    },

    // ─── Transactions (with cache) ───

    async getTransactions(month) {
        const cacheKey = `txn_${month}`;
        const cached = Cache.get(cacheKey);
        if (cached) {
            // Return cached, then fetch fresh in background
            this.get(`/transactions?month=${month}`).then(data => {
                Cache.set(cacheKey, data.transactions, 10);
                State.set('transactions', data.transactions);
            }).catch(() => {});
            return cached;
        }

        const data = await this.get(`/transactions?month=${month}`);
        Cache.set(cacheKey, data.transactions, 10);
        return data.transactions;
    },

    async createTransaction(txn) {
        const data = await this.post('/transactions', txn);
        if (data.transaction && data.transaction._isOffline) {
            const dateStr = txn.date || Utils.todayString();
            const month = dateStr.substring(0, 7);
            const cachedData = Cache.get(`txn_${month}`);
            if (cachedData) {
                cachedData.unshift(data.transaction);
                Cache.set(`txn_${month}`, cachedData, 10);
                State.set('transactions', cachedData);
            }
        } else {
            Cache.invalidate('txn_');
        }
        return data;
    },

    async updateTransaction(id, txn) {
        const data = await this.put(`/transactions/${id}`, txn);
        Cache.invalidate('txn_');
        return data;
    },

    async deleteTransaction(id) {
        const data = await this.del(`/transactions/${id}`);
        Cache.invalidate('txn_');
        return data;
    },

    // ─── Categories (with cache) ───

    async getCategories() {
        const cacheKey = 'categories';
        const cached = Cache.get(cacheKey);
        if (cached) {
            this.get('/categories').then(data => {
                Cache.set(cacheKey, data.categories, 30);
                State.set('categories', data.categories);
            }).catch(() => {});
            return cached;
        }

        const data = await this.get('/categories');
        Cache.set(cacheKey, data.categories, 30);
        return data.categories;
    },

    async createCategory(cat) {
        const data = await this.post('/categories', cat);
        if (data.category && data.category._isOffline) {
            const cachedData = Cache.get('categories');
            if (cachedData) {
                cachedData.push(data.category);
                Cache.set('categories', cachedData, 30);
                State.set('categories', cachedData);
            }
        } else {
            Cache.remove('categories');
        }
        return data;
    },

    async updateCategory(id, cat) {
        const data = await this.put(`/categories/${id}`, cat);
        Cache.remove('categories');
        return data;
    },

    async deleteCategory(id) {
        const data = await this.del(`/categories/${id}`);
        Cache.remove('categories');
        return data;
    },

    // ─── Salary ───

    async getSalary(month) {
        const data = await this.get(`/salary?month=${month}`);
        return data.salary;
    },

    async setSalary(amount, month) {
        return await this.post('/salary', { amount, month });
    },

    // ─── Savings ───

    async getSavings() {
        const data = await this.get('/savings');
        return data.savings;
    },

    async createSavings(savings) {
        return await this.post('/savings', savings);
    },

    async updateSavings(id, savings) {
        return await this.put(`/savings/${id}`, savings);
    },

    async deleteSavings(id) {
        return await this.del(`/savings/${id}`);
    },

    // ─── Loans ───

    async getLoans() {
        const data = await this.get('/loans');
        return data.loans;
    },

    async createLoan(loan) {
        return await this.post('/loans', loan);
    },

    async updateLoan(id, loan) {
        return await this.put(`/loans/${id}`, loan);
    },

    async deleteLoan(id) {
        return await this.del(`/loans/${id}`);
    },

    // ─── Reports ───

    async getMonthlyReport(month) {
        return await this.get(`/reports/monthly?month=${month}`);
    },

    async getTrends(months = 6) {
        return await this.get(`/reports/trends?months=${months}`);
    },

    // ─── Share ───

    async getInsights(month) {
        return await this.get(`/share/insights?month=${month}`);
    },

    // ─── Settings ───

    async getSettings() {
        return await this.get('/settings');
    },

    async updateSettings(settings) {
        return await this.put('/settings', settings);
    },

    async resetData() {
        return await this.post('/settings/reset', { confirm: true });
    },
};
