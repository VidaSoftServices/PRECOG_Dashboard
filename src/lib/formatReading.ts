/** True when a value that is not zero would be written as 0 with 3 decimals. */
const vanishes = (value: number) => value !== 0 && Number(value.toFixed(3)) === 0;

/**
 * A measured value as it is written next to a chart: at most 3 decimals (rounded, without trailing zeros), like the chart's own tooltip - a stored reading
 * such as 1.8243280025474584 is shown as 1.824. A small value that 3 decimals would turn into 0 gets up to 5 decimals instead. No value = a dash.
 */
export function formatReading(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return String(Number(value.toFixed(vanishes(value) ? 5 : 3)));
}

/** The whole value, every digit it has, never in exponent notation: what hovering a rounded value shows. Undefined (no tooltip) without a value. */
export function fullReading(value: number | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value);
  const exponential = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!exponential) return text;
  const [, sign = '', first = '', rest = '', exponent = '0'] = exponential;
  const digits = first + rest;
  const point = 1 + Number(exponent);
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  return `${sign}${digits}${'0'.repeat(Math.max(0, point - digits.length))}`;
}

/** The value in a chart's point tooltip: the chart's own (locale) text, except for a small value it would write as 0 - then up to 5 decimals, like next to the chart. */
export function tooltipValue(value: number | null | undefined, formatted: string): string {
  return typeof value === 'number' && vanishes(value) ? formatReading(value) : formatted;
}
