import { Badge, Body1Strong, Card, MessageBar, MessageBarBody, Text, makeStyles, tokens } from '@fluentui/react-components';
import { ErrorState } from '@/components/states/ErrorState';
import { EmptyState } from '@/components/states/EmptyState';
import { LoadingState } from '@/components/states/LoadingState';
import { useAuth } from '@/auth/AuthContext';
import { useServers, type ServerDto } from '@/api/hooks/servers';
import { ReplicationSection } from './ReplicationSection';
import { SERVER_ROLE_LABEL, roleOf, serverUrl, translateServerError } from '@/lib/serverForm';
import { useT } from '@/lib/language';

const useStyles = makeStyles({
  card: { padding: tokens.spacingVerticalM, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, marginBottom: tokens.spacingVerticalM },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** A refusal of the API shown next to the control that caused it, translated (it is a save error, not a failed load). */
export function ServerErrorBar({ error }: { error: unknown }) {
  const t = useT();
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <MessageBar intent="error">
      <MessageBarBody>{translateServerError(message, t)}</MessageBarBody>
    </MessageBar>
  );
}

/** The badges every view of a server shows: what it is for, whether it is the one answering, whether it is in use. */
export function ServerBadges({ server }: { server: ServerDto }) {
  const t = useT();
  const role = roleOf(server.role);
  return (
    <>
      <Badge appearance="tint" color={role === 'Master' ? 'brand' : 'informative'}>{t(SERVER_ROLE_LABEL[role])}</Badge>
      {server.isThisServer && <Badge appearance="outline" color="brand">{t('This server')}</Badge>}
      {!server.enabled && <Badge appearance="tint" color="warning">{t('Disabled')}</Badge>}
    </>
  );
}

/** One server that serves the Company, as the Company's own people see it: nothing can be changed here. */
function ServerCard({ server }: { server: ServerDto }) {
  const t = useT();
  const styles = useStyles();
  const { isAdmin } = useAuth();
  const hasRange = server.deviceIdFrom != null && server.deviceIdTo != null;

  return (
    <Card className={styles.card}>
      <div className={styles.head}>
        <Body1Strong>{server.name}</Body1Strong>
        <ServerBadges server={server} />
      </div>
      <Text>{serverUrl({ address: server.address ?? '', port: server.port, useTls: server.useTls ?? true })}</Text>
      <Text size={200} className={styles.muted}>
        {hasRange ? t('Device ids {0} to {1}', server.deviceIdFrom!, server.deviceIdTo!) : t('No reserved Device id range')}
        {' · '}
        {t('{0} Device(s)', server.deviceCount ?? 0)}
      </Text>
      {server.notes && <Text size={200}>{server.notes}</Text>}
      <ReplicationSection server={server} canCheck={isAdmin} />
    </Card>
  );
}

/**
 * The PRECOG servers that serve the Company, read-only: a Company Admin (or Reader) sees where the Company's Devices can live and which Device ids each server
 * hands out, but cannot add, change or remove a server - only the platform administrator (VSSSysAdmin) does, on its own Servers page.
 */
export function ServersTab() {
  const t = useT();
  const styles = useStyles();
  const servers = useServers();

  return (
    <>
      <Text size={200} className={styles.muted} block style={{ marginBottom: tokens.spacingVerticalM }}>
        {t('The servers of your Company. They are registered by the platform administrator; each Device says on its own page which server it lives on.')}
      </Text>
      {servers.isLoading && <LoadingState label="" />}
      {servers.isError && <ErrorState error={servers.error} />}
      {servers.data && servers.data.length === 0 && <EmptyState title={t('No servers registered yet')} />}
      {servers.data?.map((server) => <ServerCard key={server.id} server={server} />)}
    </>
  );
}
