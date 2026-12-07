import { useState } from 'react';
import {
  Badge,
  Body1Strong,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  MessageBarTitle,
  Select,
  Switch,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { AddCircle24Regular, Copy24Regular, Delete16Regular, Edit16Regular, Key16Regular, PlugConnected16Regular } from '@fluentui/react-icons';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { useAppToast } from '@/components/ToastProvider';
import { getHomeBaseUrl } from '@/api/deviceRouting';
import { usePlatformCompanies, type PlatformCompany } from '@/api/hooks/platform';
import {
  useCreatePlatformServer,
  useCreateServerKey,
  useDeletePlatformServer,
  usePlatformServers,
  useRemoveServerCompany,
  useRevokeServerKey,
  useSaveServerCompany,
  useTestServer,
  useUpdatePlatformServer,
  type PlatformServerDto,
  type SaveServerRequest,
  type ServerCompanyDto,
  type ServerTestResultDto,
} from '@/api/hooks/servers';
import { ReplicationSection } from '@/pages/admin/ReplicationSection';
import { ServerBadges, ServerErrorBar } from '@/pages/admin/ServersTab';
import { TakeoverSection } from '@/pages/platform/TakeoverSection';
import { formatDateTime } from '@/lib/dateTime';
import { useT } from '@/lib/language';
import {
  SERVER_ROLES,
  SERVER_ROLE_LABEL,
  checkDeviceIdRange,
  checkServerForm,
  roleOf,
  serverEnvLines,
  serverUrl,
  translateServerError,
  type DeviceIdRangeValues,
  type ServerFormValues,
  type ServerRole,
} from '@/lib/serverForm';

const useStyles = makeStyles({
  card: { padding: tokens.spacingVerticalM, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, marginBottom: tokens.spacingVerticalM },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  grow: { flex: '1 1 auto' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacingHorizontalM },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', alignItems: 'end' },
  muted: { color: tokens.colorNeutralForeground3 },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalS,
    marginTop: tokens.spacingVerticalXS,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  companyRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  narrow: { width: '150px' },
  // Fluent's Input has a minimum width of its own: without this it grows out of a narrow Field and covers the next control
  fill: { minWidth: 0, width: '100%' },
  snippet: { fontFamily: 'monospace', width: '100%' },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalL },
});

// ---------------------------------------------------------------- the server's own settings

const EMPTY: ServerFormValues = { name: '', address: '', port: '', useTls: true, enabled: true, role: 'DataServer', standbyOfServerId: '', linkAddress: '', notes: '' };

const toForm = (s: PlatformServerDto): ServerFormValues => ({
  name: s.name ?? '',
  address: s.address ?? '',
  port: s.port == null ? '' : String(s.port),
  useTls: s.useTls ?? true,
  enabled: s.enabled ?? true,
  role: roleOf(s.role),
  standbyOfServerId: s.standbyOfServerId == null ? '' : String(s.standbyOfServerId),
  linkAddress: s.linkAddress ?? '',
  notes: s.notes ?? '',
});

const toRequest = (f: ServerFormValues): SaveServerRequest => ({
  name: f.name.trim(),
  address: f.address.trim(),
  port: f.port.trim() === '' ? null : Number(f.port),
  useTls: f.useTls,
  enabled: f.enabled,
  role: f.role,
  standbyOfServerId: f.role === 'Standby' && f.standbyOfServerId !== '' ? Number(f.standbyOfServerId) : null,
  linkAddress: f.linkAddress.trim() === '' ? null : f.linkAddress.trim(),
  notes: f.notes.trim() === '' ? null : f.notes.trim(),
});

const ROLE_HINT: Record<ServerRole, string> = {
  Master: 'The one server where companies, people, Devices and their credentials are created and changed. An installation has one.',
  DataServer: 'Holds the Devices assigned to it and their data, and a copy of the people and Devices it needs from the master.',
  Standby: 'A complete copy of the master that takes its place when the master stops answering. Its database must be set up as a copy that follows the master.',
};

