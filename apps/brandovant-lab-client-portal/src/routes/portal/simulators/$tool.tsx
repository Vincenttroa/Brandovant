import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { RoasSim } from '../../../components/sim/RoasSim';
import { ForecastSim } from '../../../components/sim/ForecastSim';
import { PricingSim } from '../../../components/sim/PricingSim';
import { LeadsSim } from '../../../components/sim/LeadsSim';
import { BudgetSim } from '../../../components/sim/BudgetSim';
import { InventorySim } from '../../../components/sim/InventorySim';
import { useI18n } from '../../../i18n';

const MAP = { roas: RoasSim, forecast: ForecastSim, pricing: PricingSim, leads: LeadsSim, budget: BudgetSim, inventory: InventorySim } as const;

export const Route = createFileRoute('/portal/simulators/$tool')({
  beforeLoad: ({ params }) => {
    if (!(params.tool in MAP)) throw notFound();
  },
  component: Tool,
});

function Tool() {
  const { tool } = Route.useParams();
  const { t } = useI18n();
  const Sim = MAP[tool as keyof typeof MAP];
  // key = tool so switching tools always starts with fresh, empty inputs.
  return (
    <div className="space-y-4">
      <Link to="/portal/simulators" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t('simTitle')}
      </Link>
      <Sim key={tool} />
    </div>
  );
}
