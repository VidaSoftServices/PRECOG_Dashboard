import { useState } from 'react';
import { Badge, Button, MessageBar, MessageBarBody, Text, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowSync16Regular } from '@fluentui/react-icons';
import { useAppToast } from '@/components/ToastProvider';
import { baseUrlOfServer, useReplicaStatus, useSyncReplicaNow, type ServerDto } from '@/api/hooks/servers';
import { isBlockedByMixedContent } from '@/api/deviceRouting';
import { formatDateTime, formatRelative } from '@/lib/dateTime';
import { useT } from '@/lib/language';
import { translateServerError } from '@/lib/serverForm';

const useStyles = makeStyles({
  box: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalS,
    marginTop: tokens.spacingVerticalXS,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
});

function ErrorBar({ error }: { error: unknown }) {
  const t = useT();
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <MessageBar intent="error">
      <MessageBarBody>{translateServerError(message, t)}</MessageBarBody>
    </MessageBar>
  );
}

/** What the replica itself reports, asked of the replica directly, plus the "Sync now" button. */
function ReplicaCheck({ server }: { server: ServerDto }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const [asked, setAsked] = useState(false);
  const blocked = isBlockedByMixedContent(baseUrlOfServer(server));
  const status = useReplicaStatus(server, asked && !blocked);
  const sync = useSyncReplicaNow(server);
  const data = status.data;

  if (blocked)
    return <Text size={200} className={styles.muted}>{t('The browser cannot reach this server from an https page because it is not secure (http).')}</Text>;

  return (
    <>
      <div className={styles.row}>
        <Button size="small" icon={<ArrowSync16Regular />} disabled={status.isFetching} onClick={() => (asked ? void status.refetch() : setAsked(true))}>
          {t('Check replica')}
        </Button>
        {data && data.role === 'Replica' && (
          <Button
            size="small"
            appearance="primary"
            icon={<ArrowSync16Regular />}
            disabled={sync.isPending}
            onClick={() => sync.mutate(undefined, { onSuccess: (s) => (s.lastError ? undefined : toast.success(t('The replica is synchronized'))) })}
          >
            {sync.isPending ? t('Synchronizing…') : t('Sync now')}
          </Button>
        )}
      </div>
      {status.isError && <ErrorBar error={status.error} />}
      {sync.isError && <ErrorBar error={sync.error} />}
      {data && data.role !== 'Replica' && (
        <Text size={200} className={styles.muted}>{t('This server answers as a master, not as a replica (Server__Role is not Replica).')}</Text>
      )}
      {data && data.role === 'Replica' && (
        <>
          <Text size={200}>
            {data.configured ? t('Last successful pull: {0}', data.lastSuccessAt ? `${formatRelative(data.lastSuccessAt)} (${formatDateTime(data.lastSuccessAt)})` : t('never')) : t('Not configured: the master address, the key and the server id are all needed in its .env file.')}
          </Text>
          {(data.pendingDeviceDeletions ?? 0) > 0 && (
            <Text size={200} className={styles.muted}>{t('{0} Device deletion(s) not yet told to the master', data.pendingDeviceDeletions!)}</Text>
          )}
          {data.lastError && <MessageBar intent="error"><MessageBarBody>{data.lastError}</MessageBarBody></MessageBar>}
        </>
      )}
    </>
  );
}

/**
 * The replication of one server that pulls from the master: whether it has a key, what the master saw of its last pull, and (for `canCheck`) what the server itself
 * reports, with a "Sync now". Not shown for the entry that answers (it does not pull from itself) nor for the master. The key itself is made on the platform
 * administrator's Servers page (`ServerKeySection`).
 */
export function ReplicationSection({ server, canCheck }: { server: ServerDto; canCheck: boolean }) {
  const t = useT();
  const styles = useStyles();

  if (server.isThisServer || server.role === 'Master') return null;

  return (
    <div className={styles.box}>
      <div className={styles.row}>
        <ArrowSync16Regular />
        <Text weight="semibold">{t('Replication')}</Text>
        {server.hasKey && server.replicationLastPullAt && (
          <Badge appearance="tint" color={server.replicationInSync ? 'success' : 'warning'}>
            {server.replicationInSync ? t('Up to date') : t('Behind')}
          </Badge>
        )}
      </div>
      <Text size={200} className={styles.muted}>
        {!server.hasKey
          ? t('Without a key this server cannot pull users, roles and Devices from the master.')
          : server.replicationLastPullAt
            ? t('Last pull seen by the master: {0}', formatRelative(server.replicationLastPullAt))
            : t('The master has not seen a pull from this server since it started.')}
      </Text>
      {server.replicationLastError && (
        <MessageBar intent="error"><MessageBarBody>{server.replicationLastError}</MessageBarBody></MessageBar>
      )}
      {canCheck && server.enabled && <ReplicaCheck server={server} />}
    </div>
  );
}
