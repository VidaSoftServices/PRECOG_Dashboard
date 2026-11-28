/**
 * A measured value as it is written next to a chart: at most 3 decimals (rounded, without trailing zeros), like the chart's own tooltip - a stored reading
 * such as 1.8243280025474584 is shown as 1.824. No value = a dash.
 */
export function formatReading(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return String(Number(value.toFixed(3)));
}
