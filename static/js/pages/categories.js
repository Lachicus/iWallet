/**
 * iWallet — Categories Page
 */

const FA_ICONS = [
    'fa-utensils', 'fa-car', 'fa-home', 'fa-bolt', 'fa-gamepad',
    'fa-shopping-cart', 'fa-heartbeat', 'fa-plane', 'fa-book', 'fa-gift',
    'fa-coffee', 'fa-music', 'fa-film', 'fa-tshirt', 'fa-briefcase',
    'fa-graduation-cap', 'fa-bus', 'fa-dumbbell', 'fa-paw', 'fa-tools',
    'fa-folder', 'fa-star', 'fa-wallet', 'fa-money-bill-wave'
];

function renderIconPicker(selectedIcon = 'fa-folder') {
    return `
        <div class="input-group">
            <label>Icon</label>
            <div class="icon-picker" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(40px, 1fr)); gap: 8px; max-height: 150px; overflow-y: auto; padding: 4px;">
                ${FA_ICONS.map(icon => `
                    <div class="icon-option" data-icon="${icon}"
                         style="width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; border-radius: 8px; cursor: pointer; background: var(--color-surface); border: 2px solid ${icon === selectedIcon ? 'var(--color-primary)' : 'transparent'};">
                        <i class="fas ${icon}" style="font-size: 1.2rem; color: ${icon === selectedIcon ? 'var(--color-primary)' : 'var(--color-text)'};"></i>
                    </div>
                `).join('')}
            </div>
            <input type="hidden" id="cat-icon" value="${selectedIcon}">
        </div>
    `;
}

function bindIconPicker() {
    document.querySelectorAll('.icon-option').forEach(el => {
        el.addEventListener('click', (e) => {
            document.querySelectorAll('.icon-option').forEach(opt => {
                opt.style.borderColor = 'transparent';
                opt.querySelector('i').style.color = 'var(--color-text)';
            });
            const clicked = e.currentTarget;
            clicked.style.borderColor = 'var(--color-primary)';
            clicked.querySelector('i').style.color = 'var(--color-primary)';
            document.getElementById('cat-icon').value = clicked.dataset.icon;
        });
    });
}

const CategoriesPage = {
    render() {
        return `
            <div class="page-header">
                <h1 class="page-title">Categories</h1>
                <p class="page-subtitle">Manage your expense categories</p>
            </div>
            <div class="category-grid" id="category-grid">
                <div class="skeleton skeleton-card" style="height:120px"></div>
                <div class="skeleton skeleton-card" style="height:120px"></div>
                <div class="skeleton skeleton-card" style="height:120px"></div>
            </div>
        `;
    },

    async init() {
        await this.loadData();
    },

    async loadData() {
        try {
            const categories = await API.getCategories();
            State.set('categories', categories);
            this.renderGrid(categories);
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderGrid(categories) {
        const container = document.getElementById('category-grid');
        if (!container) return;

        const cards = categories.map(cat => `
            <div class="category-card" data-cat-id="${cat.id}">
                <div class="category-emoji"><i class="fas ${cat.icon || 'fa-folder'}" style="color: ${cat.color || 'var(--color-text)'};"></i></div>
                <div class="category-name">${Utils.escapeHtml(cat.name)}</div>
                ${cat.is_default ? '<div class="text-xs text-muted" style="margin-top:4px">Default</div>' : ''}
            </div>
        `).join('');

        container.innerHTML = cards + `
            <div class="category-card category-add" id="btn-add-category">
                <div class="category-emoji"><i class="fas fa-plus text-muted"></i></div>
                <div class="category-name">Add New</div>
            </div>
        `;

        // Click handlers
        container.querySelectorAll('.category-card[data-cat-id]').forEach(card => {
            card.addEventListener('click', () => {
                const cat = categories.find(c => c.id === card.dataset.catId);
                if (cat) this.showEditModal(cat);
            });
        });

        document.getElementById('btn-add-category')?.addEventListener('click', () => {
            this.showAddModal();
        });
    },

    showAddModal() {
        App.showModal('Add Category', `
            <div class="input-group">
                <label for="cat-name">Name</label>
                <input type="text" id="cat-name" placeholder="e.g. Entertainment" maxlength="50">
            </div>
            ${renderIconPicker('fa-folder')}
            <div class="input-group">
                <label for="cat-color">Color</label>
                <input type="color" id="cat-color" value="#636e72" style="height:44px; width:100%;">
            </div>
            <button class="btn btn-primary btn-block" id="btn-save-category">Create Category</button>
        `);

        bindIconPicker();

        document.getElementById('btn-save-category')?.addEventListener('click', async () => {
            const name = document.getElementById('cat-name').value.trim();
            if (!name) { App.toast('Name is required', 'warning'); return; }

            try {
                await API.createCategory({
                    name,
                    icon: document.getElementById('cat-icon').value || 'fa-folder',
                    color: document.getElementById('cat-color').value,
                });
                App.closeModal();
                App.toast('Category created!', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });
    },

    showEditModal(cat) {
        App.showModal('Edit Category', `
            <div class="input-group">
                <label for="cat-edit-name">Name</label>
                <input type="text" id="cat-edit-name" value="${Utils.escapeHtml(cat.name)}" maxlength="50">
            </div>
            ${renderIconPicker(cat.icon || 'fa-folder')}
            <div class="input-group">
                <label for="cat-color">Color</label>
                <input type="color" id="cat-color" value="${cat.color || '#636e72'}" style="height:44px; width:100%;">
            </div>
            <div style="display:flex;gap:8px;margin-top:16px">
                <button class="btn btn-primary" style="flex:1" id="btn-update-cat">Save</button>
                <button class="btn btn-danger btn-sm" id="btn-delete-cat"><i class="fas fa-trash"></i></button>
            </div>
        `);

        bindIconPicker();

        document.getElementById('btn-update-cat')?.addEventListener('click', async () => {
            try {
                await API.updateCategory(cat.id, {
                    name: document.getElementById('cat-edit-name').value.trim(),
                    icon: document.getElementById('cat-icon').value,
                    color: document.getElementById('cat-color').value,
                });
                App.closeModal();
                App.toast('Category updated!', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });

        document.getElementById('btn-delete-cat')?.addEventListener('click', async () => {
            if (!confirm('Delete this category?')) return;
            try {
                await API.deleteCategory(cat.id);
                App.closeModal();
                App.toast('Category deleted', 'success');
                this.loadData();
            } catch (error) {
                App.toast(error.message, 'error');
            }
        });
    },
};
