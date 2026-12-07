import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import en, { type DictKey, type Dict } from './en';
import es from './es';
import fr from './fr';
import de from './de';
import ru from './ru';
import ar from './ar';
import fil from './fil';
import zhHans from './zh-Hans';
import zhHant from './zh-Hant';

export const LANGS = [
  { code: 'en', label: 'English', locale: 'en-US' },
  { code: 'zh-Hans', label: '简体中文', locale: 'zh-CN' },
  { code: 'zh-Hant', label: '繁體中文', locale: 'zh-TW' },
  { code: 'es', label: 'Español', locale: 'es' },
  { code: 'ar', label: 'العربية', locale: 'ar-u-nu-latn' },
  { code: 'fr', label: 'Français', locale: 'fr' },
  { code: 'ru', label: 'Русский', locale: 'ru' },
  { code: 'de', label: 'Deutsch', locale: 'de' },
  { code: 'fil', label: 'Filipino', locale: 'fil' },
] as const;
export type Lang = (typeof LANGS)[number]['code'];

const DICTS: Record<Lang, Partial<Dict>> = { en, es, fr, de, ru, ar, fil, 'zh-Hans': zhHans, 'zh-Hant': zhHant };

export const isLang = (v: unknown): v is Lang => LANGS.some(l => l.code === v);
export const localeOf = (lang: Lang) => LANGS.find(l => l.code === lang)!.locale;
export const dirOf = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');

export type TFn = (key: DictKey, params?: Record<string, string | number>) => string;

export function makeT(lang: Lang): TFn {
  const dict = DICTS[lang];
  return (key, params) => {
    let s = dict[key] ?? en[key] ?? key;
    if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
    return s;
  };
}

export type Theme = 'light' | 'dark';

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

type Ctx = {
  lang: Lang;
  theme: Theme;
  t: TFn;
  locale: string;
  dir: 'rtl' | 'ltr';
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
};
const I18nCtx = createContext<Ctx | null>(null);

export function PrefsProvider({ initialLang, initialTheme, children }: { initialLang: Lang; initialTheme: Theme; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    writeCookie('bvl_lang', l);
    document.documentElement.lang = l;
    document.documentElement.dir = dirOf(l);
  }, []);
  const setTheme = useCallback((th: Theme) => {
    setThemeState(th);
    writeCookie('bvl_theme', th);
    document.documentElement.classList.toggle('dark', th === 'dark');
  }, []);
  const value = useMemo(
    () => ({ lang, theme, t: makeT(lang), locale: localeOf(lang), dir: dirOf(lang) as 'rtl' | 'ltr', setLang, setTheme }),
    [lang, theme, setLang, setTheme],
  );
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error('PrefsProvider missing');
  return ctx;
}

export function parseCookies(header: string) {
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export type { DictKey };
