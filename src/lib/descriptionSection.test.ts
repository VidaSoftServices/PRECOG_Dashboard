import { describe, it, expect } from 'vitest';
import { suspicionSection } from './descriptionSection';

const EN = [
  '## RMS indicators',
  '',
  'The RMS indicators follow the general intensity of the vibration.',
  '',
  '## Acceleration RMS Y (eq)',
  '',
  'The equivalent acceleration RMS of the 5 s window.',
  '',
  '### Can point to',
  '- rolling bearing damage or wear',
  '- cavitation',
  '',
  '### Evaluate together with',
  '- acceleration kurtosis on the same axis',
  '',
  '### Limitations',
  'A rise of the acceleration RMS alone does not distinguish the sources.',
].join('\r\n');

describe('suspicionSection', () => {
  it('takes the description from "Can point to" to its end (what to evaluate it with and the limitations come along)', () => {
    const section = suspicionSection(EN);
    expect(section.startsWith('### Can point to\n- rolling bearing damage or wear\n- cavitation')).toBe(true);
    expect(section).toContain('### Evaluate together with');
    expect(section.endsWith('does not distinguish the sources.')).toBe(true);
    expect(section).not.toContain('RMS indicators');
  });

  it('knows the Hungarian heading', () => {
    expect(suspicionSection('## Gyorsulás RMS Y (eq)\n\nSzöveg.\n\n### Mire utalhat\n- kavitáció\n')).toBe('### Mire utalhat\n- kavitáció');
  });

  it('stops at the next heading of a higher level', () => {
    expect(suspicionSection('### Can point to\n- wear\n\n## Another indicator\ntext')).toBe('### Can point to\n- wear');
  });

  it('returns a description without such a heading whole', () => {
    expect(suspicionSection('  Just a sentence about the indicator.\n')).toBe('Just a sentence about the indicator.');
  });
});
