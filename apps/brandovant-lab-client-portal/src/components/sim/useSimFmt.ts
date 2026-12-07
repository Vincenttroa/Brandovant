import { useI18n } from '../../i18n';
import { fmtMoney, fmtNumber, fmtPct } from '../../lib/format';
import { useReport } from '../report/widgets';

/** Formatting helpers bound to the client's reporting currency and current language. */
export function useSimFmt() {
  const { locale } = useI18n();
  const { meta } = useReport();
  const cur = meta.business.currency;
  return {
    cur,
    money: (v: number | null | undefined) => fmtMoney(v, locale, cur),
    num: (v: number | null | undefined, d = 0) => fmtNumber(v, locale, d),
    pct: (v: number | null | undefined) => (v == null ? '—' : fmtPct(v * 100, locale, 1)),
    ratio: (v: number | null | undefined) => (v == null ? '—' : `${fmtNumber(v, locale, 2)}×`),
  };
}
