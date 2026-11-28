import { describe, it, expect } from 'vitest';
import { formatReading } from './formatReading';

describe('formatReading', () => {
  it('rounds to at most 3 decimals and drops trailing zeros', () => {
    expect(formatReading(1.8243280025474584)).toBe('1.824');
    expect(formatReading(1.8245999)).toBe('1.825');
    expect(formatReading(1.8)).toBe('1.8');
    expect(formatReading(12)).toBe('12');
    expect(formatReading(-3.14159)).toBe('-3.142');
    expect(formatReading(1234567.00049)).toBe('1234567');
  });

  it('shows zero as 0 (also a tiny negative value) and no value as a dash', () => {
    expect(formatReading(0)).toBe('0');
    expect(formatReading(-0.0001)).toBe('0');
    expect(formatReading(null)).toBe('—');
    expect(formatReading(undefined)).toBe('—');
  });
});
