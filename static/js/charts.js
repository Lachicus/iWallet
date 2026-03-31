/**
 * iWallet — Canvas Chart Library
 * Simple pie chart and bar chart renderings without external dependencies.
 */

const Charts = {

    /**
     * Color palette for charts.
     */
    COLORS: [
        '#2ecc71', '#3498db', '#e67e22', '#e74c3c', '#9b59b6',
        '#1abc9c', '#f39c12', '#e84393', '#636e72', '#00cec9',
        '#fd79a8', '#ffeaa7', '#74b9ff', '#a29bfe', '#55efc4',
    ],

    /**
     * Draw a pie/donut chart.
     */
    drawPieChart(canvasId, data, options = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const size = options.size || 240;

        canvas.width = size * dpr;
        canvas.height = size * dpr;
        canvas.style.width = size + 'px';
        canvas.style.height = size + 'px';
        ctx.scale(dpr, dpr);

        const cx = size / 2;
        const cy = size / 2;
        const radius = size / 2 - 8;
        const innerRadius = options.donut ? radius * 0.6 : 0;
        const total = data.reduce((sum, d) => sum + d.value, 0);

        if (total === 0) {
            // Draw empty state circle
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.strokeStyle = getComputedStyle(document.documentElement)
                .getPropertyValue('--color-border').trim() || '#2a3d4f';
            ctx.lineWidth = 2;
            ctx.stroke();
            return;
        }

        let startAngle = -Math.PI / 2;

        data.forEach((item, i) => {
            const sliceAngle = (item.value / total) * Math.PI * 2;
            const color = item.color || this.COLORS[i % this.COLORS.length];

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, startAngle, startAngle + sliceAngle);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();

            startAngle += sliceAngle;
        });

        // Draw donut hole
        if (innerRadius > 0) {
            const bgColor = getComputedStyle(document.documentElement)
                .getPropertyValue('--color-surface').trim() || '#1a2633';
            ctx.beginPath();
            ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
            ctx.fillStyle = bgColor;
            ctx.fill();

            // Center text
            if (options.centerText) {
                ctx.fillStyle = getComputedStyle(document.documentElement)
                    .getPropertyValue('--color-text').trim() || '#e8ecf0';
                ctx.font = `700 ${size * 0.1}px Inter, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(options.centerText, cx, cy);
            }
        }
    },

    /**
     * Draw a vertical bar chart.
     */
    drawBarChart(canvasId, data, options = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const width = options.width || canvas.parentElement.clientWidth || 300;
        const height = options.height || 200;

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);

        if (!data.length) return;

        const padding = { top: 20, right: 10, bottom: 40, left: 10 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;
        const maxValue = Math.max(...data.map(d => d.value), 1);
        const barWidth = Math.min((chartWidth / data.length) * 0.6, 40);
        const gap = (chartWidth - barWidth * data.length) / (data.length + 1);

        const textColor = getComputedStyle(document.documentElement)
            .getPropertyValue('--color-text-muted').trim() || '#5a6672';

        // Draw bars
        data.forEach((item, i) => {
            const x = padding.left + gap + i * (barWidth + gap);
            const barHeight = (item.value / maxValue) * chartHeight;
            const y = padding.top + chartHeight - barHeight;

            // Bar with rounded top
            const r = Math.min(barWidth / 2, 6);
            ctx.beginPath();
            ctx.moveTo(x, y + r);
            ctx.arcTo(x, y, x + r, y, r);
            ctx.arcTo(x + barWidth, y, x + barWidth, y + r, r);
            ctx.lineTo(x + barWidth, padding.top + chartHeight);
            ctx.lineTo(x, padding.top + chartHeight);
            ctx.closePath();

            const color = item.color || this.COLORS[i % this.COLORS.length];
            ctx.fillStyle = color;
            ctx.fill();

            // Label
            ctx.fillStyle = textColor;
            ctx.font = '500 11px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(
                item.label.length > 6 ? item.label.slice(0, 5) + '…' : item.label,
                x + barWidth / 2,
                height - padding.bottom + 16
            );
        });
    },

    /**
     * Generate legend HTML.
     */
    generateLegend(data) {
        return data.map((item, i) => {
            const color = item.color || this.COLORS[i % this.COLORS.length];
            const pct = item.percentage ? ` (${item.percentage}%)` : '';
            return `<div class="legend-item">
                <span class="legend-dot" style="background:${color}"></span>
                <span>${Utils.escapeHtml(item.label)}${pct}</span>
            </div>`;
        }).join('');
    },
};
