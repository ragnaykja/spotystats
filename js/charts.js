// Small, dependency-free chart helpers (HTML strings + one shared tooltip).
import { t } from './i18n.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const tableView = (rows) =>
  `<details class="table-view"><summary>${t('Als Tabelle', 'Show as table')}</summary><table>${rows}</table></details>`;

/**
 * Vertical bar chart, one series.
 * data: [{ label, value, tip }]
 */
export function barChart(data, { height = 170, labelEvery = 1, fmt = (v) => v } = {}) {
  if (!data.length) return `<p class="muted">${t('Keine Daten', 'No data')}</p>`;
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const cols = data
    .map((d, i) => {
      const h = Math.max((d.value / max) * 100, d.value > 0 ? 1.5 : 0);
      const tip = d.tip ?? `${d.label}: ${fmt(d.value)}`;
      return `<div class="bc-col${i === peak ? ' is-peak' : ''}" data-tip="${esc(tip)}" role="img" aria-label="${esc(tip)}">
        <div class="bc-track"><div class="bc-bar" style="height:${h}%"></div></div>
        <span class="bc-lbl">${i % labelEvery === 0 ? esc(d.label) : ''}</span>
      </div>`;
    })
    .join('');
  const rows = data.map((d) => `<tr><td>${esc(d.label)}</td><td>${esc(fmt(d.value))}</td></tr>`).join('');
  return `<figure class="barchart"><div class="bc-cols" style="height:${height}px">${cols}</div>${tableView(rows)}</figure>`;
}

/**
 * Horizontal meter list.
 * items: [{ label, value, sub, img, round }]
 */
export function meterList(items, { fmt = (v) => v, rank = true } = {}) {
  if (!items.length) return `<p class="muted">${t('Keine Daten', 'No data')}</p>`;
  const max = Math.max(...items.map((i) => i.value), 1);
  return `<ol class="meters">${items
    .map(
      (it, i) => `<li class="meter" data-tip="${esc(`${it.label}: ${fmt(it.value)}`)}">
      ${rank ? `<span class="rank">${i + 1}</span>` : ''}
      ${it.img !== undefined ? `<div class="thumb${it.round ? ' round' : ''}">${it.img ? `<img src="${esc(it.img)}" alt="" loading="lazy">` : ''}</div>` : ''}
      <div class="meter-body">
        <div class="meter-top"><span class="meter-label">${esc(it.label)}</span><span class="meter-val">${esc(fmt(it.value))}</span></div>
        ${it.sub ? `<div class="meter-sub">${esc(it.sub)}</div>` : ''}
        <div class="meter-track"><div class="meter-fill" style="width:${(it.value / max) * 100}%"></div></div>
      </div>
    </li>`,
    )
    .join('')}</ol>`;
}

/**
 * Heatmap: rows × cols, one sequential hue (more = stronger).
 * values: flat array rows*cols; rowLabels, colLabels; tip(r, c, v)
 */
export function heatmap(values, { rowLabels, colLabels, tip, colLabelEvery = 3 }) {
  const max = Math.max(...values, 1);
  const cols = colLabels.length;
  let cells = '';
  rowLabels.forEach((rl, r) => {
    cells += `<div class="hm-rl">${esc(rl)}</div>`;
    for (let c = 0; c < cols; c++) {
      const v = values[r * cols + c];
      const a = v > 0 ? 0.08 + 0.92 * Math.sqrt(v / max) : 0;
      const label = tip(r, c, v);
      cells += `<div class="hm-cell" style="--a:${a.toFixed(3)}" data-tip="${esc(label)}" role="img" aria-label="${esc(label)}"></div>`;
    }
  });
  const head = `<div></div>${colLabels.map((l, i) => `<div class="hm-cl">${i % colLabelEvery === 0 ? esc(l) : ''}</div>`).join('')}`;
  return `<figure class="heatmap"><div class="hm-grid" style="grid-template-columns: 34px repeat(${cols}, 1fr)">${head}${cells}</div>
    <div class="hm-legend"><span>${t('wenig', 'less')}</span><i style="--a:.1"></i><i style="--a:.35"></i><i style="--a:.6"></i><i style="--a:.85"></i><i style="--a:1"></i><span>${t('viel', 'more')}</span></div></figure>`;
}

// Shared tooltip for anything with [data-tip]
let tip;
function ensureTip() {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
  }
  return tip;
}
document.addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('[data-tip]');
  const tt = ensureTip();
  if (!tt.isConnected) document.body.appendChild(tt);
  if (!el || e.pointerType === 'touch') {
    tt.classList.remove('show');
    return;
  }
  tt.textContent = el.dataset.tip;
  tt.classList.add('show');
  const r = tt.getBoundingClientRect();
  let x = e.clientX + 14;
  let y = e.clientY - r.height - 10;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y < 8) y = e.clientY + 18;
  tt.style.transform = `translate(${x}px, ${y}px)`;
});
document.addEventListener('pointerleave', () => tip?.classList.remove('show'));
