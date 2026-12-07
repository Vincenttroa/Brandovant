import { useQuery } from '@tanstack/react-query';
import { useI18n, type DictKey } from '../i18n';
import { getPublicSettings } from '../lib/admin-misc.functions';

export const settingsQuery = { queryKey: ['appSettings'], queryFn: () => getPublicSettings() };

/** Policy pages: translated description of how the system works + admin-maintained organization details. */
export function PolicySections({ kind }: { kind: 'terms' | 'privacy' }) {
  const { t } = useI18n();
  const settings = useQuery(settingsQuery);
  const count = kind === 'terms' ? 5 : 6;
  const extra = kind === 'terms' ? settings.data?.termsAdditional : settings.data?.privacyAdditional;
  const org = [settings.data?.organizationDetails, settings.data?.policyContact].filter(Boolean).join('\n\n');
  return (
    <div className="space-y-6">
      {Array.from({ length: count }, (_, i) => (
        <section key={i} className="space-y-1.5">
          <h2 className="text-lg font-semibold">{t(`${kind}_${i + 1}_t` as DictKey)}</h2>
          <p className="leading-relaxed text-muted-foreground">{t(`${kind}_${i + 1}_b` as DictKey)}</p>
        </section>
      ))}
      {extra && (
        <section className="panel whitespace-pre-line p-4 text-sm leading-relaxed" dir="auto">{extra}</section>
      )}
      {org && (
        <section className="space-y-1.5">
          <h2 className="text-lg font-semibold">{t('policyEditable')}</h2>
          <p className="whitespace-pre-line text-muted-foreground" dir="auto">{org}</p>
        </section>
      )}
    </div>
  );
}
