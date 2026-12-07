import { useState } from 'react';
import { Badge, Body1Strong, Button, Card, Field, Input, MessageBar, MessageBarBody, MessageBarTitle, Switch, Text, makeStyles, tokens } from '@fluentui/react-components';
import { ArrowSwap16Regular } from '@fluentui/react-icons';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/states/ErrorState';
import { useAppToast } from '@/components/ToastProvider';
import { useHandOverMaster, useInstallation, useUpdateInstallation, type FailoverPeerDto, type InstallationDto, type PlatformServerDto } from '@/api/hooks/servers';
import { ServerErrorBar } from '@/pages/admin/ServersTab';
import { formatDateTime } from '@/lib/dateTime';
import { useT } from '@/lib/language';
import { FAILOVER_MAX_SECONDS, FAILOVER_MIN_SECONDS, SERVER_ROLE_LABEL, isValidFailoverLimit, roleOf, translateServerError } from '@/lib/serverForm';

const useStyles = makeStyles({
  card: { padding: tokens.spacingVerticalM, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, marginBottom: tokens.spacingVerticalM },
  row: { display: 'flex', alignItems: 'end', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  grow: { flex: '1 1 auto' },
  muted: { color: tokens.colorNeutralForeground3 },
  narrow: { width: '170px' },
  fill: { minWidth: 0, width: '100%' },
});

/** The switch of the automatic takeover and its time limit. Mounted once the settings are known, so the fields start from the saved values. */
function Settings({ installation }: { installation: InstallationDto }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const save = useUpdateInstallation();
  const [auto, setAuto] = useState(installation.autoFailover ?? true);
  const [seconds, setSeconds] = useState(String(installation.failoverAfterSeconds ?? 60));
  const valid = isValidFailoverLimit(seconds);
  const changed = auto !== (installation.autoFailover ?? true) || seconds.trim() !== String(installation.failoverAfterSeconds ?? 60);

  return (
    <>
      <div className={styles.row}>
        <Field label={t('Automatic takeover')}>
          <Switch checked={auto} label={auto ? t('On: the standby takes over by itself') : t('Off: only a person changes the master')} onChange={(_, d) => setAuto(d.checked)} />
        </Field>
        <Field
          className={styles.narrow}
          label={t('Take over after (seconds)')}
          validationMessage={valid ? undefined : t('The time limit must be between {0} and {1} seconds.', FAILOVER_MIN_SECONDS, FAILOVER_MAX_SECONDS)}
          validationState={valid ? 'none' : 'error'}
        >
          <Input className={styles.fill} value={seconds} inputMode="numeric" onChange={(_, d) => setSeconds(d.value)} />
        </Field>
        <Button
          appearance="primary"
          disabled={!valid || !changed || save.isPending}
          onClick={() => save.mutate({ autoFailover: auto, failoverAfterSeconds: Number(seconds) }, { onSuccess: () => toast.success(t('Takeover settings saved')) })}
        >
          {save.isPending ? t('Saving…') : t('Save settings')}
        </Button>
      </div>
      <Text size={200} className={styles.muted}>
        {t('When the master does not answer its standby for this long, the standby makes itself the master and takes the companies and Devices of the old one. Switched off, the master changes only by Hand over, or by Server__ForceMaster in the .env file of the standby.')}
      </Text>
      {save.isError && <ServerErrorBar error={save.error} />}
    </>
  );
}

/** What this server last learned about one other server of its pair. */
function Peer({ peer, thisIsMaster }: { peer: FailoverPeerDto; thisIsMaster: boolean }) {
  const t = useT();
  const styles = useStyles();
  const role = peer.role ? t(SERVER_ROLE_LABEL[roleOf(peer.role)]) : '';
  // a standby whose database does not follow the master would take over with other data
  const notFollowing = thisIsMaster && peer.reachable === true && roleOf(peer.role) === 'Standby' && peer.databaseReadOnly === false;

  return (
    <div>
      <div className={styles.head}>
        <Text weight="semibold">{peer.name}</Text>
        {peer.reachable == null ? (
          <Badge appearance="tint" color="informative">{t('Not checked yet')}</Badge>
        ) : peer.reachable ? (
          <Badge appearance="tint" color="success">{t('Answers')}</Badge>
        ) : (
          <Badge appearance="tint" color="danger">{t('Does not answer')}</Badge>
        )}
        {peer.stoodDown && <Badge appearance="tint" color="warning">{t('Stood down')}</Badge>}
        <Text size={200} className={styles.muted}>
          {peer.reachable
            ? t('{0}, takeover counter {1}', role, peer.generation ?? 0)
            : peer.lastSeenAt
              ? t('Last answered {0}', formatDateTime(peer.lastSeenAt))
              : peer.reachable === false
                ? t('It has not answered since this server started.')
                : ''}
        </Text>
      </div>
      {peer.reachable === false && peer.error && <Text size={200}>{translateServerError(peer.error, t)}</Text>}
      {notFollowing && (
        <Text size={200} style={{ color: tokens.colorPaletteDarkOrangeForeground1 }}>
          {t('Its database is not a copy that follows the master: after a takeover it would serve from its own, different data. Set its database up as a replica of the master.')}
        </Text>
      )}
    </div>
  );
}

/**
 * The takeover of the master role by a standby (S13), on the platform administrator's Servers page. Shown only in an installation that has a standby (or had a
 * takeover): the counter, the automatic takeover's switch and time limit, what this server knows of the other one, and "Hand over" on the master.
 */
export function TakeoverSection({ servers }: { servers: PlatformServerDto[] }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const hasStandby = servers.some((s) => roleOf(s.role) === 'Standby');
  const installation = useInstallation(hasStandby);
  const handOver = useHandOverMaster();
  const [target, setTarget] = useState<PlatformServerDto | null>(null);

  if (!hasStandby) return null;
  const data = installation.data;
  const thisIsMaster = data?.thisServerRole === 'Master' && !data.thisServerStoodDown;
  const master = servers.find((s) => roleOf(s.role) === 'Master');
  const standbys = master ? servers.filter((s) => roleOf(s.role) === 'Standby' && s.standbyOfServerId === master.id) : [];

  return (
    <Card className={styles.card} aria-label={t('Takeover of the master role')}>
      <div className={styles.head}>
        <Body1Strong>{t('Takeover of the master role')}</Body1Strong>
        {data && <Badge appearance="tint" color="informative">{t('Takeover counter: {0}', data.generation ?? 0)}</Badge>}
      </div>
      {installation.isError && <ErrorState error={installation.error} onRetry={() => installation.refetch()} />}
      {data?.thisServerStoodDown && (
        <MessageBar intent="error">
          <MessageBarBody>
            <MessageBarTitle>{t('This server no longer accepts Devices')}</MessageBarTitle>
            {translateServerError(data.stoodDownReason ?? 'Another server took the master role over.', t)}
          </MessageBarBody>
        </MessageBar>
      )}
      {data?.thisServerRole === 'Standby' && (
        <MessageBar intent="info">
          <MessageBarBody>{t('You are on the standby: it accepts no Devices and its data cannot be changed until it takes the master role over.')}</MessageBarBody>
        </MessageBar>
      )}
      {data && data.thisServerId == null && (
        <MessageBar intent="warning">
          <MessageBarBody>{t('This server does not know which entry it is (Server__Id in its .env file), so it neither watches nor is watched: no takeover can happen.')}</MessageBarBody>
        </MessageBar>
      )}
      {data?.lastTakeoverAt && (
        <Text size={200}>
          {t('Last takeover: {0}', formatDateTime(data.lastTakeoverAt))}
          {data.lastTakeoverReason ? ` - ${translateServerError(data.lastTakeoverReason, t)}` : ''}
        </Text>
      )}
      {data && <Settings key={`${data.autoFailover}-${data.failoverAfterSeconds}`} installation={data} />}
      {(data?.peers ?? []).map((peer) => (
        <Peer key={peer.serverId} peer={peer} thisIsMaster={thisIsMaster} />
      ))}
      {thisIsMaster &&
        standbys.map((standby) => (
          <div key={standby.id} className={styles.head}>
            <Button size="small" icon={<ArrowSwap16Regular />} disabled={handOver.isPending} onClick={() => setTarget(standby)}>
              {handOver.isPending ? t('Handing over…') : t('Hand over to {0}', standby.name ?? '')}
            </Button>
            <Text size={200} className={styles.muted}>
              {t('For planned work on the master: the standby becomes the master now.')}
            </Text>
          </div>
        ))}
      {handOver.isError && <ServerErrorBar error={handOver.error} />}
      <ConfirmDialog
        open={target != null}
        title={t('Hand the master role over')}
        confirmLabel={t('Hand over')}
        intent="destructive"
        busy={handOver.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() =>
          handOver.mutate(target?.id ?? 0, {
            onSuccess: () => toast.success(t('{0} is the master now', target?.name ?? '')),
            onSettled: () => setTarget(null),
          })
        }
      >
        {t(
          'This server stops accepting Devices at once, and {0} becomes the master with the companies and Devices of this one. The Devices keep their records and send them again to the new master. This server stays out of service until it is set up again as the standby of {0}. If {0} cannot be reached, nothing changes.',
          target?.name ?? '',
        )}
      </ConfirmDialog>
    </Card>
  );
}
