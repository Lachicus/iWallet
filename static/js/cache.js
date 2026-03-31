/**
 * iWallet — LocalStorage Cache Manager
 * Provides TTL-based caching for API responses.
 */

const Cache = {
    PREFIX: 'iwallet_',

    /**
     * Store data with a TTL (in minutes).
     */
    set(key, data, ttlMinutes = 10) {
        try {
            localStorage.setItem(this.PREFIX + key, JSON.stringify({
                data,
                expires: Date.now() + ttlMinutes * 60000,
            }));
        } catch (e) {
            // Storage full — clear old entries
            this.cleanup();
        }
    },

    /**
     * Retrieve cached data. Returns null if expired or not found.
     */
    get(key) {
        try {
            const raw = localStorage.getItem(this.PREFIX + key);
            if (!raw) return null;

            const item = JSON.parse(raw);
            if (Date.now() > item.expires) {
                localStorage.removeItem(this.PREFIX + key);
                return null;
            }
            return item.data;
        } catch (e) {
            return null;
        }
    },

    /**
     * Remove a specific cache entry.
     */
    remove(key) {
        localStorage.removeItem(this.PREFIX + key);
    },

    /**
     * Invalidate all cache entries matching a prefix.
     */
    invalidate(prefix) {
        const fullPrefix = this.PREFIX + prefix;
        Object.keys(localStorage)
            .filter(k => k.startsWith(fullPrefix))
            .forEach(k => localStorage.removeItem(k));
    },

    /**
     * Clear all iWallet cache entries.
     */
    clearAll() {
        Object.keys(localStorage)
            .filter(k => k.startsWith(this.PREFIX))
            .forEach(k => localStorage.removeItem(k));
    },

    /**
     * Remove expired entries to free space.
     */
    cleanup() {
        const now = Date.now();
        Object.keys(localStorage)
            .filter(k => k.startsWith(this.PREFIX))
            .forEach(k => {
                try {
                    const item = JSON.parse(localStorage.getItem(k));
                    if (item && now > item.expires) {
                        localStorage.removeItem(k);
                    }
                } catch (e) {
                    localStorage.removeItem(k);
                }
            });
    },
};
