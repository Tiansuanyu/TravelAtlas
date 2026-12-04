import type { City } from '../catalog';

export function formatKrw(n: number, locale: 'zh' | 'en'): string {
  return Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    style: 'currency',
    currency: 'KRW',
    currencyDisplay: 'narrowSymbol',
  }).format(n);
}

export function approx(n: number, fx: NonNullable<City['currency']>['fx'], to: 'USD' | 'CNY'): string {
  const rate = fx?.[to];
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(n)) return '';
  return `≈ ${Intl.NumberFormat(to === 'USD' ? 'en-US' : 'zh-CN', {
    style: 'currency',
    currency: to,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(n * rate)}`;
}
