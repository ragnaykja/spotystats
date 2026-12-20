// Shared helpers & app state.
import { t, locale } from './i18n.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const num = (n) => (n == null || Number.isNaN(n) ? '–' : new Intl.NumberFormat(locale()).format(Math.round(n)));
export const num1 = (n) =>
  n == null ? '–' : new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n);
export const pct = (x) => (x == null || Number.isNaN(x) ? '–' : `${Math.round(x * 100)} %`);
export const hrs = (ms) => num(ms / 36e5);
export const mins = (ms) => num(ms / 6e4);
export const dur = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
export const dateFmt = (ts) => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
export const monthFmt = (ts) => new Date(ts).toLocaleDateString(locale(), { month: 'short', year: 'numeric' });
export const shortDate = (ts) => new Date(ts).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });

export const img = (images, size = 'small') => {
  if (!images?.length) return '';
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  if (size === 'small') return (sorted.find((i) => (i.width || 0) >= 64) || sorted.at(-1)).url;
  return (sorted.find((i) => (i.width || 0) >= 300) || sorted.at(-1)).url;
};

/** Only allow https links to Spotify (defence in depth for data coming from outside). */
export const safeUrl = (u) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)spotify\.com$/.test(url.hostname) ? url.href : '#';
  } catch {
    return '#';
  }
};
export const artistNames = (tr) => tr.artists?.map((a) => a.name).join(', ') || '';

export function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return t('gerade eben', 'just now');
  if (s < 3600) return t(`vor ${Math.floor(s / 60)} Min.`, `${Math.floor(s / 60)} min ago`);
  if (s < 86400) return t(`vor ${Math.floor(s / 3600)} Std.`, `${Math.floor(s / 3600)} h ago`);
  const d = Math.floor(s / 86400);
  return d === 1 ? t('gestern', 'yesterday') : t(`vor ${d} Tagen`, `${d} days ago`);
}

