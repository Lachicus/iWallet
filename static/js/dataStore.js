/**
 * iWallet — Centralized DataStore
 * 
 * Industry-grade data management layer that:
 * 1. Hydrates all data in one API call on login
 * 2. Persists to IndexedDB for instant loading on return visits
 * 3. Serves all page data from memory (zero network for navigation)
 * 4. Polls /api/sync/check for cross-device freshness
 * 5. Selectively re-fetches only changed data domains
 */

const DataStore = {
    // ─── In-Memory Data ─────────────────────────────────────────────────────
    _data: {
        transactions: {},   // { 'YYYY-MM': [...] }
        categories: [],
        savings: [],
        loans: [],
        salaries: {},       // { 'YYYY-MM': amount }
        settings: {},
    },
    _versions: {},          // { transactions: 42, categories: 5, ... }
    _hydratedMonths: [],    // Which months are loaded
    _listeners: {},         // { domain: [fn, ...] }
    _syncTimer: null,
    _isHydrated: false,
    _hydrationPromise: null, // Lock to prevent overlapping hydrations
    _pendingMutations: new Set(), // IDs of transactions currently in flight
    _firstMonthKey: null,   // Earliest month for pagination

    // ─── IndexedDB Config ───────────────────────────────────────────────────
    DB_NAME: 'iwallet_datastore_v1',
    STORE_NAME: 'data',
    _db: null,

    // ─── Sync Config ────────────────────────────────────────────────────────
    SYNC_INTERVAL_MS: 60000,  // 60 seconds

    // ═══════════════════════════════════════════════════════════════════════
    // INITIALIZATION
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Open IndexedDB connection.
     */
    async _initDB() {
        if (this._db) return this._db;

        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, 1);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.STORE_NAME)) {
                    db.createObjectStore(this.STORE_NAME, { keyPath: 'key' });
                }
            };

            request.onsuccess = (e) => {
                this._db = e.target.result;
                resolve(this._db);
            };

            request.onerror = (e) => {
                console.warn('DataStore: IndexedDB init failed', e);
                reject(e);
            };
        });
    },

    /**
     * Save a value to IndexedDB.
     */
    async _persist(key, value) {
        try {
            const db = await this._initDB();
            const tx = db.transaction([this.STORE_NAME], 'readwrite');
            const store = tx.objectStore(this.STORE_NAME);
            store.put({ key, value, timestamp: Date.now() });
        } catch (e) {
            console.warn('DataStore: persist failed for', key, e);
        }
    },

    /**
     * Read a value from IndexedDB.
     */
    async _restore(key) {
        try {
            const db = await this._initDB();
            return new Promise((resolve) => {
                const tx = db.transaction([this.STORE_NAME], 'readonly');
                const store = tx.objectStore(this.STORE_NAME);
                const request = store.get(key);
                request.onsuccess = () => resolve(request.result?.value ?? null);
                request.onerror = () => resolve(null);
            });
        } catch (e) {
            return null;
        }
    },

    /**
     * Clear all persisted data (logout).
     */
    async _clearDB() {
        try {
            const db = await this._initDB();
            const tx = db.transaction([this.STORE_NAME], 'readwrite');
            tx.objectStore(this.STORE_NAME).clear();
        } catch (e) {
            console.warn('DataStore: clearDB failed', e);
        }
    },

    // ═══════════════════════════════════════════════════════════════════════
    // HYDRATION — One-time full data load
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Try to restore data from IndexedDB for instant display,
     * then hydrate from server in the background.
     */
    async quickBoot() {
        // Restore from IndexedDB for instant UI
        const cached = await this._restore('store_snapshot');
        if (cached) {
            this._data = cached.data || this._data;
            this._versions = cached.versions || {};
            this._hydratedMonths = cached.hydratedMonths || [];
            this._firstMonthKey = cached.firstMonthKey || null;
            this._isHydrated = true;

            // Push to State for reactive pages
            this._pushToState();

            // Background refresh to check for updates
            this._backgroundRefresh();
        } else {
            // No cached data — full hydrate
            await this.hydrate();
        }
    },

    /**
     * Full hydration from /api/sync/hydrate.
     * Called on first login or when full refresh is needed.
     */
    async hydrate() {
        if (this._hydrationPromise) return this._hydrationPromise;

        this._hydrationPromise = (async () => {
            try {
                const response = await API.request('GET', '/sync/hydrate');

                this._data.transactions = response.transactions || {};
                this._data.categories = response.categories || [];
                this._data.savings = response.savings || [];
                this._data.loans = response.loans || [];
                this._data.salaries = response.salaries || {};
                this._data.settings = response.settings || {};
                this._versions = response.versions || {};
                this._hydratedMonths = response.hydrated_months || [];
                this._firstMonthKey = response.first_month_key || Utils.getCurrentMonthKey();
                this._isHydrated = true;

                // Push to State for reactive pages
                this._pushToState();

                // Persist to IndexedDB
                await this._saveSnapshot();

                return true;
            } catch (error) {
                console.error('DataStore: hydration failed', error);
                return false;
            } finally {
                this._hydrationPromise = null;
            }
        })();

        return this._hydrationPromise;
    },

    /**
     * Push current in-memory data to State for reactive UI updates.
     */
    _pushToState() {
        const month = State.get('currentMonth');
        State.set('categories', this._data.categories);
        State.set('savings', this._data.savings);
        State.set('loans', this._data.loans);

        if (this._data.transactions[month]) {
            State.set('transactions', this._data.transactions[month]);
        }

        if (this._data.settings) {
            const user = State.get('user');
            if (user) {
                // Merge settings into user object
                user.privacy_enabled = this._data.settings.privacy_enabled;
                user.show_percent = this._data.settings.show_percent;
                user.display_name = this._data.settings.display_name;
                user.theme = this._data.settings.theme;
                State.set('user', { ...user });
            }
        }
        
        if (this._firstMonthKey) {
            State.set('firstMonthKey', this._firstMonthKey);
        }
    },

    /**
     * Save current state to IndexedDB for quick boot next time.
     */
    async _saveSnapshot() {
        await this._persist('store_snapshot', {
            data: this._data,
            versions: this._versions,
            hydratedMonths: this._hydratedMonths,
            firstMonthKey: this._firstMonthKey,
        });
    },

    // ═══════════════════════════════════════════════════════════════════════
    // DATA ACCESS — Read from memory (zero network)
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Get data for a domain. For transactions/salary, pass month key.
     */
    get(domain, month) {
        switch (domain) {
            case 'transactions':
                if (month) return this._data.transactions[month] || [];
                return this._data.transactions;
            case 'categories':
                return this._data.categories || [];
            case 'savings':
                return this._data.savings || [];
            case 'loans':
                return this._data.loans || [];
            case 'salary':
                if (month) return this._data.salaries[month] ?? 0;
                return this._data.salaries;
            case 'settings':
                return this._data.settings || {};
            default:
                return null;
        }
    },

    /**
     * Check if a month's transaction data has been loaded.
     */
    hasMonth(month) {
        return this._hydratedMonths.includes(month);
    },

    /**
     * Load a specific month's data if not already loaded.
     * This is the ONLY time we hit the network for reads during navigation.
     */
    async ensureMonth(month) {
        if (this.hasMonth(month)) return this._data.transactions[month] || [];

        try {
            const response = await API.request('GET', `/sync/fetch?domain=transactions&month=${month}`);
            this._data.transactions[month] = response.transactions || [];
            this._hydratedMonths.push(month);

            // Also fetch salary for this month
            const salaryResp = await API.request('GET', `/sync/fetch?domain=salary&month=${month}`);
            this._data.salaries[month] = salaryResp.salary ?? 0;

            // Persist updated snapshot
            await this._saveSnapshot();

            return this._data.transactions[month];
        } catch (error) {
            console.error('DataStore: ensureMonth failed for', month, error);
            return [];
        }
    },

    // ═══════════════════════════════════════════════════════════════════════
    // CLIENT-SIDE REPORT COMPUTATION
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Compute a monthly report from cached transaction data.
     * Replaces the /api/reports/monthly endpoint for cached months.
     */
    computeReport(month) {
        const transactions = this.get('transactions', month) || [];
        const salary = this.get('salary', month) || 0;

        let totalIncome = 0;
        let totalExpenses = 0;
        const byCategory = {};
        const dailySpending = {};

        for (const t of transactions) {
            const amount = t.amount || 0;

            if (t.type === 'income') {
                totalIncome += amount;
            } else {
                totalExpenses += amount;

                const catId = t.category_id || 'unknown';
                if (!byCategory[catId]) {
                    byCategory[catId] = { amount: 0, count: 0, name: t.category_name || 'Unknown' };
                }
                byCategory[catId].amount += amount;
                byCategory[catId].count += 1;

                // Daily spending
                let dayKey;
                if (t.date) {
                    if (typeof t.date === 'string') {
                        dayKey = t.date.substring(0, 10);
                    } else if (t.date._seconds) {
                        dayKey = new Date(t.date._seconds * 1000).toISOString().split('T')[0];
                    } else {
                        dayKey = new Date(t.date).toISOString().split('T')[0];
                    }
                    dailySpending[dayKey] = (dailySpending[dayKey] || 0) + amount;
                }
            }
        }

        // Sort categories by amount
        const categoryBreakdown = Object.entries(byCategory)
            .map(([catId, data]) => ({
                category_id: catId,
                ...data,
                percentage: totalExpenses > 0 ? Math.round((data.amount / totalExpenses * 100) * 10) / 10 : 0,
            }))
            .sort((a, b) => b.amount - a.amount);

        const effectiveIncome = salary + totalIncome;
        const balance = effectiveIncome - totalExpenses;
        const burnRate = effectiveIncome > 0 ? Math.round((totalExpenses / effectiveIncome * 100) * 10) / 10 : 0;

        return {
            month,
            first_month_key: this._firstMonthKey || month,
            salary: Math.round(salary * 100) / 100,
            total_income: Math.round(totalIncome * 100) / 100,
            total_expenses: Math.round(totalExpenses * 100) / 100,
            effective_income: Math.round(effectiveIncome * 100) / 100,
            balance: Math.round(balance * 100) / 100,
            transaction_count: transactions.length,
            category_breakdown: categoryBreakdown,
            daily_spending: dailySpending,
            burn_rate: burnRate,
        };
    },

    /**
     * Compute trends from cached multi-month data.
     */
    computeTrends(monthCount = 6) {
        const now = new Date();
        const trends = [];

        for (let i = 0; i < monthCount; i++) {
            let year = now.getFullYear();
            let monthNum = now.getMonth() + 1 - i;
            while (monthNum <= 0) { monthNum += 12; year--; }
            const monthKey = `${year.toString().padStart(4, '0')}-${monthNum.toString().padStart(2, '0')}`;

            const transactions = this._data.transactions[monthKey] || [];
            const salary = this._data.salaries[monthKey] || 0;

            let totalIncome = 0;
            let totalExpenses = 0;
            for (const t of transactions) {
                if (t.type === 'income') {
                    totalIncome += t.amount || 0;
                } else {
                    totalExpenses += t.amount || 0;
                }
            }

            trends.push({
                month: monthKey,
                salary,
                income: Math.round(totalIncome * 100) / 100,
                expenses: Math.round(totalExpenses * 100) / 100,
                balance: Math.round((salary + totalIncome - totalExpenses) * 100) / 100,
            });
        }

        return trends;
    },

    // ═══════════════════════════════════════════════════════════════════════
    // LOCAL MUTATION — Optimistic updates
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * After a successful mutation, update local data and notify listeners.
     * Called by API mutation methods.
     */
    applyMutation(domain, action, data) {
        switch (domain) {
            case 'transactions':
                this._mutateTransactions(action, data);
                break;
            case 'categories':
                this._mutateCategories(action, data);
                break;
            case 'savings':
                this._mutateSavings(action, data);
                break;
            case 'loans':
                this._mutateLoans(action, data);
                break;
            case 'salary':
                this._mutateSalary(action, data);
                break;
            case 'settings':
                if (action === 'update') {
                    Object.assign(this._data.settings, data);
                }
                break;
        }

        // Persist and notify
        this._saveSnapshot();
        this._notify(domain);
    },

    _mutateTransactions(action, data) {
        const txn = data.transaction || data;
        // Determine which month this transaction belongs to
        let monthKey;
        if (txn.month_key) {
            monthKey = txn.month_key;
        } else if (txn.date) {
            const dateStr = typeof txn.date === 'string' ? txn.date : new Date(txn.date).toISOString();
            monthKey = dateStr.substring(0, 7);
        } else {
            monthKey = State.get('currentMonth');
        }

        if (!this._data.transactions[monthKey]) {
            this._data.transactions[monthKey] = [];
        }

        const list = this._data.transactions[monthKey];

        switch (action) {
            case 'create':
                // Add to front (most recent first)
                list.unshift(txn);
                break;
            case 'update':
                const updateIdx = list.findIndex(t => t.id === txn.id);
                if (updateIdx >= 0) list[updateIdx] = { ...list[updateIdx], ...txn };
                break;
            case 'delete':
                const deleteId = txn.id || data.id;
                const deleteIdx = list.findIndex(t => t.id === deleteId);
                if (deleteIdx >= 0) list.splice(deleteIdx, 1);
                break;
        }

        // Also update State for current month
        const currentMonth = State.get('currentMonth');
        if (monthKey === currentMonth) {
            State.set('transactions', [...this._data.transactions[monthKey]]);
        }
    },

    _mutateCategories(action, data) {
        const cat = data.category || data;
        switch (action) {
            case 'create':
                this._data.categories.push(cat);
                break;
            case 'update':
                const idx = this._data.categories.findIndex(c => c.id === cat.id);
                if (idx >= 0) this._data.categories[idx] = { ...this._data.categories[idx], ...cat };
                break;
            case 'delete':
                const delId = cat.id || data.id;
                this._data.categories = this._data.categories.filter(c => c.id !== delId);
                break;
        }
        State.set('categories', [...this._data.categories]);
    },

    _mutateSavings(action, data) {
        const sav = data.savings || data;
        switch (action) {
            case 'create':
                this._data.savings.unshift(sav);
                break;
            case 'update':
                const idx = this._data.savings.findIndex(s => s.id === sav.id);
                if (idx >= 0) this._data.savings[idx] = { ...this._data.savings[idx], ...sav };
                break;
            case 'delete':
                const delId = sav.id || data.id;
                this._data.savings = this._data.savings.filter(s => s.id !== delId);
                break;
        }
        State.set('savings', [...this._data.savings]);
    },

    _mutateLoans(action, data) {
        const loan = data.loan || data;
        switch (action) {
            case 'create':
                this._data.loans.unshift(loan);
                break;
            case 'update':
                const idx = this._data.loans.findIndex(l => l.id === loan.id);
                if (idx >= 0) this._data.loans[idx] = { ...this._data.loans[idx], ...loan };
                break;
            case 'delete':
                const delId = loan.id || data.id;
                this._data.loans = this._data.loans.filter(l => l.id !== delId);
                break;
        }
        State.set('loans', [...this._data.loans]);
    },

    _mutateSalary(action, data) {
        const month = data.month || State.get('currentMonth');
        const amount = data.amount ?? (data.salary?.amount ?? 0);
        this._data.salaries[month] = amount;
    },

    // ═══════════════════════════════════════════════════════════════════════
    // BACKGROUND SYNC — Cross-device freshness
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Start background sync polling.
     */
    startSync() {
        this.stopSync();
        this._syncTimer = setInterval(() => this._syncCheck(), this.SYNC_INTERVAL_MS);

        // Also check on tab focus (Visibility API)
        document.addEventListener('visibilitychange', this._onVisibilityChange);
    },

    /**
     * Stop background sync.
     */
    stopSync() {
        if (this._syncTimer) {
            clearInterval(this._syncTimer);
            this._syncTimer = null;
        }
        document.removeEventListener('visibilitychange', this._onVisibilityChange);
    },

    /**
     * Visibility change handler — check sync when tab gains focus.
     */
    _onVisibilityChange: function() {
        if (!document.hidden && DataStore._isHydrated) {
            DataStore._syncCheck();
        }
    },

    /**
     * Core sync check — compare local versions with server.
     */
    async _syncCheck() {
        if (!navigator.onLine || !API.isAuthenticated()) return;

        try {
            const response = await API.request('GET', '/sync/check');
            const serverVersions = response.versions || {};

            const stale = [];
            for (const domain of Object.keys(serverVersions)) {
                if ((serverVersions[domain] || 0) > (this._versions[domain] || 0)) {
                    stale.push(domain);
                }
            }

            if (stale.length > 0) {
                await this._refreshDomains(stale);
            }
        } catch (error) {
            // Silent fail — sync is non-critical
            console.warn('DataStore: sync check failed', error.message);
        }
    },

    /**
     * Selectively re-fetch only the stale domains.
     */
    async _refreshDomains(domains) {
        const currentMonth = State.get('currentMonth');

        for (const domain of domains) {
            try {
                const monthParam = (domain === 'transactions' || domain === 'salary')
                    ? `&month=${currentMonth}` : '';
                const response = await API.request('GET', `/sync/fetch?domain=${domain}${monthParam}`);

                switch (domain) {
                    case 'transactions':
                        // Only update if no transactions are currently in flight for this month
                        const monthTxns = response.transactions || [];
                        const filtered = monthTxns.map(t => {
                            // If we have a pending mutation for this specific ID, keep our local version
                            if (this._pendingMutations.has(t.id)) {
                                const local = (this._data.transactions[currentMonth] || []).find(lt => lt.id === t.id);
                                return local || t;
                            }
                            return t;
                        });
                        this._data.transactions[currentMonth] = filtered;
                        State.set('transactions', filtered);
                        break;
                    case 'categories':
                        this._data.categories = response.categories || [];
                        State.set('categories', this._data.categories);
                        break;
                    case 'savings':
                        this._data.savings = response.savings || [];
                        State.set('savings', this._data.savings);
                        break;
                    case 'loans':
                        this._data.loans = response.loans || [];
                        State.set('loans', this._data.loans);
                        break;
                    case 'salary':
                        if (!this._pendingMutations.has('salary')) {
                            this._data.salaries[currentMonth] = response.salary ?? 0;
                        }
                        break;
                    case 'settings':
                        if (!this._pendingMutations.has('settings')) {
                            this._data.settings = response.settings || {};
                            const user = State.get('user');
                            if (user) {
                                user.privacy_enabled = this._data.settings.privacy_enabled;
                                user.show_percent = this._data.settings.show_percent;
                                user.display_name = this._data.settings.display_name;
                                user.theme = this._data.settings.theme;
                                State.set('user', { ...user });
                                localStorage.setItem('iwallet_user', JSON.stringify(user));
                            }
                        }
                        break;
                }

                this._notify(domain);
            } catch (error) {
                console.warn(`DataStore: refresh failed for ${domain}`, error.message);
            }
        }

        // Update version counters
        try {
            const vResp = await API.request('GET', '/sync/check');
            this._versions = vResp.versions || {};
        } catch (e) { /* silent */ }

        await this._saveSnapshot();

        // Re-navigate to refresh current page  
        if (domains.length > 0 && typeof Router !== 'undefined') {
            Router.navigate();
        }
    },

    /**
     * Background refresh — used after quick boot from IndexedDB.
     */
    async _backgroundRefresh() {
        await this._syncCheck();
    },

    // ═══════════════════════════════════════════════════════════════════════
    // EVENT SYSTEM
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Subscribe to domain changes.
     * Returns unsubscribe function.
     */
    on(domain, callback) {
        if (!this._listeners[domain]) this._listeners[domain] = [];
        this._listeners[domain].push(callback);
        return () => {
            this._listeners[domain] = this._listeners[domain].filter(fn => fn !== callback);
        };
    },

    /**
     * Notify listeners of a domain change.
     */
    _notify(domain) {
        if (this._listeners[domain]) {
            this._listeners[domain].forEach(fn => {
                try { fn(this.get(domain)); } catch (e) { /* silent */ }
            });
        }
    },

    // ═══════════════════════════════════════════════════════════════════════
    // CLEANUP
    // ═══════════════════════════════════════════════════════════════════════

    /**
     * Full reset — called on logout.
     */
    async reset() {
        this.stopSync();
        this._data = {
            transactions: {},
            categories: [],
            savings: [],
            loans: [],
            salaries: {},
            settings: {},
        };
        this._versions = {};
        this._hydratedMonths = [];
        this._isHydrated = false;
        this._listeners = {};
        await this._clearDB();
    },
};
