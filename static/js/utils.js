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
};