export const ranges = () => [
  { id: 'short_term', label: t('4 Wochen', '4 weeks'), long: t('der letzten 4 Wochen', 'of the last 4 weeks') },
  { id: 'medium_term', label: t('6 Monate', '6 months'), long: t('der letzten 6 Monate', 'of the last 6 months') },
  { id: 'long_term', label: t('Ca. 1 Jahr', '~1 year'), long: t('des letzten Jahres', 'of the last year') },
];
export const rangeOf = (id) => ranges().find((r) => r.id === id);
export const NEXT_RANGE = { short_term: 'medium_term', medium_term: 'long_term' };
export const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => String(h));
export const weekdays = () =>
  t(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

export const state = {
  me: null,
  history: null,
  range: { tracks: 'short_term', artists: 'short_term', genres: 'medium_term', albums: 'medium_term' },
  timers: [],
};

/** Re-render the current view (the router listens to hashchange). */
export const rerender = () => dispatchEvent(new HashChangeEvent('hashchange'));

export function stat(value, label, sub = '') {
  const long = String(value).replace(/<[^>]*>/g, '').length > 9;
  return `<div class="stat"><div class="stat-v${long ? ' long' : ''}">${value}</div><div class="stat-l">${esc(label)}</div>${sub ? `<div class="stat-s">${esc(sub)}</div>` : ''}</div>`;
}

export function empty(text) {
  return `<p class="muted pad">${esc(text || t('Noch nicht genug Daten. Hör ein bisschen Musik und schau später wieder rein.', 'Not enough data yet. Listen to some music and come back later.'))}</p>`;
}

/** Stream counts from the imported history (or null if nothing imported). */
export const streamsOfTrack = (uri) => state.history?.byUri?.get(uri) ?? null;
export const streamsOfArtist = (name) => state.history?.byArtist?.get(name) ?? null;

export function streamBadge(entry) {
  if (!entry) return '';
  return `<span class="streams" data-tip="${esc(t(`${num(entry.p)} Streams (ab 30 Sek.) laut deinem Datenexport`, `${num(entry.p)} streams (30 s+) according to your data export`))}">${num(entry.p)}×</span>`;
}

export function movement(id, rank, compareIds) {
  if (!compareIds) return '';
  const prev = compareIds.indexOf(id);
  if (prev === -1) return `<span class="mv new" data-tip="${esc(t('Neu im Vergleich zum längeren Zeitraum', 'New compared to the longer period'))}">${t('NEU', 'NEW')}</span>`;
  const d = prev - rank;
  if (d > 0) return `<span class="mv up" data-tip="${esc(t(`${d} Plätze besser als im längeren Zeitraum`, `${d} places higher than in the longer period`))}">▲${d}</span>`;
  if (d < 0) return `<span class="mv down" data-tip="${esc(t(`${-d} Plätze schlechter als im längeren Zeitraum`, `${-d} places lower than in the longer period`))}">▼${-d}</span>`;
  return `<span class="mv same" data-tip="${esc(t('Gleicher Platz wie im längeren Zeitraum', 'Same place as in the longer period'))}">=</span>`;
}

export function trackRow(tr, i, { mv = '', right, extra = '' } = {}) {
  const cover = img(tr.album?.images);
  return `<a class="trow" href="${esc(safeUrl(tr.external_urls?.spotify))}" target="_blank" rel="noopener">
    <span class="rank">${i + 1}</span>
    <div class="thumb">${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : ''}</div>
    <div class="meta"><div class="title">${esc(tr.name)}${tr.explicit ? ' <span class="e">E</span>' : ''}</div><div class="sub">${esc(artistNames(tr))} · ${esc(tr.album?.name)}</div></div>
    ${mv}${extra}
    <span class="right">${right ?? dur(tr.duration_ms || 0)}</span>
  </a>`;
}

export function rangeTabs(key) {
  return `<div class="seg" role="tablist">${ranges()
    .map(
      (r) =>
        `<button role="tab" aria-selected="${state.range[key] === r.id}" class="${state.range[key] === r.id ? 'on' : ''}" data-range="${r.id}" data-key="${key}">${r.label}</button>`,
    )
    .join('')}</div>`;
}
export function bindRangeTabs(view) {
  $$('[data-range]', view).forEach(
    (b) =>
      (b.onclick = () => {
        state.range[b.dataset.key] = b.dataset.range;
        rerender();
      }),
  );
}

export const pageHead = (title, sub, right = '') =>
  `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${right}</div>`;

/** Count occurrences → sorted [key, count] list. */
export function countBy(list, keyFn) {
  const m = new Map();
  for (const x of list) {
    const k = keyFn(x);
    if (k == null) continue;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export const releaseYear = (tr) => parseInt(tr.album?.release_date) || null;

export function decadeData(years) {
  const d = {};
  for (const y of years) if (y > 1900) d[Math.floor(y / 10) * 10] = (d[Math.floor(y / 10) * 10] || 0) + 1;
  return Object.keys(d)
    .sort()
    .map((k) => ({ label: `${String(k).slice(2)}${t('er', 's')}`, value: d[k], tip: `${k}${t('er', 's')}: ${d[k]} ${t('Songs', 'songs')}` }));
}

export function lengthBuckets(durations) {
  const edges = [0, 2, 3, 4, 5, 6, 8];
  const labels = ['<2', '2–3', '3–4', '4–5', '5–6', '6–8', '8+'];
  const counts = Array(labels.length).fill(0);
  for (const ms of durations) {
    const m = ms / 60000;
    let i = edges.findIndex((e, j) => m >= e && (j === edges.length - 1 || m < edges[j + 1]));
    counts[i < 0 ? 0 : i]++;
  }
  return labels.map((l, i) => ({ label: l, value: counts[i], tip: `${l} ${t('Min.', 'min')}: ${counts[i]} ${t('Songs', 'songs')}` }));
}

export const monthNames = () =>
  t(['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'], ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

/** Listening minutes of one calendar year from the imported history. */
export function yearSummary(h, year) {
  const months = Array.from({ length: 12 }, (_, m) => h.months[`${year}-${String(m + 1).padStart(2, '0')}`] || 0);
  const prev = Array.from({ length: 12 }, (_, m) => h.months[`${year - 1}-${String(m + 1).padStart(2, '0')}`] || 0);
  const last = new Date(h.lastTs);
  // months of `year` covered by the export (for a fair comparison with the previous year)
  const covered = last.getFullYear() > year ? 12 : last.getMonth() + 1;
  const total = months.reduce((a, b) => a + b, 0);
  const prevSame = prev.slice(0, covered).reduce((a, b) => a + b, 0);
  const active = months.slice(0, covered).filter((v) => v > 0).length || 1;
  const best = months.reduce((bi, v, i) => (v > months[bi] ? i : bi), 0);
  return { year, months, total, prevSame, covered, avg: total / active, best, plays: h.yearPlays[year] || 0 };
}

/** Genre scores from a ranked artist list (higher rank = more weight). */
export function genreScores(list) {
  const score = new Map();
  const who = new Map();
  list.forEach((a, i) => {
    for (const g of a.genres || []) {
      score.set(g, (score.get(g) || 0) + (list.length - i));
      if (!who.has(g)) who.set(g, []);
      who.get(g).push(a.name);
    }
  });
  const total = [...score.values()].reduce((a, b) => a + b, 0) || 1;
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([g, v]) => ({ g, share: v / total, who: who.get(g) }));
}
