import { Pipe, PipeTransform } from '@angular/core';

/** Formats integer cents as a localized currency amount: 1250 → "$12.50". */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(cents: number | null | undefined, currency = 'usd'): string {
    if (cents === null || cents === undefined) return '';
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currency.toUpperCase(),
      }).format(cents / 100);
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
    }
  }
}
