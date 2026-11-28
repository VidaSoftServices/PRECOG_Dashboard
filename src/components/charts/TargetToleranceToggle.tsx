import { ToggleButton } from '@fluentui/react-components';
import { Eye20Regular, EyeOff20Regular } from '@fluentui/react-icons';
import { useT } from '@/lib/language';

/**
 * The one-button switch that hides or shows the Target and Tolerance lines of a chart: on the Smart Analytics toolbar and at the top right of every large chart
 * window (Live Monitoring, Smart Analytics, the Issue). It is a plain button (a Tab stop; Enter / Space press it): the arrow keys do nothing to it, so Up / Down keep
 * moving between the Sensors of a large window and Left / Right stay free.
 */
export function TargetToleranceToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const t = useT();
  return (
    <ToggleButton
      size="small"
      checked={checked}
      icon={checked ? <Eye20Regular /> : <EyeOff20Regular />}
      onClick={() => onChange(!checked)}
      title={checked ? t('Hide the Target and Tolerance lines') : t('Show the Target and Tolerance lines')}
    >
      {t('Target and tolerance')}
    </ToggleButton>
  );
}
