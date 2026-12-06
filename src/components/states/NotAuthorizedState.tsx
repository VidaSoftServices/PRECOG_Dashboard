import { LockClosed24Regular } from '@fluentui/react-icons';
import { EmptyState } from './EmptyState';
import { useT } from '@/lib/language';

interface NotAuthorizedStateProps {
  /** An English key, translated here; e.g. "This section" - kept vague enough that a Reader can't infer existence of something they weren't granted (matches the API's own 404-not-403 pattern for Reader Device access). */
  subject?: string;
}

export function NotAuthorizedState({ subject = 'This' }: NotAuthorizedStateProps) {
  const t = useT();
  return (
    <EmptyState
      icon={<LockClosed24Regular />}
      title={t('{0} isn\'t available to you', t(subject))}
      description={t('You may not have been granted access, or it may not exist. Contact an Admin if you believe this is a mistake.')}
    />
  );
}
