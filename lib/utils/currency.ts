import type { CurrencyCode } from '@/lib/types/game';

/** Conversion rates from base currency (EUR) */
export const CURRENCY_RATES: Record<CurrencyCode, number> = {
  EUR: 1,
  GBP: 0.85,
  USD: 1.08,
  IDR: 17500,
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  EUR: '€',
  GBP: '£',
  USD: '$',
  IDR: 'Rp ',
};

export function convertFromEur(amountEur: number, currency: CurrencyCode): number {
  return amountEur * CURRENCY_RATES[currency];
}

export function formatMoney(
  amountEur: number,
  currency: CurrencyCode = 'IDR',
  compact = true
): string {
  const val = convertFromEur(amountEur, currency);
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  const sym = CURRENCY_SYMBOLS[currency];

  if (currency === 'IDR') {
    if (compact) {
      if (abs >= 1_000_000_000_000) {
        return `${sign}${sym}${(abs / 1_000_000_000_000).toFixed(2).replace(/\.00$/, '')} T`;
      }
      if (abs >= 1_000_000_000) {
        return `${sign}${sym}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} M`;
      }
      if (abs >= 1_000_000) {
        return `${sign}${sym}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} Jt`;
      }
      if (abs >= 1_000) {
        return `${sign}${sym}${Math.round(abs / 1_000)} Rb`;
      }
    }
    return `${sign}${sym}${Math.round(abs).toLocaleString('id-ID')}`;
  }

  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${sym}${(abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${sym}${(abs / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
    }
    if (abs >= 1_000) {
      return `${sign}${sym}${Math.round(abs / 1_000)}K`;
    }
  }
  return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
}