function ServerEditor({ initial, serverId, servers, onDone }: { initial: ServerFormValues; serverId: number | null; servers: PlatformServerDto[]; onDone: () => void }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const create = useCreatePlatformServer();
  const update = useUpdatePlatformServer();
  const [form, setForm] = useState<ServerFormValues>(initial);
  const [submitted, setSubmitted] = useState(false);
  const problems = checkServerForm(form);
  const mutation = serverId == null ? create : update;
  const set = (patch: Partial<ServerFormValues>) => setForm((f) => ({ ...f, ...patch }));
  const shown = (key: keyof ServerFormValues) => (submitted ? problems[key] : undefined);
  // a standby is the copy of another server that is not itself a standby
  const copyable = servers.filter((s) => s.id !== serverId && roleOf(s.role) !== 'Standby');

  const save = async () => {
    setSubmitted(true);
    if (Object.keys(problems).length > 0) return;
    if (serverId == null) await create.mutateAsync(toRequest(form));
    else await update.mutateAsync({ serverId, body: toRequest(form) });
    toast.success(serverId == null ? t('Server added') : t('Server updated'));
    onDone();
  };

  return (
    <Card className={styles.card} aria-label={serverId == null ? t('Add a server') : t('Edit server')}>
      <Body1Strong>{serverId == null ? t('Add a server') : t('Edit server')}</Body1Strong>
      <div className={styles.grid}>
        <Field label={t('Name')} required validationMessage={shown('name') ? t(shown('name')!) : undefined} validationState={shown('name') ? 'error' : 'none'}>
          <Input value={form.name} maxLength={200} onChange={(_, d) => set({ name: d.value })} />
        </Field>
        <Field
          label={t('Address')}
          required
          hint={t('Host name, DNS name or IP address - without https://, port or path.')}
          validationMessage={shown('address') ? t(shown('address')!) : undefined}
          validationState={shown('address') ? 'error' : 'none'}
        >
          <Input value={form.address} maxLength={255} onChange={(_, d) => set({ address: d.value })} />
        </Field>
        <Field label={t('Port')} validationMessage={shown('port') ? t(shown('port')!) : undefined} validationState={shown('port') ? 'error' : 'none'}>
          <Input value={form.port} inputMode="numeric" onChange={(_, d) => set({ port: d.value })} />
        </Field>
      </div>
      <div className={styles.grid}>
        <Field label={t('Role')} hint={t(ROLE_HINT[form.role])}>
          <Select value={form.role} onChange={(_, d) => set({ role: roleOf(d.value), standbyOfServerId: d.value === 'Standby' ? form.standbyOfServerId : '' })}>
            {SERVER_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(SERVER_ROLE_LABEL[role])}
              </option>
            ))}
          </Select>
        </Field>
        {form.role === 'Standby' && (
          <Field
            label={t('Standby of')}
            required
            validationMessage={shown('standbyOfServerId') ? t(shown('standbyOfServerId')!) : undefined}
            validationState={shown('standbyOfServerId') ? 'error' : 'none'}
          >
            <Select value={form.standbyOfServerId} onChange={(_, d) => set({ standbyOfServerId: d.value })}>
              <option value="">{t('Choose a server')}</option>
              {copyable.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t('Connection')}>
          <Switch checked={form.useTls} label={form.useTls ? t('Secure (https)') : t('Not secure (http)')} onChange={(_, d) => set({ useTls: d.checked })} />
        </Field>
        <Field label={t('Status')}>
          <Switch checked={form.enabled} label={form.enabled ? t('Enabled') : t('Disabled')} onChange={(_, d) => set({ enabled: d.checked })} />
        </Field>
      </div>
      <Field
        label={t('Server-to-server address')}
        hint={t('Optional. The whole address the other servers of the installation call this one on, for example http://10.0.0.5:5065. Needed when two servers answer on the same public name; empty = the address above.')}
        validationMessage={shown('linkAddress') ? t(shown('linkAddress')!) : undefined}
        validationState={shown('linkAddress') ? 'error' : 'none'}
      >
        <Input value={form.linkAddress} maxLength={300} onChange={(_, d) => set({ linkAddress: d.value })} />
      </Field>
      <Field label={t('Notes')} validationMessage={shown('notes') ? t(shown('notes')!) : undefined} validationState={shown('notes') ? 'error' : 'none'}>
        <Textarea value={form.notes} rows={2} onChange={(_, d) => set({ notes: d.value })} />
      </Field>
      {mutation.isError && <ServerErrorBar error={mutation.error} />}
      <div className={styles.actions}>
        <Button appearance="primary" disabled={mutation.isPending} onClick={() => void save().catch(() => undefined)}>
          {mutation.isPending ? t('Saving…') : t('Save')}
        </Button>
        <Button appearance="secondary" disabled={mutation.isPending} onClick={onDone}>
          {t('Cancel')}
        </Button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- the Companies a server serves

const rangeOf = (c: ServerCompanyDto): DeviceIdRangeValues => ({
  deviceIdFrom: c.deviceIdFrom == null ? '' : String(c.deviceIdFrom),
  deviceIdTo: c.deviceIdTo == null ? '' : String(c.deviceIdTo),
});

const numberOrNull = (text: string) => (text.trim() === '' ? null : Number(text));

/** The two ends of a Device id range, with the problems shown under them once `show` is set. */
function RangeFields({ range, onChange, show }: { range: DeviceIdRangeValues; onChange: (next: DeviceIdRangeValues) => void; show: boolean }) {
  const t = useT();
  const styles = useStyles();
  const problems = show ? checkDeviceIdRange(range) : {};
  return (
    <>
      <Field
        className={styles.narrow}
        label={t('First Device id')}
        validationMessage={problems.deviceIdFrom ? t(problems.deviceIdFrom) : undefined}
        validationState={problems.deviceIdFrom ? 'error' : 'none'}
      >
        <Input className={styles.fill} value={range.deviceIdFrom} inputMode="numeric" onChange={(_, d) => onChange({ ...range, deviceIdFrom: d.value })} />
      </Field>
      <Field
        className={styles.narrow}
        label={t('Last Device id')}
        validationMessage={problems.deviceIdTo ? t(problems.deviceIdTo) : undefined}
        validationState={problems.deviceIdTo ? 'error' : 'none'}
      >
        <Input className={styles.fill} value={range.deviceIdTo} inputMode="numeric" onChange={(_, d) => onChange({ ...range, deviceIdTo: d.value })} />
      </Field>
    </>
  );
}

function CompaniesSection({ server, companies }: { server: PlatformServerDto; companies: PlatformCompany[] }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const save = useSaveServerCompany();
  const remove = useRemoveServerCompany();
  const serverId = server.id ?? 0;
  const served = server.companies ?? [];
  const free = companies.filter((c) => !served.some((s) => s.companyId === c.id));

  /** The Company whose range is being edited, or 'new' while one is being added. */
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [range, setRange] = useState<DeviceIdRangeValues>({ deviceIdFrom: '', deviceIdTo: '' });
  const [newCompanyId, setNewCompanyId] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [removing, setRemoving] = useState<ServerCompanyDto | null>(null);

  const open = (target: number | 'new', initial: DeviceIdRangeValues) => {
    save.reset();
    setEditing(target);
    setRange(initial);
    setNewCompanyId('');
    setSubmitted(false);
  };
  const close = () => setEditing(null);

  const submit = (companyId: number | null, added: boolean) => {
    setSubmitted(true);
    if (companyId == null || Object.keys(checkDeviceIdRange(range)).length > 0) return;
    save.mutate(
      { serverId, companyId, deviceIdFrom: numberOrNull(range.deviceIdFrom), deviceIdTo: numberOrNull(range.deviceIdTo) },
      {
        onSuccess: () => {
          toast.success(added ? t('Company added to the server') : t('Device id range saved'));
          close();
        },
      },
    );
  };

  if (roleOf(server.role) === 'Standby')
    return (
      <div className={styles.section}>
        <Text weight="semibold">{t('Companies on this server')}</Text>
        <Text size={200} className={styles.muted}>
          {t('A standby serves what its server serves: companies are added to the server it is the copy of.')}
        </Text>
      </div>
    );

  return (
    <div className={styles.section}>
      <Text weight="semibold">{t('Companies on this server')}</Text>
      {served.length === 0 && editing !== 'new' && (
        <Text size={200} className={styles.muted}>
          {t('This server serves no company yet. Add the companies whose Devices live on it.')}
        </Text>
      )}
      {served.map((company) => {
        const companyId = company.companyId ?? 0;
        const hasRange = company.deviceIdFrom != null && company.deviceIdTo != null;
        const devices = company.deviceCount ?? 0;
        if (editing === companyId)
          return (
            <div key={companyId} className={styles.actions}>
              <Text weight="semibold">{company.companyName}</Text>
              <RangeFields range={range} onChange={setRange} show={submitted} />
              <Button appearance="primary" size="small" disabled={save.isPending} onClick={() => submit(companyId, false)}>
                {t('Save')}
              </Button>
              <Button size="small" disabled={save.isPending} onClick={close}>
                {t('Cancel')}
              </Button>
            </div>
          );
        return (
          <div key={companyId} className={styles.companyRow}>
            <Text weight="semibold">{company.companyName}</Text>
            <Text size={200} className={styles.muted}>
              {hasRange ? t('Device ids {0} to {1}', company.deviceIdFrom!, company.deviceIdTo!) : t('No reserved Device id range')}
              {' · '}
              {t('{0} Device(s)', devices)}
            </Text>
            <span className={styles.grow} />
            <Button size="small" icon={<Edit16Regular />} aria-label={t('Change the Device ids of {0}', company.companyName ?? '')} onClick={() => open(companyId, rangeOf(company))}>
              {t('Device ids')}
            </Button>
            <Button
              size="small"
              icon={<Delete16Regular />}
              aria-label={t('Take {0} off this server', company.companyName ?? '')}
              disabled={devices > 0 || remove.isPending}
              title={devices > 0 ? t('Its Devices are still on this server - move them to another server first.') : undefined}
              onClick={() => setRemoving(company)}
            >
              {t('Remove')}
            </Button>
          </div>
        );
      })}
      {editing === 'new' ? (
        <div className={styles.actions}>
          <Field label={t('Company')} validationMessage={submitted && newCompanyId === '' ? t('Choose a company.') : undefined} validationState={submitted && newCompanyId === '' ? 'error' : 'none'}>
            <Select value={newCompanyId} onChange={(_, d) => setNewCompanyId(d.value)}>
              <option value="">{t('Choose a company')}</option>
              {free.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <RangeFields range={range} onChange={setRange} show={submitted} />
          <Button appearance="primary" size="small" disabled={save.isPending} onClick={() => submit(newCompanyId === '' ? null : Number(newCompanyId), true)}>
            {t('Add')}
          </Button>
          <Button size="small" disabled={save.isPending} onClick={close}>
            {t('Cancel')}
          </Button>
        </div>
      ) : (
        <div>
          <Button size="small" icon={<AddCircle24Regular />} disabled={free.length === 0} onClick={() => open('new', { deviceIdFrom: '', deviceIdTo: '' })}>
            {t('Add a company')}
          </Button>
        </div>
      )}
      {editing != null && (
        <Text size={200} className={styles.muted}>
          {t('Optional: the Device ids of this company only this server hands out (both ends, 1 to 32767). The ranges of one company never overlap between servers.')}
        </Text>
      )}
      {save.isError && <ServerErrorBar error={save.error} />}
      {remove.isError && <ServerErrorBar error={remove.error} />}
      <ConfirmDialog
        open={removing != null}
        title={t('Take the company off this server')}
        confirmLabel={t('Remove')}
        intent="destructive"
        busy={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          remove.mutate(
            { serverId, companyId: removing?.companyId ?? 0 },
            {
              onSuccess: () => {
                setRemoving(null);
                toast.success(t('Company taken off the server'));
              },
              onError: () => setRemoving(null),
            },
          )
        }
      >
        {t('The server {0} will no longer serve {1}. The company itself and its data are not touched.', server.name ?? '', removing?.companyName ?? '')}
      </ConfirmDialog>
    </div>
  );
}

// ---------------------------------------------------------------- the server's key

/** What the answering server found about the key in its OWN .env file (only for the entry it is). */
const OWN_KEY_TEXT: Record<string, { text: string; intent: 'success' | 'warning' }> = {
  Matches: { text: "The key in this server's .env file is the one issued here.", intent: 'success' },
  DoesNotMatch: { text: "The key in this server's .env file is not the one issued here. Write the current key into it, or create a new one.", intent: 'warning' },
  NotSetOnServer: { text: "A key was issued, but this server's .env file has none (Server__Key).", intent: 'warning' },
};

function KeyDialog({ server, serverKey, onClose }: { server: PlatformServerDto; serverKey: string | null; onClose: () => void }) {
  const t = useT();
  const styles = useStyles();
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const lines = serverKey ? serverEnvLines(server, serverKey, getHomeBaseUrl()) : '';
  const isMaster = roleOf(server.role) === 'Master';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines);
      setCopied('copied');
    } catch {
      setCopied('failed');
    }
  };
  const close = () => {
    setCopied('idle');
    onClose();
  };

  return (
    <Dialog open={serverKey != null} onOpenChange={(_, d) => !d.open && close()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{t('Server key')}</DialogTitle>
          <DialogContent>
            <MessageBar intent="warning" style={{ marginBottom: tokens.spacingVerticalS }}>
              <MessageBarBody>{t('This key is shown only now and is not stored. Creating a new key makes this one stop working.')}</MessageBarBody>
            </MessageBar>
            <Field
              label={t('Lines for the .env file of the server {0}', server.name ?? '')}
              hint={
                isMaster
                  ? t('Write them into the .env file on that server and start its container again. Then use Test connection here.')
                  : t('Write them into the .env file on that server and start its container again. Then use Test connection here. It also needs the token key of the master (HMAC_SERVER_KEY) and the address of the Dashboard in Cors__AdditionalOrigins.')
              }
            >
              <Textarea className={styles.snippet} readOnly rows={isMaster ? 2 : 4} value={lines} />
            </Field>
          </DialogContent>
          <DialogActions>
            <Button icon={<Copy24Regular />} onClick={() => void copy()}>
              {copied === 'copied' ? t('Copied') : copied === 'failed' ? t('Copy failed') : t('Copy')}
            </Button>
            <Button appearance="primary" onClick={close}>
              {t('Close')}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

function ServerKeySection({ server }: { server: PlatformServerDto }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const create = useCreateServerKey();
  const revoke = useRevokeServerKey();
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'replace' | 'revoke' | null>(null);
  const serverId = server.id ?? 0;
  const own = server.isThisServer ? OWN_KEY_TEXT[server.thisServerKeyState ?? ''] : undefined;

  const createKey = () => create.mutate(serverId, { onSuccess: (r) => setShownKey(r.key ?? null), onSettled: () => setConfirming(null) });

  return (
    <div className={styles.section}>
      <div className={styles.head}>
        <Key16Regular />
        <Text weight="semibold">{t('Server key')}</Text>
        {server.hasKey ? <Badge appearance="tint" color="success">{t('Key issued')}</Badge> : <Badge appearance="tint" color="informative">{t('No key')}</Badge>}
        {own && <Badge appearance="tint" color={own.intent}>{own.intent === 'success' ? t('In place') : t('Not in place')}</Badge>}
      </div>
      <Text size={200} className={styles.muted}>
        {server.hasKey
          ? server.keyCreatedAt
            ? t('Key created {0}', formatDateTime(server.keyCreatedAt))
            : t('Key issued')
          : t('Create the key of this server and write it into its .env file: with it the server proves which entry of this list it is.')}
      </Text>
      {own && <Text size={200}>{t(own.text)}</Text>}
      {server.hasKey && !server.isThisServer && (
        <Text size={200} className={styles.muted}>
          {t('Test connection shows whether that server holds this key.')}
        </Text>
      )}
      <div className={styles.head}>
        <Button size="small" icon={<Key16Regular />} disabled={create.isPending} onClick={() => (server.hasKey ? setConfirming('replace') : createKey())}>
          {server.hasKey ? t('Create a new key') : t('Create key')}
        </Button>
        {server.hasKey && (
          <Button size="small" disabled={revoke.isPending} onClick={() => setConfirming('revoke')}>
            {t('Revoke key')}
          </Button>
        )}
      </div>
      {create.isError && <ServerErrorBar error={create.error} />}
      {revoke.isError && <ServerErrorBar error={revoke.error} />}
      <KeyDialog
        server={server}
        serverKey={shownKey}
        onClose={() => {
          setShownKey(null);
          create.reset();
        }}
      />
      <ConfirmDialog
        open={confirming === 'replace'}
        title={t('Create a new key')}
        confirmLabel={t('Create a new key')}
        intent="destructive"
        busy={create.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={createKey}
      >
        {t('The current key of {0} stops working at once: until the new one is in its .env file the server cannot prove itself, and a server that copies from the master cannot pull.', server.name ?? '')}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirming === 'revoke'}
        title={t('Revoke key')}
        confirmLabel={t('Revoke key')}
        intent="destructive"
        busy={revoke.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() =>
          revoke.mutate(serverId, {
            onSuccess: () => toast.success(t('Server key revoked')),
            onSettled: () => setConfirming(null),
          })
        }
      >
        {t('The server {0} can no longer prove which entry it is, and can no longer pull from the master. It keeps working from the last data it received.', server.name ?? '')}
      </ConfirmDialog>
    </div>
  );
}

// ---------------------------------------------------------------- the connection test

const TESTED_KEY_TEXT: Record<string, string> = {
  Matches: 'Its .env file holds the key issued for this entry.',
  DoesNotMatch: 'Its .env file holds another key than the one issued for this entry.',
  NotSetOnServer: 'Its .env file has no key (Server__Key).',
  NoKeyIssued: 'No key was created for this entry yet, so there is nothing to compare.',
};

/** What the connection test found, in sentences a person can act on. */
export function TestResult({ server, result }: { server: PlatformServerDto; result: ServerTestResultDto }) {
  const t = useT();
  const styles = useStyles();

  if (!result.reachable)
    return (
      <MessageBar intent="error">
        <MessageBarBody>
          <MessageBarTitle>{t('The server did not answer the test')}</MessageBarTitle>
          {translateServerError(result.error ?? 'The connection failed.', t)}
          {result.url ? ` ${t('Called: {0}', result.url)}` : ''}
        </MessageBarBody>
      </MessageBar>
    );

  const allGood = result.serverIdMatches === true && result.keyState === 'Matches';
  const clock = Math.abs(result.clockDifferenceSeconds ?? 0);
  return (
    <MessageBar intent={allGood ? 'success' : 'warning'}>
      <MessageBarBody>
        <MessageBarTitle>{allGood ? t('The connection works') : t('The server answers, but something is not in place')}</MessageBarTitle>
        <ul className={styles.list}>
          <li>
            {result.isThisServer
              ? t('This is the server that answers you: it was asked directly, without a network call (version {0}).', result.version ?? '?')
              : t('A PRECOG API answered at {0} in {1} ms (version {2}).', result.url ?? '', result.elapsedMs ?? 0, result.version ?? '?')}
          </li>
          <li>
            {result.serverIdMatches
              ? t('It runs as this entry (Server__Id = {0}).', server.id ?? 0)
              : result.reportedServerId == null
                ? t('It does not know which entry it is: its .env file has no Server__Id. Write Server__Id = {0} into it.', server.id ?? 0)
                : t('It runs as another entry (Server__Id = {0}), not as this one ({1}).', result.reportedServerId, server.id ?? 0)}
          </li>
          <li>{result.reportedRole === 'Replica' ? t('It runs as a server that copies from the master (Server__Role = Replica).') : t('It runs as a master (Server__Role is not Replica).')}</li>
          <li>{t(TESTED_KEY_TEXT[result.keyState ?? ''] ?? 'The state of its key is not known.')}</li>
          {!result.isThisServer && (
            <li>{clock > 5 ? t('Its clock differs from the clock of this server by {0} seconds.', Math.round(clock)) : t('The two clocks agree.')}</li>
          )}
        </ul>
      </MessageBarBody>
    </MessageBar>
  );
}

// ---------------------------------------------------------------- one server

function ServerCard({ server, servers, companies, onEdit }: { server: PlatformServerDto; servers: PlatformServerDto[]; companies: PlatformCompany[]; onEdit: () => void }) {
  const t = useT();
  const styles = useStyles();
  const toast = useAppToast();
  const remove = useDeletePlatformServer();
  const test = useTestServer();
  const [confirming, setConfirming] = useState(false);
  const serverId = server.id ?? 0;
  const deviceCount = server.deviceCount ?? 0;
  const standby = servers.find((s) => s.standbyOfServerId === serverId);
  const whyNotDeletable =
    deviceCount > 0
      ? t('A server with Devices cannot be deleted - move its Devices to another server first.')
      : standby
        ? t('{0} is a standby of this server - change or delete that one first.', standby.name ?? '')
        : null;

  return (
    <Card className={styles.card} aria-label={server.name ?? undefined}>
      <div className={styles.head}>
        <Body1Strong>{server.name}</Body1Strong>
        <ServerBadges server={server} />
        <span className={styles.grow} />
        <Button size="small" icon={<PlugConnected16Regular />} disabled={test.isPending} onClick={() => test.mutate(serverId)}>
          {test.isPending ? t('Testing…') : t('Test connection')}
        </Button>
        <Button size="small" icon={<Edit16Regular />} onClick={onEdit}>
          {t('Edit server')}
        </Button>
        <Button size="small" icon={<Delete16Regular />} disabled={whyNotDeletable != null || remove.isPending} onClick={() => setConfirming(true)}>
          {t('Delete server')}
        </Button>
      </div>
      <Text>{serverUrl({ address: server.address ?? '', port: server.port, useTls: server.useTls ?? true })}</Text>
      <Text size={200} className={styles.muted}>
        {t('Server id (Server__Id): {0}', serverId)}
        {' · '}
        {t('{0} Device(s)', deviceCount)}
        {server.standbyOfServerName ? ` · ${t('Standby of {0}', server.standbyOfServerName)}` : ''}
        {server.linkAddress ? ` · ${t('Between servers: {0}', server.linkAddress)}` : ''}
      </Text>
      {whyNotDeletable && (
        <Text size={200} className={styles.muted}>
          {whyNotDeletable}
        </Text>
      )}
      {server.notes && <Text size={200}>{server.notes}</Text>}
      {test.isError && <ServerErrorBar error={test.error} />}
      {test.data && !test.isPending && <TestResult server={server} result={test.data} />}
      <CompaniesSection server={server} companies={companies} />
      <ServerKeySection server={server} />
      <ReplicationSection server={server} canCheck />
      {remove.isError && <ServerErrorBar error={remove.error} />}
      <ConfirmDialog
        open={confirming}
        title={t('Delete server')}
        confirmLabel={t('Delete server')}
        intent="destructive"
        busy={remove.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() =>
          remove.mutate(serverId, {
            onSuccess: () => {
              setConfirming(false);
              toast.success(t('Server deleted'));
            },
            onError: () => setConfirming(false),
          })
        }
      >
        {t('Remove the server {0} from the registry? Nothing else changes.', server.name ?? '')}
      </ConfirmDialog>
    </Card>
  );
}

// ---------------------------------------------------------------- the page

/**
 * The servers of the installation, managed by the platform administrator (VSSSysAdmin) alone: register a server by IP address or DNS name, say what it is for (the
 * master, a data server, a standby), which companies it serves with which Device ids, create its key (shown once, written by hand into that server's .env) and test
 * the connection to it.
 */
export function PlatformServersPage() {
  const t = useT();
  const styles = useStyles();
  const servers = usePlatformServers();
  const companies = usePlatformCompanies();
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const list = servers.data ?? [];
  const noMaster = servers.data != null && list.length > 0 && !list.some((s) => roleOf(s.role) === 'Master');

  return (
    <>
      <PageHeader
        title={t('Servers')}
        description={t('The servers of this installation: the master and every further server. Each server has its own database; here you say which companies it serves and with which Device ids, create its key and test the connection to it.')}
      />
      {noMaster && (
        <MessageBar intent="warning" style={{ marginBottom: tokens.spacingVerticalM }}>
          <MessageBarBody>
            <MessageBarTitle>{t('No master is set')}</MessageBarTitle>
            {t('Say which server is the master: Edit server, Role. Until then no Device is accepted.')}
          </MessageBarBody>
        </MessageBar>
      )}
      <div style={{ marginBottom: tokens.spacingVerticalM }}>
        <Button icon={<AddCircle24Regular />} disabled={editing === 'new'} onClick={() => setEditing('new')}>
          {t('Add a server')}
        </Button>
      </div>
      <TakeoverSection servers={list} />
      {editing === 'new' && <ServerEditor initial={EMPTY} serverId={null} servers={list} onDone={() => setEditing(null)} />}
      {servers.isLoading && <LoadingState label="" />}
      {servers.isError && <ErrorState error={servers.error} onRetry={() => servers.refetch()} />}
      {companies.isError && <ErrorState error={companies.error} onRetry={() => companies.refetch()} />}
      {servers.data && list.length === 0 && editing !== 'new' && (
        <EmptyState title={t('No servers registered yet')} description={t('Add the first one: the server this installation runs on, with the role Master.')} />
      )}
      {list.map((server) =>
        editing === server.id ? (
          <ServerEditor key={server.id} initial={toForm(server)} serverId={server.id ?? null} servers={list} onDone={() => setEditing(null)} />
        ) : (
          <ServerCard key={server.id} server={server} servers={list} companies={companies.data ?? []} onEdit={() => setEditing(server.id ?? null)} />
        ),
      )}
      <Text size={200} className={styles.muted} block>
        {t('A change here does not restart or reconfigure any server. One thing acts at once: while no server is the master, no Device is accepted.')}
      </Text>
    </>
  );
}
