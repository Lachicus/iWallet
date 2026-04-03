/**
 * iWallet — Utility Functions
 * Formatters, helpers, and shared utilities.
 */

const Utils = {
    /**
     * Format a number as Philippine Peso currency.
     */
    formatCurrency(amount, showSign = false) {
        const formatted = new Intl.NumberFormat('en-PH', {
            style: 'currency',
            currency: 'PHP',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(Math.abs(amount));

        if (showSign && amount > 0) return '+' + formatted;
        if (amount < 0) return '-' + formatted;
        return formatted;
    },

    /**
     * Format a value, respecting privacy settings.
     */
    formatValue(amount, isPrivate = false, showSign = false) {
        if (isPrivate) return '₱ ••••';
        return this.formatCurrency(amount, showSign);
    },

    /**
     * Format a date string or Date object.
     */
    formatDate(date, format = 'short') {
        const d = date instanceof Date ? date : new Date(date);
        if (isNaN(d.getTime())) return '';

        const options = {
            short: { month: 'short', day: 'numeric' },
            medium: { month: 'short', day: 'numeric', year: 'numeric' },
            long: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
            monthYear: { month: 'long', year: 'numeric' },
            relative: null,
        };

        if (format === 'relative') return this.relativeDate(d);

        return d.toLocaleDateString('en-PH', options[format] || options.short);
    },

    /**
     * Get relative date string (Today, Yesterday, etc.)
     */
    relativeDate(date) {
        const d = date instanceof Date ? date : new Date(date);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);

        if (d.toDateString() === today.toDateString()) return 'Today';
        if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
        return this.formatDate(d, 'short');
    },

    /**
     * Get current month key (YYYY-MM format).
     */
    getCurrentMonthKey() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    },

    /**
     * Parse a month key into readable text.
     */
    monthKeyToText(monthKey) {
        const [year, month] = monthKey.split('-');
        const date = new Date(year, parseInt(month) - 1);
        return date.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
    },

    /**
     * Navigate month key forward or backward.
     */
    shiftMonthKey(monthKey, delta) {
        const [year, month] = monthKey.split('-').map(Number);
        const date = new Date(year, month - 1 + delta);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    },

    /**
     * Format today's date as YYYY-MM-DD
     */
    todayString() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },

    /**
     * Group an array by a key function.
     */
    groupBy(arr, keyFn) {
        return arr.reduce((groups, item) => {
            const key = keyFn(item);
            if (!groups[key]) groups[key] = [];
            groups[key].push(item);
            return groups;
        }, {});
    },

    /**
     * Debounce a function.
     */
    debounce(fn, ms = 300) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    },

    /**
     * Generate a simple unique ID.
     */
    uid() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },

    /**
     * Safely parse Firestore timestamp to Date.
     */
    parseTimestamp(ts) {
        if (!ts) return new Date();
        if (ts._seconds) return new Date(ts._seconds * 1000);
        if (ts.seconds) return new Date(ts.seconds * 1000);
        if (typeof ts === 'string') return new Date(ts);
        return new Date(ts);
    },

    /**
     * Escape HTML to prevent XSS.
     */
    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    /**
     * Convert technical/server error messages to user-friendly ones.
     * Hides internal details that end users don't need to see.
     */
    sanitizeErrorMessage(msg) {
        if (!msg) return 'Something went wrong. Please try again.';

        const m = msg.toLowerCase();

        // Network / connectivity
        if (m.includes('offline') || m.includes('failed to fetch') || m.includes('network'))
            return 'No internet connection. Your changes will sync when you\'re back online.';

        // Auth errors
        if (m.includes('authentication') || m.includes('token') || m.includes('unauthorized') || m.includes('401'))
            return 'Session expired. Please log in again.';

        // Conflict / duplicate
        if (m.includes('already exists') || m.includes('duplicate') || m.includes('conflict') || m.includes('409'))
            return 'This already exists. Please use a different name.';

        // Not found
        if (m.includes('not found') || m.includes('404'))
            return 'The requested item could not be found.';

        // Validation / bad request
        if (m.includes('invalid') || m.includes('required') || m.includes('400') || m.includes('bad request'))
            return 'Please check your inputs and try again.';

        // Server errors
        if (m.includes('500') || m.includes('server error') || m.includes('internal'))
            return 'Server error. Please try again in a moment.';

        // Rate limit
        if (m.includes('too many') || m.includes('rate limit') || m.includes('429'))
            return 'Too many requests. Please slow down and try again.';

        // Permission
        if (m.includes('forbidden') || m.includes('permission') || m.includes('403'))
            return 'You don\'t have permission to do that.';

        // Fallback — return as-is only if it looks like a safe, user-facing message
        // (short, no stack trace, no code references)
        if (msg.length < 120 && !msg.includes('at ') && !msg.includes('undefined') && !msg.includes('null'))
            return msg;

        return 'Something went wrong. Please try again.';
    },
};
