import { Body1Strong, Card, Text, makeStyles, tokens } from '@fluentui/react-components';
import type { components } from '@/api/schema.generated';
import { useT } from '@/lib/language';
import { formatReading } from '@/lib/formatReading';
import { formatDateTime } from '@/lib/dateTime';

/** The numbers behind an Issue that an aggregation level raised (GET /api/Issue/{id} `analysis`, calculated when read): the last bucket evaluated again exactly as the level did. */
export type IssueAnalysis = components['schemas']['IssueAnalysisDto'];

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, padding: tokens.spacingHorizontalL },
  rows: { display: 'grid', gridTemplateColumns: 'minmax(140px, max-content) 1fr', columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalXS },
  label: { color: tokens.colorNeutralForeground3 },
  hint: { color: tokens.colorNeutralForeground3 },
});

const PERCENT = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${formatReading(Number(value.toFixed(1)))} %`);

export function IssueAnalysisCard({ analysis, levelLabel, unit }: { analysis: IssueAnalysis; levelLabel?: string; unit?: string }) {
  const styles = useStyles();
  const t = useT();
  const u = unit ? ` ${unit}` : '';
  const a = analysis;
  const problems = a.problems ?? [];
  const level = levelLabel || `${a.timeScale ?? ''} · ${a.aggregationFunction ?? ''}`;
  const onlyStatistics = problems.length === 1 && problems[0] === 'ControlLimit';
  const deviation = a.deviationFromMean ?? 0;
  const rule = (key: string) =>
    ({
      Target: t('The value is beyond the Target (critical alert)'),
      ControlLimit: t('The value is outside the statistical control limits of its recent values (warning)'),
      Trend: t('The values are getting steadily worse and are heading for the Target (trend)'),
      Stability: t('The values are unstable and the Target is at risk (stability)'),
    })[key] ?? key;
  const away = a.distanceToTargetPercent;

  return (
    <Card className={styles.card} data-testid="issue-analysis">
      <Body1Strong>{t('Analysis behind this Issue')}</Body1Strong>
      <Text size={200} className={styles.hint}>
        {t('The last bucket of the Issue ({0}), judged against the recent buckets of the same level, exactly as the analysis did.', level)}
      </Text>
      <div className={styles.rows}>
        <Text className={styles.label}>{t('Last bucket')}</Text>
        <Text>
          {formatDateTime(a.bucketStart)} → {formatDateTime(a.bucketEnd)}
          {(a.bucketsInIssue ?? 1) > 1 && ` · ${t('{0} buckets in this Issue', a.bucketsInIssue)}`}
        </Text>
        <Text className={styles.label}>{t('Value')}</Text>
        <Text weight="semibold" data-testid="issue-analysis-value">{formatReading(a.value)}{u}</Text>
        <Text className={styles.label}>{t('Recent average ± deviation')}</Text>
        <Text data-testid="issue-analysis-mean">
          {formatReading(a.windowMean)} ± {formatReading(a.windowStdDev)}{u}
          {a.windowBuckets != null && ` · ${t('{0} buckets', a.windowBuckets)}`}
        </Text>
        <Text className={styles.label}>{t('Distance from the average')}</Text>
        <Text data-testid="issue-analysis-deviation">
          {deviation > 0 ? '+' : ''}{formatReading(deviation)}{u}
          {` (${PERCENT(a.deviationPercent)}${a.deviationSigmas != null ? `, ${a.deviationSigmas > 0 ? '+' : ''}${formatReading(Number(a.deviationSigmas.toFixed(1)))} σ` : ''})`}
        </Text>
        <Text className={styles.label}>{t('Control limits (2σ / 3σ)')}</Text>
        <Text>
          {formatReading(a.lowerControlLimit2S)} … {formatReading(a.upperControlLimit2S)} / {formatReading(a.lowerControlLimit3S)} … {formatReading(a.upperControlLimit3S)}{u}
        </Text>
        <Text className={styles.label}>{t('Target / Tolerance')}</Text>
        <Text data-testid="issue-analysis-target">
          {formatReading(a.target)}{u} / {formatReading(a.tolerance)}{u}
          {away != null && ` · ${away >= 0 ? t('{0} % on the good side of the Target', formatReading(Number(away.toFixed(1)))) : t('{0} % beyond the Target', formatReading(Number((-away).toFixed(1))))}`}
        </Text>
        <Text className={styles.label}>{t('Rules that found a problem')}</Text>
        <div data-testid="issue-analysis-rules">{problems.length === 0 ? <Text>—</Text> : problems.map((p) => <Text key={p} block>{rule(p)}</Text>)}</div>
      </div>
      {onlyStatistics && (
        <Text size={200} className={styles.hint} data-testid="issue-analysis-hint">
          {t('Only the statistics raised this alert: the value is far from its recent average, but not near the Target. If a deviation like this is normal for this indicator, raise its Tolerance.')}
        </Text>
      )}
    </Card>
  );
}
