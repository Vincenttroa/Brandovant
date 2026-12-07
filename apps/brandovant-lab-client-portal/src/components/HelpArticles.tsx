import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@project/components/ui/accordion';
import { useI18n, type DictKey } from '../i18n';
import { listHelpArticles } from '../lib/admin-misc.functions';

const BUILT_IN = ['start', 'metrics', 'dates', 'sims', 'downloads', 'simPrivacy', 'support', 'login'] as const;

export const helpQuery = { queryKey: ['helpArticles'], queryFn: () => listHelpArticles() };

/** Searchable built-in (translated) help plus admin-written articles for the current language. */
export function HelpArticles({ extra = true }: { extra?: boolean }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const custom = useQuery({ ...helpQuery, enabled: extra });
  const builtIn = BUILT_IN.map(id => ({ id, title: t(`help_${id}_t` as DictKey), body: t(`help_${id}_b` as DictKey) }));
  const adminArticles = (custom.data ?? []).filter(a => a.visible && (a.language === 'all' || a.language === lang));
  const needle = q.trim().toLowerCase();
  const match = (a: { title: string; body: string }) => !needle || `${a.title} ${a.body}`.toLowerCase().includes(needle);
  const shownBuiltIn = useMemo(() => builtIn.filter(match), [builtIn, needle]);
  const shownCustom = adminArticles.filter(match);
  return (
    <div className="space-y-6">
      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder={t('helpSearch')} aria-label={t('helpSearch')} className="ps-9" />
      </div>
      {shownBuiltIn.length + shownCustom.length === 0 && <p className="text-muted-foreground">{t('noResults')}</p>}
      <Accordion type="multiple" className="panel divide-y px-4">
        {shownBuiltIn.map(a => (
          <Article key={a.id} id={a.id} title={a.title} body={a.body} />
        ))}
      </Accordion>
      {shownCustom.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">{t('helpMore')}</h2>
          <Accordion type="multiple" className="panel divide-y px-4">
            {shownCustom.map(a => (
              <Article key={a.id} id={a.id} title={a.title} body={a.body} />
            ))}
          </Accordion>
        </div>
      )}
    </div>
  );
}

function Article({ id, title, body }: { id: string; title: string; body: string }) {
  return (
    <AccordionItem value={id} className="border-0">
      <AccordionTrigger className="text-start font-semibold">{title}</AccordionTrigger>
      <AccordionContent>
        <div className="space-y-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground" dir="auto">
          {body}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
