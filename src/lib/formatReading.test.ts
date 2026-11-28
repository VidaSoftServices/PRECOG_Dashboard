import { describe, it, expect } from 'vitest';
import { formatReading, fullReading, tooltipValue } from './formatReading';

describe('formatReading', () => {
  it('rounds to at most 3 decimals and drops trailing zeros', () => {
    expect(formatReading(1.8243280025474584)).toBe('1.824');
    expect(formatReading(1.8245999)).toBe('1.825');
    expect(formatReading(1.8)).toBe('1.8');
    expect(formatReading(12)).toBe('12');
    expect(formatReading(-3.14159)).toBe('-3.142');
    expect(formatReading(1234567.00049)).toBe('1234567');
  });

  it('goes up to 5 decimals when 3 decimals would show only zeros', () => {
    expect(formatReading(0.000412345)).toBe('0.00041');
    expect(formatReading(-0.000412345)).toBe('-0.00041');
    expect(formatReading(0.00001)).toBe('0.00001');
    expect(formatReading(0.0000456)).toBe('0.00005');
    expect(formatReading(0.0012345)).toBe('0.001'); // 3 decimals already show something
    expect(formatReading(0.0000004)).toBe('0'); // nothing at 5 decimals either: the tooltip has the whole number
  });

  it('shows zero as 0 (also a tiny negative value) and no value as a dash', () => {
    expect(formatReading(0)).toBe('0');
    expect(formatReading(-0.0000001)).toBe('0');
    expect(formatReading(null)).toBe('—');
    expect(formatReading(undefined)).toBe('—');
  });
});

describe('fullReading', () => {
  it('writes every digit of the value, without exponent notation', () => {
    expect(fullReading(1.8243280025474584)).toBe('1.8243280025474584');
    expect(fullReading(0.1)).toBe('0.1');
    expect(fullReading(0)).toBe('0');
    expect(fullReading(0.0000004)).toBe('0.0000004');
    expect(fullReading(-1.2345e-9)).toBe('-0.0000000012345');
    expect(fullReading(1.5e21)).toBe('1500000000000000000000');
    expect(fullReading(null)).toBeUndefined();
    expect(fullReading(undefined)).toBeUndefined();
  });
});

describe('tooltipValue', () => {
  it('keeps the chart text, except for a small value it would write as 0', () => {
    expect(tooltipValue(1.8243280025474584, '1.824')).toBe('1.824');
    expect(tooltipValue(1234.5, '1,234.5')).toBe('1,234.5');
    expect(tooltipValue(0, '0')).toBe('0');
    expect(tooltipValue(0.000412345, '0')).toBe('0.00041');
    expect(tooltipValue(null, '')).toBe('');
  });
});
