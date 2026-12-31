export type Locale = 'zh' | 'en' | 'ja';
export const languages: Record<Locale, string> = { zh: '中文', en: 'English', ja: '日本語' };
export function languageOf(url: URL): Locale {
  const requested = url.searchParams.get('lang') || /\/(en|ja)(?:\.html)?\/?$/.exec(url.pathname)?.[1];
  return requested === 'en' || requested === 'ja' ? requested : 'zh';
}

export const locale: Locale = typeof location === 'undefined' ? 'zh' : languageOf(new URL(location.href));
export const langTag = locale === 'zh' ? 'zh-CN' : locale;
export const credits = './photography' + (locale === 'zh' ? '' : '-' + locale) + '.html';

export function editionUrl(next: Locale, current = location.href) {
  const url = new URL(current);
  if (import.meta.env.PROD) {
    url.pathname = url.pathname.replace(/\/(?:index\.html|(?:en|ja)(?:\.html)?\/?)$/, '/') + (next === 'zh' ? '' : next + '.html');
    url.searchParams.delete('lang');
  } else {
    url.searchParams.set('lang', next);
  }
  return url.href;
}

export function giftBase() {
  const url = new URL(editionUrl(locale));
  url.hash = '';
  url.search = '';
  if (!import.meta.env.PROD) url.searchParams.set('lang', locale);
  return url.href;
}
