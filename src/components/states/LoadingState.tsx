import { Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { useT } from '@/lib/language';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingVerticalXXL,
    color: tokens.colorNeutralForeground3,
  },
});

/** `label` is an English key (translated here); a text that is already translated is shown as it is. */
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  const styles = useStyles();
  const t = useT();
  return (
    <div className={styles.root} role="status">
      <Spinner size="medium" label={t(label)} />
    </div>
  );
}
