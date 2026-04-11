/**
 * iWallet — Hash-Based SPA Router
 * Routes hash URLs to page render functions.
 */

const Router = {
    routes: {},
    currentPage: null,

    /**
     * Register a route.
     */
    register(path, { render, init, title }) {
        this.routes[path] = { render, init, title };
    },

    /**
     * Start listening for hash changes.
     */
    start() {
        window.addEventListener('hashchange', () => this.navigate());
        this.navigate();
    },

    /**
     * Navigate to current hash route.
     */
    navigate() {
        const hash = window.location.hash || '#/dashboard';
        const path = hash.replace('#', '');

        // Find matching route
        const route = this.routes[path];
        if (!route) {
            // Default to dashboard
            window.location.hash = '#/dashboard';
            return;
        }

        // Set page title
        document.title = `${route.title || 'iWallet'} — iWallet`;

        // Update active nav item
        this.updateNav(path);

        // Render page
        const container = document.getElementById('page-container');
        if (container) {
            container.innerHTML = '';
            container.className = 'page-container';

            // Create page wrapper with page transition animation
            const page = document.createElement('div');
            page.className = 'page animate-page';
            page.innerHTML = route.render();
            container.appendChild(page);

            // Remove animation class after it plays (for re-trigger on next nav)
            page.addEventListener('animationend', () => {
                page.classList.remove('animate-page');
            }, { once: true });

            // Initialize page logic
            if (route.init) {
                route.init();
            }
        }

        this.currentPage = path;

        // Show/hide FAB based on page
        const fab = document.getElementById('fab-add');
        if (fab) {
            const showFabPages = ['/dashboard', '/transactions'];
            fab.style.display = showFabPages.includes(path) ? 'flex' : 'none';
        }
    },

    /**
     * Update active state in bottom navigation.
     */
    updateNav(path) {
        document.querySelectorAll('.nav-item').forEach(item => {
            const page = item.getAttribute('data-page');
            const isActive = path === `/${page}`;
            item.classList.toggle('active', isActive);
        });
    },
};
