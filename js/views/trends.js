import { t } from '../i18n.js';
import { getTop, getRecent } from '../api.js';
import { barChart, heatmap } from '../charts.js';
import {
  esc, num, pct, mins, img, safeUrl, artistNames, ranges, state, stat, empty, trackRow, pageHead, releaseYear, HOUR_LABELS, weekdays,
  streamBadge, streamsOfTrack,
} from '../util.js';

function miniArtist(a, sub) {
  return `<a class="mini" href="${esc(safeUrl(a.external_urls?.spotify))}" target="_blank" rel="noopener"><div class="thumb round">${img(a.images) ? `<img src="${esc(img(a.images))}" alt="" loading="lazy">` : ''}</div><div class="meta"><div class="title">${esc(a.name)}</div><div class="sub">${esc(sub)}</div></div></a>`;
}

function section(title, sub, body) {
  return `<div class="card"><h2>${esc(title)}</h2><p class="muted small">${esc(sub)}</p><div class="list flush">${body || empty(t('Keine Treffer', 'Nothing here'))}</div></div>`;
}

export const trends = {
  async render() {
    const [st, mt, lt, sa, ma, la] = await Promise.all([
      getTop('tracks', 'short_term'),
      getTop('tracks', 'medium_term'),
      getTop('tracks', 'long_term'),
      getTop('artists', 'short_term'),
      getTop('artists', 'medium_term'),
      getTop('artists', 'long_term'),
    ]);
    const rank = (list) => new Map(list.map((x, i) => [x.id, i]));
    const [rs, rm, rl] = [rank(st), rank(mt), rank(lt)];
    const [ras, ram, ral] = [rank(sa), rank(ma), rank(la)];

    const evergreen = st
      .filter((x) => rm.has(x.id) && rl.has(x.id))
      .map((x) => ({ x, avg: (rs.get(x.id) + rm.get(x.id) + rl.get(x.id)) / 3 }))
      .sort((a, b) => a.avg - b.avg);
    const climbers = st
      .filter((x) => rl.has(x.id) && rl.get(x.id) - rs.get(x.id) >= 5)
      .map((x) => ({ x, d: rl.get(x.id) - rs.get(x.id) }))
      .sort((a, b) => b.d - a.d);
    const fresh = st.filter((x) => !rm.has(x.id) && !rl.has(x.id));
    const faded = lt.slice(0, 50).filter((x) => !rs.has(x.id) && !rm.has(x.id));
    const newArtists = sa.filter((a) => !ram.has(a.id) && !ral.has(a.id));
    const loyalArtists = sa.filter((a) => ram.has(a.id) && ral.has(a.id));
    const fadedArtists = la.slice(0, 30).filter((a) => !ras.has(a.id));

    // per-range comparisons (one measure per chart)
    const R = ranges();
    const lists = [st, mt, lt];
    const diversity = lists.map((l, i) => ({ label: R[i].label, value: new Set(l.flatMap((x) => x.artists.map((a) => a.id))).size }));
    const avgYear = lists.map((l, i) => {
      const ys = l.map(releaseYear).filter(Boolean);
      return { label: R[i].label, value: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0 };
    });
    const avgLen = lists.map((l, i) => ({ label: R[i].label, value: l.length ? l.reduce((a, x) => a + x.duration_ms, 0) / l.length / 60000 : 0 }));

    // recently played: weekday × hour (last 50 songs)
    const recent = await getRecent();
    const heat = Array(7 * 24).fill(0);
    for (const r of recent) {
      const d = new Date(r.played_at);
      heat[((d.getDay() + 6) % 7) * 24 + d.getHours()]++;
    }
    const wd = weekdays();

    return `
    ${pageHead(t('Entwicklung', 'Trends'), t('Wie sich dein Geschmack verändert: 4 Wochen vs. 6 Monate vs. ca. 1 Jahr', 'How your taste changes: 4 weeks vs. 6 months vs. ~1 year'))}
    <section class="stats-grid">
      ${stat(num(evergreen.length), t('Dauerbrenner-Songs', 'Evergreen songs'), t('in allen drei Zeiträumen', 'in all three periods'))}
      ${stat(num(fresh.length), t('Neu entdeckte Songs', 'Newly discovered songs'), t('nur in den letzten 4 Wochen', 'only in the last 4 weeks'))}
      ${stat(num(climbers.length), t('Aufsteiger', 'Climbers'), t('mind. 5 Plätze besser als im Jahr', '5+ places higher than over the year'))}
      ${stat(num(faded.length), t('Verblasste Favoriten', 'Faded favourites'), t('Jahres-Top-50, aktuell nicht mehr', 'yearly top 50, not anymore'))}
      ${stat(num(newArtists.length), t('Neue Künstler', 'New artists'), t('nur in den letzten 4 Wochen', 'only in the last 4 weeks'))}
      ${stat(pct(st.length ? st.filter((x) => rl.has(x.id)).length / st.length : null), t('Stabilität', 'Stability'), t('aktuelle Top-Songs, die auch Jahres-Top-Songs sind', 'current top songs that are also yearly top songs'))}
    </section>

    <section class="grid-3">
      <div class="card"><h2>${t('Vielfalt', 'Variety')}</h2><p class="muted small">${t('Verschiedene Künstler in deinen Top-Songs', 'Different artists in your top songs')}</p>
        ${barChart(diversity, { height: 140, fmt: (v) => `${num(v)} ${t('Künstler', 'artists')}` })}</div>
      <div class="card"><h2>${t('Ø Erscheinungsjahr', 'Avg. release year')}</h2><p class="muted small">${t('Hörst du gerade neuere oder ältere Musik?', 'Are you listening to newer or older music lately?')}</p>
        <div class="year-compare">${avgYear.map((d) => `<div><div class="yc-v">${Math.round(d.value) || '–'}</div><div class="muted small">${esc(d.label)}</div></div>`).join('')}</div></div>
      <div class="card"><h2>${t('Ø Songlänge', 'Avg. song length')}</h2><p class="muted small">${t('in Minuten', 'in minutes')}</p>
        ${barChart(avgLen, { height: 140, fmt: (v) => `${v.toFixed(2)} min` })}</div>
    </section>

    <section class="grid-2">
      ${section(t('Dauerbrenner', 'Evergreens'), t('Songs, die in allen drei Zeiträumen in deinen Top-Songs sind', 'Songs in your top songs across all three periods'), evergreen.slice(0, 15).map(({ x }, i) => trackRow(x, i, { extra: streamBadge(streamsOfTrack(x.uri)) })).join(''))}
      ${section(t('Aufsteiger', 'Climbers'), t('Aktuell deutlich höher platziert als übers Jahr', 'Ranked much higher now than over the year'), climbers.slice(0, 15).map(({ x, d }, i) => trackRow(x, i, { right: `<span class="mv up">▲${d}</span>` })).join(''))}
      ${section(t('Neu entdeckt', 'Newly discovered'), t('Nur in den letzten 4 Wochen in deinen Top-Songs', 'Only in your top songs of the last 4 weeks'), fresh.slice(0, 15).map((x, i) => trackRow(x, i)).join(''))}
      ${section(t('Verblasst', 'Faded'), t('Früher Favorit, in den letzten 6 Monaten nicht mehr in den Top-Songs', 'Former favourite, no longer in your top songs of the last 6 months'), faded.slice(0, 15).map((x, i) => trackRow(x, i)).join(''))}
    </section>

    <section class="grid-3">
      ${section(t('Treue Künstler', 'Loyal artists'), t('In allen drei Zeiträumen dabei', 'Present in all three periods'), loyalArtists.slice(0, 10).map((a) => miniArtist(a, `#${ras.get(a.id) + 1} · #${ram.get(a.id) + 1} · #${ral.get(a.id) + 1}`)).join(''))}
      ${section(t('Neue Künstler', 'New artists'), t('Nur in den letzten 4 Wochen', 'Only in the last 4 weeks'), newArtists.slice(0, 10).map((a) => miniArtist(a, `#${ras.get(a.id) + 1} ${t('aktuell', 'now')}`)).join(''))}
      ${section(t('Weniger gehört', 'Listening less'), t('Jahres-Top-30, aktuell nicht mehr in den Top-Künstlern', 'Yearly top 30, not in your current top artists'), fadedArtists.slice(0, 10).map((a) => miniArtist(a, `#${ral.get(a.id) + 1} ${t('im Jahr', 'in the year')}`)).join(''))}
    </section>

    <div class="card"><h2>${t('Wann du zuletzt Musik gehört hast', 'When you listened recently')}</h2>
      <p class="muted small">${t(`Wochentag × Uhrzeit deiner letzten ${recent.length} Songs (mehr gibt Spotify nicht heraus)`, `Weekday × hour of your last ${recent.length} songs (Spotify doesn’t provide more)`)}</p>
      ${heatmap(heat, { rowLabels: wd, colLabels: HOUR_LABELS, tip: (r, c, v) => `${wd[r]} ${c}–${c + 1} ${t('Uhr', 'h')}: ${v} ${t('Songs', 'songs')}` })}</div>`;
  },
};

export const recent = {
  async render() {
    const items = await getRecent();
    const hours = Array(24).fill(0);
    const artistCount = new Map();
    for (const r of items) {
      hours[new Date(r.played_at).getHours()] += 1;
      for (const a of r.track.artists) artistCount.set(a.name, (artistCount.get(a.name) || 0) + 1);
    }
    const totalMs = items.reduce((a, r) => a + r.track.duration_ms, 0);
    const span = items.length ? Date.now() - Date.parse(items.at(-1).played_at) : 0;
    const topArtists = [...artistCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    // sessions: a gap of more than 30 minutes starts a new session
    let sessions = items.length ? 1 : 0;
    for (let i = 1; i < items.length; i++) if (Date.parse(items[i - 1].played_at) - Date.parse(items[i].played_at) > 30 * 60e3 + items[i - 1].track.duration_ms) sessions++;
    const repeats = items.length - new Set(items.map((r) => r.track.id)).size;
    let lastDay = '';
    const rows = items
      .map((r, i) => {
        const d = new Date(r.played_at);
        const day = d.toLocaleDateString(t('de-DE', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' });
        const head = day !== lastDay ? `<div class="day-head">${esc(day)}</div>` : '';
        lastDay = day;
        return head + trackRow(r.track, i, { right: d.toLocaleTimeString(t('de-DE', 'en-GB'), { hour: '2-digit', minute: '2-digit' }), extra: streamBadge(streamsOfTrack(r.track.uri)) });
      })
      .join('');
    return `
    ${pageHead(t('Zuletzt gehört', 'Recently played'), t(`Spotify gibt die letzten ${items.length} Songs heraus`, `Spotify provides your last ${items.length} songs`))}
    <section class="stats-grid">
      ${stat(num(items.length), t('Songs', 'Songs'))}
      ${stat(mins(totalMs), t('Minuten', 'Minutes'))}
      ${stat(span ? (span < 864e5 ? `${Math.round(span / 36e5)} ${t('Std.', 'h')}` : `${Math.round(span / 864e5)} ${t('Tage', 'days')}`) : '–', t('Zeitraum', 'Time span'))}
      ${stat(num(artistCount.size), t('Verschiedene Künstler', 'Different artists'))}
      ${stat(num(sessions), t('Hör-Sessions', 'Listening sessions'), t('neue Session nach 30 Min. Pause', 'new session after a 30 min break'))}
      ${stat(num(repeats), t('Wiederholungen', 'Repeats'), t('Songs mehrfach gehört', 'songs played more than once'))}
    </section>
    <div class="split">
      <div class="card list">${rows || empty()}</div>
      <aside class="side-col">
        <div class="card"><h2>${t('Uhrzeit', 'Time of day')}</h2><p class="muted small">${t('Songs pro Stunde (deine Zeitzone)', 'Songs per hour (your time zone)')}</p>
          ${barChart(hours.map((v, h) => ({ label: HOUR_LABELS[h], value: v, tip: `${h}–${h + 1} ${t('Uhr', 'h')}: ${v} ${t('Songs', 'songs')}` })), { labelEvery: 3, height: 140 })}</div>
        <div class="card"><h2>${t('Am häufigsten', 'Most often')}</h2>${topArtists
          .map(([n, c]) => `<div class="kv"><span>${esc(n)}</span><b>${c}×</b></div>`)
          .join('')}</div>
      </aside>
    </div>`;
  },
};
