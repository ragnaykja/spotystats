// Small, dependency-free chart helpers (HTML strings + one shared tooltip).

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * Vertical bar chart, one series.
 * data: [{ label, value, tip }]
 */
export function barChart(data, { height = 170, labelEvery = 1, fmt = (v) => v, caption = '' } = {}) {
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
  return `<figure class="barchart">
    ${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}
    <div class="bc-cols" style="height:${height}px">${cols}</div>
    <details class="table-view"><summary>Als Tabelle</summary><table>${rows}</table></details>
  </figure>`;
}

/**
 * Horizontal meter list.
 * items: [{ label, value, sub, img, href }]
 */
export function meterList(items, { fmt = (v) => v, rank = true } = {}) {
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
  const t = ensureTip();
  if (!el || e.pointerType === 'touch') {
    t.classList.remove('show');
    return;
  }
  t.textContent = el.dataset.tip;
  t.classList.add('show');
  const r = t.getBoundingClientRect();
  let x = e.clientX + 14;
  let y = e.clientY - r.height - 10;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y < 8) y = e.clientY + 18;
  t.style.transform = `translate(${x}px, ${y}px)`;
});
document.addEventListener('pointerleave', () => tip?.classList.remove('show'));
