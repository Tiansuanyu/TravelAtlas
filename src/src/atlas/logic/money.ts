import type { City } from '../catalog';

export function formatKrw(n: number): string {
  return Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'KRW',
    currencyDisplay: 'narrowSymbol',
  }).format(n);
}

export function approxCny(n: number, fx: NonNullable<City['currency']>['fx']): string {
  const rate = fx?.CNY;
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(n)) return '';
  return `≈ ${Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(n * rate)}`;
}
