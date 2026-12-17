/** Polish plural: plural(5, ['kraj', 'kraje', 'krajów']) is "krajów". */
export function plural(n: number, forms: [string, string, string]): string {
  if (n === 1) return forms[0];
  const d = n % 10;
  const t = n % 100;
  if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return forms[1];
  return forms[2];
}

export const COUNTRY_FORMS: [string, string, string] = ['kraj', 'kraje', 'krajów'];
export const TRIP_FORMS: [string, string, string] = ['podróż', 'podróże', 'podróży'];

/** 28470 to "28 470". */
export function thousands(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
}

/** 1234567 to "1,2 mln", 845000 to "845 tys.". */
export function population(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} mln`;
  if (n >= 1000) return `${Math.round(n / 1000)} tys.`;
  return String(n);
}

export function decimal(n: number, digits = 1): string {
  return n.toFixed(digits).replace('.', ',');
}

/** Hours as "~3 h" or "~11 h". */
export function hours(h: number): string {
  return h < 1.5 ? `~${decimal(h)} h` : `~${Math.round(h)} h`;
}

export function signedPercent(n: number): string {
  if (n === 0) return '0%';
  return `${n > 0 ? '+' : '−'}${Math.abs(n)}%`;
}
