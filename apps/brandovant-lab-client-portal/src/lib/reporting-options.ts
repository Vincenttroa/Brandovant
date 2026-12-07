const COMMON_CURRENCIES = ['PHP', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY', 'KRW', 'CNY', 'HKD', 'NZD', 'AED', 'SAR', 'INR', 'MYR', 'THB', 'IDR'];
const COMMON_TIMEZONES = ['Asia/Manila', 'UTC', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Australia/Sydney', 'Australia/Perth', 'Pacific/Auckland', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Chicago', 'America/Los_Angeles'];
function supported(key: 'currency' | 'timeZone', fallback: string[]) {
  try { return (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.(key) ?? fallback; }
  catch { return fallback; }
}
export const reportingCurrencies = (current = '') => Array.from(new Set([...COMMON_CURRENCIES, ...supported('currency', COMMON_CURRENCIES), current].filter(Boolean))).sort();
export const reportingTimezones = (current = '') => Array.from(new Set(['Asia/Manila', 'UTC', ...supported('timeZone', COMMON_TIMEZONES), current].filter(Boolean)));
export function currencyLabel(code: string) {
  try { return code + ' — ' + new Intl.DisplayNames(['en'], { type: 'currency' }).of(code); }
  catch { return code; }
}
