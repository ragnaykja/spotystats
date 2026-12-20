// Tiny i18n: every text is written inline as t('Deutsch', 'English').
// The chosen language is kept only in sessionStorage (this tab), like everything else.

const KEY = 'ss_lang';
let lang = sessionStorage.getItem(KEY) || ((navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en');
document.documentElement.lang = lang;

export const getLang = () => lang;
export const locale = () => (lang === 'de' ? 'de-DE' : 'en-GB');
export const t = (de, en) => (lang === 'de' ? de : en);

export function setLang(l) {
  lang = l === 'de' ? 'de' : 'en';
  sessionStorage.setItem(KEY, lang);
  document.documentElement.lang = lang;
}

export function langToggle() {
  return `<div class="lang" role="group" aria-label="Sprache / Language">
    <button data-lang="de" class="${lang === 'de' ? 'on' : ''}" aria-pressed="${lang === 'de'}">DE</button>
    <button data-lang="en" class="${lang === 'en' ? 'on' : ''}" aria-pressed="${lang === 'en'}">EN</button>
  </div>`;
}
