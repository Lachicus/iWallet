/**
 * iWallet — Reactive State Management
 * Simple observable state store without any dependencies.
 */

const State = {
    _data: {},
    _listeners: {},

    /**
     * Get a state value by key.
     */
    get(key) {
        return this._data[key];
    },

    /**
     * Set a state value and notify all listeners.
     */
    set(key, value) {
        const old = this._data[key];
        this._data[key] = value;
        if (this._listeners[key]) {
            this._listeners[key].forEach(fn => fn(value, old));
        }
    },

    /**
     * Subscribe to state changes for a key.
     * Returns an unsubscribe function.
     */
    on(key, callback) {
        if (!this._listeners[key]) this._listeners[key] = [];
        this._listeners[key].push(callback);
        return () => {
            this._listeners[key] = this._listeners[key].filter(fn => fn !== callback);
        };
    },

    /**
     * Initialize default state values.
     */
    init() {
        this.set('user', null);
        this.set('currentMonth', Utils.getCurrentMonthKey());
        this.set('transactions', []);
        this.set('categories', []);
        this.set('salary', null);
        this.set('savings', []);
        this.set('loans', []);
        this.set('isOnline', navigator.onLine);
        this.set('isLoading', false);

        // Listen for online/offline changes
        window.addEventListener('online', () => this.set('isOnline', true));
        window.addEventListener('offline', () => this.set('isOnline', false));
    },

    /**
     * Reset all state (on logout).
     */
    reset() {
        this.init();
    }
};
