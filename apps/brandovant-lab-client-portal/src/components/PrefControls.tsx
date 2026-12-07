import { Languages, Moon, Sun } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { LANGS, useI18n, isLang } from '../i18n';

export function LanguageSelect({ compact }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const active = LANGS.find(l => l.code === lang);
  return (
    <Select value={lang} onValueChange={v => isLang(v) && setLang(v)}>
      <SelectTrigger aria-label={t('language') + ': ' + active?.label} title={t('language')} className={compact ? 'h-9 w-9 shrink-0 justify-center gap-0 px-0 [&>svg:last-child]:hidden' : 'h-9 w-[170px]'}>
        <Languages className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
        <span className={compact ? 'sr-only' : 'min-w-0 flex-1' }><SelectValue /></span>
      </SelectTrigger>
      <SelectContent>
        {LANGS.map(l => (
          <SelectItem key={l.code} value={l.code} lang={l.code} dir={l.code === 'ar' ? 'rtl' : 'ltr'}>
            {l.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ThemeToggle() {
  const { theme, setTheme, t } = useI18n();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <Button
      variant="outline"
      size="icon"
      className="h-9 w-9"
      onClick={() => setTheme(next)}
      aria-label={next === 'dark' ? t('darkMode') : t('lightMode')}
      title={next === 'dark' ? t('darkMode') : t('lightMode')}
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
