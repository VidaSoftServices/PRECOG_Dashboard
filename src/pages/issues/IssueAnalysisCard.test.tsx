import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { IssueAnalysisCard, type IssueAnalysis } from './IssueAnalysisCard';
import { setLanguage } from '@/lib/language';

const ANALYSIS: IssueAnalysis = {
  timeScale: 'Days',
  aggregationFunction: 'AVG',
  bucketStart: '2026-12-04T23:00:00Z',
  bucketEnd: '2026-12-05T23:00:00Z',
  bucketsInIssue: 3,
  value: 2.508,
  windowBuckets: 37,
  windowMean: 2.469,
  windowStdDev: 0.03,
  upperControlLimit2S: 2.529,
  upperControlLimit3S: 2.559,
  lowerControlLimit2S: 2.409,
  lowerControlLimit3S: 2.379,
  target: 3.8,
  tolerance: 0.19,
  deviationFromMean: 0.039,
  deviationPercent: 1.6,
  deviationSigmas: 1.3,
  distanceToTargetPercent: 34,
  problems: ['ControlLimit'],
  higherIsBetter: false,
};

const view = (analysis: IssueAnalysis) => render(<FluentProvider theme={webLightTheme}><IssueAnalysisCard analysis={analysis} levelLabel="1 day · Average" unit="g" /></FluentProvider>);

describe('IssueAnalysisCard', () => {
  it('shows the numbers the analysis used: value, recent average and deviation, the distance and the Target / Tolerance', () => {
    setLanguage('en');
    view(ANALYSIS);

    expect(screen.getByTestId('issue-analysis-value').textContent).toBe('2.508 g');
    expect(screen.getByTestId('issue-analysis-mean').textContent).toContain('2.469 ± 0.03 g');
    expect(screen.getByTestId('issue-analysis-mean').textContent).toContain('37 buckets');
    expect(screen.getByTestId('issue-analysis-deviation').textContent).toContain('+0.039 g');
    expect(screen.getByTestId('issue-analysis-deviation').textContent).toContain('+1.6 %');
    expect(screen.getByTestId('issue-analysis-target').textContent).toContain('3.8 g / 0.19 g');
    expect(screen.getByTestId('issue-analysis-target').textContent).toContain('34 % on the good side of the Target');
  });

  it('names the rule that found the problem, and says so when only the statistics did', () => {
    setLanguage('en');
    view(ANALYSIS);

    expect(screen.getByTestId('issue-analysis-rules').textContent).toContain('statistical control limits');
    expect(screen.getByTestId('issue-analysis-hint').textContent).toContain('raise its Tolerance');
  });

  it('has no statistics-only hint for a Target problem, and says how far beyond the Target it is', () => {
    setLanguage('en');
    view({ ...ANALYSIS, problems: ['Target', 'ControlLimit'], value: 30, distanceToTargetPercent: -50 });

    expect(screen.queryByTestId('issue-analysis-hint')).toBeNull();
    expect(screen.getByTestId('issue-analysis-rules').textContent).toContain('beyond the Target (critical alert)');
    expect(screen.getByTestId('issue-analysis-target').textContent).toContain('50 % beyond the Target');
  });

  it('is written in Hungarian when the language is Hungarian', () => {
    setLanguage('hu');
    view(ANALYSIS);

    expect(screen.getByText('Az Issue mögötti elemzés')).toBeTruthy();
    expect(screen.getByTestId('issue-analysis-target').textContent).toContain('a célérték jó oldalán');
    setLanguage('en');
  });
});
