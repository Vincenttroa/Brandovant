import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowRight, Boxes, Calculator, Coins, PieChart, Tag, Users } from 'lucide-react';
import { PageHeader } from '../../../components/AppShell';
import { PrivacyBanner } from '../../../components/sim/kit';
import { useI18n, type DictKey } from '../../../i18n';

export const TOOLS = [
  { id: 'roas', icon: Calculator },
  { id: 'forecast', icon: Coins },
  { id: 'pricing', icon: Tag },
  { id: 'leads', icon: Users },
  { id: 'budget', icon: PieChart },
  { id: 'inventory', icon: Boxes },
] as const;

export const Route = createFileRoute('/portal/simulators/')({ component: Simulators });

function Simulators() {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <PageHeader title={t('simTitle')} description={t('simIntro')} />
      <PrivacyBanner />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map(tool => (
          <Link key={tool.id} to="/portal/simulators/$tool" params={{ tool: tool.id }} className="panel group flex flex-col gap-3 p-5 transition-shadow hover:shadow-md">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-foreground text-background"><tool.icon className="h-5 w-5" /></span>
            <h2 className="font-semibold">{t(`sim_${tool.id}` as DictKey)}</h2>
            <p className="flex-1 text-sm text-muted-foreground">{t(`sim_${tool.id}_d` as DictKey)}</p>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand">{t('simOpen')}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}
