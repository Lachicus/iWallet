/**
 * iWallet — Share Page
 * Generates shareable financial insight images entirely client-side
 * using the Canvas API — no server-side image generation needed.
 */

const SharePage = {
    render() {
        const month = State.get('currentMonth');
        const privacy = State.get('sharePrivacyEnabled') || false;
        return `
            <div class="page-header">
                <h1 class="page-title">Share Insights</h1>
                <p class="page-subtitle">Generate & share your financial highlights</p>
            </div>
            
            <div class="settings-section" style="margin-bottom:20px">
                <div class="settings-group">
                    <div class="settings-item">
                        <div class="settings-item-left">
                            <div class="settings-item-icon" style="background:var(--color-primary-ghost);color:var(--color-primary)">
                                <i class="fas fa-user-shield"></i>
                            </div>
                            <div>
                                <div class="settings-item-label">Privacy Mode</div>
                                <div class="settings-item-sub">Hide actual values (₱) and show percentages (%)</div>
                            </div>
                        </div>
                        <label class="toggle-switch">
                            <input type="checkbox" id="share-privacy-toggle" ${privacy ? 'checked' : ''}>
                            <span class="toggle-slider"></span>
                        </label>
                    </div>
                </div>
            </div>

            <div class="month-selector" style="margin-bottom:20px">
                <button class="month-btn" id="share-month-prev">‹</button>
                <span class="month-label" id="share-month-label">${Utils.monthKeyToText(month)}</span>
                <button class="month-btn" id="share-month-next">›</button>
            </div>
            <div id="insights-list">
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
            </div>
            <div id="share-preview-area" hidden>
                <div class="section-title" style="margin-bottom:12px">Preview</div>
                <div class="share-preview" id="share-preview"></div>
                <div style="flex-direction:column;gap:8px;margin-top:12px;display:flex">
                    <button class="btn btn-primary btn-block" id="btn-download-share"><i class="fas fa-download"></i> Download Image</button>
                    <button class="btn btn-secondary btn-block" id="btn-share-native"><i class="fas fa-share-alt"></i> Share to Socials</button>
                </div>
            </div>
        `;
    },

    selectedInsight: null,
    currentBlob: null,

    async init() {
        document.getElementById('share-month-prev')?.addEventListener('click', () => {
            const m = Utils.shiftMonthKey(State.get('currentMonth'), -1);
            State.set('currentMonth', m);
            document.getElementById('share-month-label').textContent = Utils.monthKeyToText(m);
            this.loadInsights();
        });
        document.getElementById('share-month-next')?.addEventListener('click', () => {
            const m = Utils.shiftMonthKey(State.get('currentMonth'), 1);
            State.set('currentMonth', m);
            document.getElementById('share-month-label').textContent = Utils.monthKeyToText(m);
            this.loadInsights();
        });
        document.getElementById('share-privacy-toggle')?.addEventListener('change', (e) => {
            State.set('sharePrivacyEnabled', e.target.checked);
            if (this.selectedInsight) this.generateImage(this.selectedInsight);
        });
        document.getElementById('btn-download-share')?.addEventListener('click', () => this.download());
        document.getElementById('btn-share-native')?.addEventListener('click', () => this.nativeShare());
        this.loadInsights();
    },

    async loadInsights() {
        const month = State.get('currentMonth');
        try {
            const data = await API.getInsights(month);
            this.renderInsights(data.insights || []);
        } catch (error) {
            App.toast(error.message, 'error');
        }
    },

    renderInsights(insights) {
        const container = document.getElementById('insights-list');
        if (!container) return;
        if (!insights.length) {
            container.innerHTML = '<div class="empty-state"><div class="empty-icon"><i class="fas fa-share-alt"></i></div><div class="empty-title">No insights yet</div><div class="empty-text">Add transactions to generate shareable insights</div></div>';
            return;
        }
        container.innerHTML = insights.map(i => `
            <div class="share-card" data-template="${i.template}" 
                 data-text="${Utils.escapeHtml(i.text)}" 
                 data-title="${Utils.escapeHtml(i.title)}" 
                 data-emoji="${Utils.escapeHtml(i.emoji)}"
                 data-severity="${i.severity || 'info'}"
                 data-extra='${JSON.stringify(i.data || {})}'>
                <div class="insight-title">${Utils.escapeHtml(i.title)}</div>
                <div class="insight-text">${Utils.escapeHtml(i.text)}</div>
            </div>
        `).join('');

        container.querySelectorAll('.share-card').forEach(card => {
            card.addEventListener('click', () => {
                const insight = {
                    templateId: parseInt(card.dataset.template),
                    text: card.dataset.text,
                    title: card.dataset.title,
                    emoji: card.dataset.emoji,
                    severity: card.dataset.severity,
                    extra: JSON.parse(card.dataset.extra || '{}')
                };
                this.selectedInsight = insight;
                this.generateImage(insight);
            });
        });
    },

    async generateImage(insight) {
        App.toast('Generating image...', 'info');
        try {
            // Fetch fresh report data for accurate stats
            const month = State.get('currentMonth');
            const report = await API.getMonthlyReport(month);
            const user = State.get('user') || {};

            const blob = await ShareImageGen.generate(insight.templateId, {
                username: user.display_name || user.username || 'User',
                title: insight.title,
                text: insight.text,
                emoji: insight.emoji,
                severity: insight.severity,
                month: month,
                income: report.effective_income || 0,
                expenses: report.total_expenses || 0,
                balance: report.balance || 0,
                categories: (report.category_breakdown || []).slice(0, 5),
                extra: insight.extra || {},
                hideValues: State.get('sharePrivacyEnabled') || false
            });

            this.currentBlob = blob;
            const url = URL.createObjectURL(blob);
            const preview = document.getElementById('share-preview');
            const area = document.getElementById('share-preview-area');
            if (preview) preview.innerHTML = `<img src="${url}" alt="Share preview" style="width:100%;border-radius:12px">`;
            if (area) area.hidden = false;
            area?.scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            App.toast('Failed to generate image', 'error');
            console.error(error);
        }
    },

    download() {
        if (!this.currentBlob) return;
        const url = URL.createObjectURL(this.currentBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `iwallet-${State.get('currentMonth')}.png`;
        a.click();
        URL.revokeObjectURL(url);
        App.toast('Image downloaded!', 'success');
    },

    async nativeShare() {
        if (!this.currentBlob) return;
        if (navigator.share) {
            try {
                const file = new File([this.currentBlob], 'iwallet-insight.png', { type: 'image/png' });
                await navigator.share({ files: [file], title: 'iWallet Insight', text: 'Check out my financial insight!' });
            } catch (e) { /* user cancelled */ }
        } else {
            this.download();
        }
    },
};


/* ═══════════════════════════════════════════════════════════════
   ShareImageGen — Client-Side Canvas Image Generator
   Renders beautiful shareable cards using pure Canvas API.
   ═══════════════════════════════════════════════════════════════ */

const ShareImageGen = {
    W: 1080,
    H: 1920,

    TEMPLATES: {
        1:  { name: 'alert',       grad: ['#2b0000', '#0a0a0a', '#1a1a1a'], accent: '#ff4d4d', style: 'fire' },
        2:  { name: 'category',    grad: ['#00331a', '#0a1a14', '#0f1923'], accent: '#30d158', style: 'modern' },
        3:  { name: 'celebration', grad: ['#001a1a', '#0a2e2e', '#0f3d3d'], accent: '#4ade80', style: 'party' },
        4:  { name: 'summary',    grad: ['#0f172a', '#1e293b', '#334155'], accent: '#60a5fa', style: 'premium' },
        5:  { name: 'breakdown',  grad: ['#2e1065', '#4c1d95', '#1e1b4b'], accent: '#c084fc', style: 'glass' },
        6:  { name: 'streak',     grad: ['#78350f', '#451a03', '#1c1917'], accent: '#fbbf24', style: 'sunset' },
        7:  { name: 'biggest',    grad: ['#4c0519', '#831843', '#000000'], accent: '#f472b6', style: 'bold' },
        8:  { name: 'budget',     grad: ['#064e3b', '#065f46', '#022c22'], accent: '#34d399', style: 'safe' },
        9:  { name: 'minimal',    grad: ['#ffffff', '#f8fafc', '#f1f5f9'], accent: '#10b981', style: 'clean' },
        10: { name: 'neon',       grad: ['#000000', '#020617', '#0f172a'], accent: '#38bdf8', style: 'neon' },
        11: { name: 'abstract',   grad: ['#1e1b4b', '#312e81', '#1e1b4b'], accent: '#818cf8', style: 'shapes' },
        12: { name: 'energy',     grad: ['#ec4899', '#db2777', '#9d174d'], accent: '#ffffff', style: 'blast' },
        13: { name: 'salary',     grad: ['#0f172a', '#1e1b4b', '#000000'], accent: '#ff4d4d', style: 'list' },
        14: { name: 'hobby',      grad: ['#1e1b4b', '#4c1d95', '#2e1065'], accent: '#f472b6', style: 'heist' },
        15: { name: 'personality',grad: ['#312e81', '#818cf8', '#1e1b4b'], accent: '#fbbf24', style: 'quiz' },
        16: { name: 'expectation',grad: ['#7f1d1d', '#450a0a', '#000000'], accent: '#f87171', style: 'versus' },
        17: { name: 'daily',      grad: ['#064e3b', '#065f46', '#022c22'], accent: '#4ade80', style: 'damage' },
    },

    CHART_COLORS: ['#30d158', '#38bdf8', '#fbbf24', '#f472b6', '#a78bfa', '#f87171', '#2dd4bf', '#fb923c', '#94a3b8', '#818cf8'],

    async generate(templateId, data) {
        const canvas = document.createElement('canvas');
        canvas.width = this.W;
        canvas.height = this.H;
        const ctx = canvas.getContext('2d');
        const tpl = this.TEMPLATES[templateId] || this.TEMPLATES[4];
        const isLight = tpl.style === 'clean';
        this.hideValues = data.hideValues;

        // 1. Background (Vibrant Mesh)
        this._drawMeshGradient(ctx, tpl);

        // 2. Pattern Overlay
        this._drawPattern(ctx, tpl);

        // 3. Logo & App Name
        await this._drawLogo(ctx, isLight);

        // 4. Icon/Emoji Header (Sticker Style)
        this._drawStickerEmoji(ctx, data.emoji || '✨', 450);

        // 5. Title & Content (with dynamic placeholders for privacy)
        let title = data.title;
        let text = data.text;
        if (data.extra?.val !== undefined) {
             const formatted = this._formatValue(data.extra.val, data.income);
             title = title.replace('{val}', formatted);
             text = text.replace('{val}', formatted);
        }

        this._drawTitle(ctx, title, tpl.accent, isLight);
        this._drawContent(ctx, text, isLight);

        // 7. Dynamic Layouts (1-17)
        const statsY = this.H * 0.55;
        
        switch(templateId) {
            case 13: // Salary Gone
                this._drawSimpleList(ctx, data.extra.items, statsY, isLight, data.income);
                ctx.font = 'italic 40px Inter, sans-serif';
                ctx.fillText('“That was fast.”', this.W/2, statsY + 480);
                break;
            case 14: // Hobby Heist
                this._drawHeistLayout(ctx, data.extra, statsY, isLight, data.income);
                break;
            case 15: // Personality Quiz
                this._drawQuizOptions(ctx, statsY, isLight);
                break;
            case 16: // Expectation vs Reality
                this._drawVersusLayout(ctx, data.extra, statsY, isLight, data.income);
                break;
            case 17: // Daily Damage
                this._drawSimpleList(ctx, data.extra.items, statsY, isLight, data.income);
                ctx.font = 'italic 40px Inter, sans-serif';
                ctx.fillText('“It was NOT small.”', this.W/2, statsY + 480);
                break;
            case 5: case 2: // Breakdown
                this._drawCategoryBars(ctx, data.categories, data.expenses, statsY, tpl.accent, isLight, data.income);
                this._drawStatsCompact(ctx, data.income, data.expenses, data.balance, statsY + 360, isLight);
                break;
            case 12: // Big Energy
                this._drawBigAmount(ctx, data.balance, tpl.accent, data.income);
                this._drawStatsCompact(ctx, data.income, data.expenses, data.balance, statsY + 280, isLight);
                break;
            default:
                this._drawGlassCard(ctx, 80, statsY, this.W - 160, 420, isLight);
                this._drawStatsRow(ctx, data.income, data.expenses, data.balance, statsY + 60, isLight);
                if (data.categories?.length) {
                    this._drawCategoryPills(ctx, data.categories, statsY + 260, tpl.accent, isLight, data.income);
                }
        }

        // 8. Footer
        this._drawFooter(ctx, data.username, data.month, isLight);

        return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    },

    _drawMeshGradient(ctx, tpl) {
        // Main gradient
        const g = ctx.createLinearGradient(0, 0, 0, this.H);
        g.addColorStop(0, tpl.grad[0]);
        g.addColorStop(1, tpl.grad[2] || tpl.grad[1]);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, this.W, this.H);

        if (tpl.style === 'clean') return;

        // Dynamic mesh blooms
        const blooms = [
            { x: 0, y: 0, r: 800, c: tpl.accent },
            { x: this.W, y: this.H * 0.4, r: 600, c: tpl.grad[0] },
            { x: this.W * 0.2, y: this.H, r: 900, c: tpl.accent }
        ];

        blooms.forEach(b => {
            const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            rg.addColorStop(0, this._hexToRgba(b.c, 0.15));
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = rg;
            ctx.fillRect(0, 0, this.W, this.H);
        });
    },

    _drawPattern(ctx, tpl) {
        if (tpl.style === 'clean') return;
        ctx.save();
        ctx.globalAlpha = 0.03;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;

        if (tpl.style === 'shapes' || tpl.style === 'heist') {
            // Squiggles
            for (let i = 0; i < 20; i++) {
                ctx.beginPath();
                let x = Math.random() * this.W, y = Math.random() * this.H;
                ctx.moveTo(x, y);
                ctx.bezierCurveTo(x + 50, y - 50, x + 100, y + 50, x + 150, y);
                ctx.stroke();
            }
        } else {
            // Dots
            for (let x = 0; x < this.W; x += 60) {
                for (let y = 0; y < this.H; y += 60) {
                    ctx.beginPath();
                    ctx.arc(x, y, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        ctx.restore();
    },

    async _drawLogo(ctx, isLight) {
        const logoSize = 130;
        const x = (this.W - logoSize) / 2;
        const y = 140;

        try {
            // Using SVG for consistency as requested
            const img = await this._loadImage('/static/img/logo.svg');
            ctx.drawImage(img, x, y, logoSize, logoSize);
        } catch (e) {
            ctx.beginPath();
            ctx.arc(this.W/2, y + logoSize/2, logoSize/2, 0, Math.PI*2);
            ctx.fillStyle = '#30d158';
            ctx.fill();
        }

        ctx.font = 'bold 44px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.letterSpacing = '2px';
        ctx.fillText('IWALLET', this.W / 2, y + logoSize + 65);
        ctx.letterSpacing = '0px';
    },

    _drawStickerEmoji(ctx, emoji, y) {
        ctx.save();
        ctx.font = '140px Inter, sans-serif';
        ctx.textAlign = 'center';
        
        // Sticker white outline
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 15;
        ctx.lineJoin = 'round';
        ctx.strokeText(emoji, this.W / 2, y);
        
        // Shadow/Glow
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 30;
        ctx.fillText(emoji, this.W / 2, y);
        ctx.restore();
    },

    _drawTitle(ctx, title, accent, isLight) {
        ctx.font = 'bold 78px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.2)';
        ctx.shadowBlur = 10;
        this._wrapText(ctx, title || 'Insight', this.W / 2, 580, 920, 90);
        ctx.shadowBlur = 0;
    },

    _drawContent(ctx, text, isLight) {
        ctx.font = '48px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#334155' : 'rgba(255,255,255,0.85)';
        ctx.textAlign = 'center';
        this._wrapText(ctx, text || '', this.W / 2, 780, 880, 65);
    },

    // --- Specific Layouts ---

    _drawSimpleList(ctx, items, y, isLight, totalIncome) {
        if (!items) return;
        const startY = y + 80;
        const rowH = 100;
        
        items.forEach((item, i) => {
            const rowY = startY + i * rowH;
            ctx.font = '600 40px Inter, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillStyle = isLight ? '#1e293b' : '#ffffff';
            ctx.fillText(item.name, 120, rowY);
            
            ctx.textAlign = 'right';
            ctx.fillStyle = isLight ? '#475569' : 'rgba(255,255,255,0.7)';
            ctx.fillText(this._formatValue(item.val, totalIncome), this.W - 120, rowY);
            
            // Subtle dot-leader
            ctx.beginPath();
            ctx.setLineDash([5, 10]);
            ctx.moveTo(120 + ctx.measureText(item.name).width + 20, rowY - 10);
            ctx.lineTo(this.W - 120 - 150, rowY - 10);
            ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)';
            ctx.stroke();
            ctx.setLineDash([]);
        });
    },

    _drawHeistLayout(ctx, extra, y, isLight, totalIncome) {
        const cardH = 400;
        this._drawGlassCard(ctx, 80, y, this.W - 160, cardH, isLight);
        
        ctx.textAlign = 'center';
        ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.6)';
        ctx.font = '700 32px Inter, sans-serif';
        ctx.fillText('SUSPECT', this.W/2, y + 80);
        
        ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
        ctx.font = 'bold 54px Inter, sans-serif';
        ctx.fillText(extra.suspect || 'You', this.W/2, y + 145);
        
        ctx.fillStyle = isLight ? '#ef4444' : '#f472b6';
        ctx.font = 'bold 90px Inter, sans-serif';
        ctx.fillText(this._formatValue(extra.damage, totalIncome), this.W/2, y + 260);
        
        ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.6)';
        ctx.font = '600 32px Inter, sans-serif';
        ctx.fillText(`SPENT ON ${extra.hobby?.toUpperCase()}`, this.W/2, y + 330);
    },

    _drawQuizOptions(ctx, y, isLight) {
        const options = [
            'A. "I deserve this." 😌',
            'B. "It\'s on sale!" 🏷️',
            'C. "Last one, I promise." 🤞',
            'D. "Future me will handle it." 💀'
        ];
        const startY = y + 50;
        options.forEach((opt, i) => {
            const optY = startY + i * 90;
            this._drawGlassCard(ctx, 120, optY, this.W - 240, 75, isLight);
            ctx.textAlign = 'left';
            ctx.fillStyle = isLight ? '#1e293b' : '#ffffff';
            ctx.font = '600 34px Inter, sans-serif';
            ctx.fillText(opt, 160, optY + 48);
        });
    },

    _drawVersusLayout(ctx, extra, y, isLight, totalIncome) {
        const cardW = 400;
        const cardH = 300;
        
        // Expectation
        this._drawGlassCard(ctx, 100, y, cardW, cardH, isLight);
        ctx.textAlign = 'center';
        ctx.font = '700 24px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.6)';
        ctx.fillText('EXPECTATION', 100 + cardW/2, y + 60);
        ctx.font = 'bold 48px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#1e293b' : '#ffffff';
        ctx.fillText(this._formatValue(extra.expected, totalIncome), 100 + cardW/2, y + 170);
        
        // Reality
        this._drawGlassCard(ctx, this.W - 100 - cardW, y, cardW, cardH, isLight);
        ctx.font = '700 24px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.6)';
        ctx.fillText('REALITY', this.W - 100 - cardW/2, y + 60);
        ctx.font = 'bold 48px Inter, sans-serif';
        ctx.fillStyle = '#f87171';
        ctx.fillText(this._formatValue(extra.actual, totalIncome), this.W - 100 - cardW/2, y + 170);

        ctx.font = '80px Inter, sans-serif';
        ctx.fillText('VS', this.W/2, y + 185);
    },

    _drawBigAmount(ctx, amount, accent, totalIncome) {
        ctx.font = 'bold 180px Inter, sans-serif';
        ctx.fillStyle = accent;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = 20;
        ctx.fillText(this._formatValue(amount, totalIncome), this.W / 2, this.H * 0.65);
        ctx.shadowBlur = 0;
        
        ctx.font = '700 44px Inter, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillText('NET BALANCE', this.W / 2, this.H * 0.65 + 85);
    },

    _drawStatsRow(ctx, income, expenses, balance, y, isLight) {
        const colW = (this.W - 200) / 3;
        const startX = 100;
        const stats = [
            { label: 'Income', val: income, color: '#30d158' },
            { label: 'Expenses', val: expenses, color: '#ef4444' },
            { label: 'Balance', val: balance, color: balance >= 0 ? '#38bdf8' : '#ef4444' },
        ];

        stats.forEach((s, i) => {
            const cx = startX + colW * i + colW / 2;
            ctx.font = '700 30px Inter, sans-serif';
            ctx.fillStyle = isLight ? '#64748b' : 'rgba(255,255,255,0.5)';
            ctx.textAlign = 'center';
            ctx.fillText(s.label, cx, y);

            ctx.font = 'bold 52px Inter, sans-serif';
            ctx.fillStyle = s.color;
            ctx.fillText(this._formatValue(s.val, income), cx, y + 70);
        });
    },

    _drawStatsCompact(ctx, income, expenses, balance, y, isLight) {
        const w = 920, h = 160;
        this._drawGlassCard(ctx, (this.W - w) / 2, y, w, h, isLight);
        this._drawStatsRow(ctx, income, expenses, balance, y + 58, isLight);
    },

    _drawCategoryBars(ctx, categories, total, y, accent, isLight, totalIncome) {
        const barX = 120, barW = this.W - 240, barH = 36, gap = 90;
        
        categories.slice(0, 4).forEach((c, i) => {
            const cy = y + i * gap;
            const pct = total > 0 ? (c.amount / total) : 0;
            const color = this.CHART_COLORS[i % this.CHART_COLORS.length];

            ctx.font = '700 32px Inter, sans-serif';
            ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
            ctx.textAlign = 'left';
            ctx.fillText(c.name || 'Category', barX, cy);
            
            ctx.textAlign = 'right';
            ctx.fillText(this._formatValue(c.amount, totalIncome), barX + barW, cy);

            ctx.fillStyle = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.1)';
            this._roundRect(ctx, barX, cy + 22, barW, barH, 18, true);
            
            ctx.fillStyle = color;
            this._roundRect(ctx, barX, cy + 22, Math.max(barW * pct, 36), barH, 18, true);
        });
    },

    _drawCategoryPills(ctx, categories, y, accent, isLight, totalIncome) {
        let currentX = 120;
        const maxWidth = this.W - 240;
        ctx.font = '700 28px Inter, sans-serif';
        categories.slice(0, 4).forEach((c, i) => {
            const label = `${c.name} ${this._formatValue(c.amount, totalIncome)}`;
            const tw = ctx.measureText(label).width + 60;
            if (currentX + tw > maxWidth + 120) return;
            ctx.fillStyle = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.18)';
            this._roundRect(ctx, currentX, y, tw, 64, 32, true);
            ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
            ctx.textAlign = 'center';
            ctx.fillText(label, currentX + tw/2, y + 42);
            currentX += tw + 20;
        });
    },

    _drawGlassCard(ctx, x, y, w, h, isLight) {
        ctx.save();
        ctx.fillStyle = isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255, 255, 255, 0.08)';
        ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        this._roundRect(ctx, x, y, w, h, 48, true, true);
        ctx.restore();
    },

    _drawFooter(ctx, username, month, isLight) {
        const fy = this.H - 220;
        const color = isLight ? '#64748b' : 'rgba(255,255,255,0.4)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(150, fy);
        ctx.lineTo(this.W - 150, fy);
        ctx.stroke();
        ctx.font = 'bold 36px Inter, sans-serif';
        ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(`@${username}  •  ${month}`, this.W / 2, fy + 80);
        ctx.font = '28px Inter, sans-serif';
        ctx.fillStyle = color;
        ctx.fillText('Generated with iWallet', this.W / 2, fy + 130);
    },

    // --- Helpers ---

    _formatValue(val, total) {
        if (this.hideValues) {
            const pct = (total > 0) ? Math.round((val / total) * 100) : 0;
            return `${pct}%`;
        }
        return '₱' + Math.abs(val).toLocaleString('en-PH', { maximumFractionDigits: 0 });
    },

    _wrapText(ctx, text, x, y, maxWidth, lineHeight) {
        const words = text.split(' ');
        let line = '';
        for (const word of words) {
            const test = line + (line ? ' ' : '') + word;
            if (ctx.measureText(test).width > maxWidth && line) {
                ctx.fillText(line, x, y);
                line = word;
                y += lineHeight;
            } else {
                line = test;
            }
        }
        ctx.fillText(line, x, y);
    },

    _roundRect(ctx, x, y, w, h, r, fill = false, stroke = false) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        if (fill) ctx.fill();
        if (stroke) ctx.stroke();
    },

    _loadImage(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });
    },

    _hexToRgba(hex, alpha) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    },
};
