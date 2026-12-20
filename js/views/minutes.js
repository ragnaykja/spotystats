// "Minutes per month / this year" – needs the imported data export (Spotify's API has no listening time).
import { t } from '../i18n.js';
import { barChart } from '../charts.js';
import { esc, num, pct, yearSummary, monthNames, dateFmt } from '../util.js';

export function minutesSection(h, year, { yearTabs = false } = {}) {
  const y = yearSummary(h, year);
  const names = monthNames();
  const isCurrent = year === new Date().getFullYear();
  const change = y.prevSame > 0 ? y.total / y.prevSame - 1 : null;
  const years = Object.keys(h.years).map(Number).sort((a, b) => a - b);
  const top = h.yearTop[year]?.[0];
  const topArtist = h.yearArtistTop[year]?.[0];
  return `<section class="minutes">
    <div class="sec-head">
      <div><p class="eyebrow">${t('Hörzeit', 'Listening time')}</p><h2>${isCurrent ? t(`Dein Jahr ${year} in Minuten`, `Your ${year} in minutes`) : t(`${year} in Minuten`, `${year} in minutes`)}</h2></div>
      ${
        yearTabs
          ? `<div class="seg scroll">${years.map((yy) => `<button class="${yy === year ? 'on' : ''}" data-year="${yy}">${yy}</button>`).join('')}</div>`
          : ''
      }
    </div>
    <div class="minutes-body">
      <div class="minutes-hero">
        <div class="big-v grad">${num(y.total / 6e4)}</div>
        <div class="big-l">${t('Minuten', 'minutes')} ${isCurrent ? t('dieses Jahr', 'this year') : t(`in ${year}`, `in ${year}`)}</div>
        <dl class="facts">
          <div><dt>${t('Stunden', 'Hours')}</dt><dd>${num(y.total / 36e5)}</dd></div>
          <div><dt>${t('Ø pro Monat', 'Avg. per month')}</dt><dd>${num(y.avg / 6e4)} min</dd></div>
          <div><dt>${t('Stärkster Monat', 'Biggest month')}</dt><dd>${y.months[y.best] ? `${names[y.best]} · ${num(y.months[y.best] / 6e4)} min` : '–'}</dd></div>
          <div><dt>Streams</dt><dd>${num(y.plays)}</dd></div>
          ${
            change != null
              ? `<div><dt>${t(`vs. ${year - 1}`, `vs. ${year - 1}`)}${y.covered < 12 ? ` <span class="muted">(${names[0]}–${names[y.covered - 1]})</span>` : ''}</dt><dd class="${change >= 0 ? 'pos' : 'neg'}">${change >= 0 ? '+' : '−'}${pct(Math.abs(change))}</dd></div>`
              : ''
          }
          ${top ? `<div><dt>${t('Song des Jahres', 'Song of the year')}</dt><dd>${esc(top.n)} <span class="muted">· ${num(top.p)}×</span></dd></div>` : ''}
          ${topArtist ? `<div><dt>${t('Künstler des Jahres', 'Artist of the year')}</dt><dd>${esc(topArtist.n)}</dd></div>` : ''}
        </dl>
      </div>
      <div class="minutes-chart">
        <p class="muted small">${t('Minuten pro Monat', 'Minutes per month')}${isCurrent ? ` · ${t('Stand', 'as of')} ${dateFmt(h.lastTs)}` : ''}</p>
        ${barChart(
          y.months.map((ms, i) => ({ label: names[i], value: ms / 6e4, tip: `${names[i]} ${year}: ${num(ms / 6e4)} ${t('Minuten', 'minutes')}` })),
          { height: 220, fmt: (v) => `${num(v)} min` },
        )}
      </div>
    </div>
  </section>`;
}

/** Shown instead, when no export is loaded: honest explanation + call to action. */
export function minutesTeaser() {
  return `<section class="minutes teaser">
    <div class="sec-head"><div><p class="eyebrow">${t('Hörzeit', 'Listening time')}</p><h2>${t('Minuten pro Monat & dieses Jahr', 'Minutes per month & this year')}</h2></div></div>
    <div class="teaser-body">
      <p>${t(
        'Wie viele Minuten du gehört hast, verrät Spotify über die Schnittstelle leider nicht – nur Ranglisten. Die echten Minuten stecken in deinem kostenlosen Datenexport. Lade ihn einmal, dann siehst du hier deine Minuten pro Monat, dein Jahr im Vergleich zum Vorjahr und echte Stream-Zahlen.',
        'Unfortunately Spotify’s API doesn’t reveal how many minutes you listened – only rankings. The real minutes are in your free data export. Load it once and you’ll see your minutes per month, your year compared to last year and real stream counts here.',
      )}</p>
      <a class="btn primary" href="#history">${t('Datenexport laden', 'Load data export')}</a>
    </div>
  </section>`;
}
