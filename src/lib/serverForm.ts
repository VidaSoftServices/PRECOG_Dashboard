/** What a server of the installation is for; the API's names. */
export type ServerRole = 'Master' | 'DataServer' | 'Standby';

export const SERVER_ROLES: readonly ServerRole[] = ['DataServer', 'Master', 'Standby'];

/** The text of a role, to pass through t(). */
export const SERVER_ROLE_LABEL: Record<ServerRole, string> = { Master: 'Master', DataServer: 'Data server', Standby: 'Standby' };

/** The role of a server as the API names it; an unknown or missing one is a data server. */
export const roleOf = (role: string | null | undefined): ServerRole => (role === 'Master' || role === 'Standby' ? role : 'DataServer');

/** The form of a registered server (every field is text, as typed) and its checks - the same rules the API applies again (a client check only saves a round trip). */
export interface ServerFormValues {
  name: string;
  address: string;
  port: string;
  useTls: boolean;
  enabled: boolean;
  role: ServerRole;
  /** The id of the server a standby is the copy of, as the select holds it ('' = none chosen). */
  standbyOfServerId: string;
  /** The address the servers use among themselves ('' = the public address): a whole http(s) address without a path. */
  linkAddress: string;
  notes: string;
}

const DNS_NAME = /^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^[0-9a-fA-F:.]+$/;

/** A host name, DNS name, IPv4 or IPv6 address - no scheme, port, path, user info, brackets or white space. */
export function isValidServerAddress(input: string): boolean {
  const value = input.trim();
  if (value.length === 0 || value.length > 255) return false;
  if (/[\s/\\?#@[\]%]/.test(value)) return false;
  if (value.includes(':')) return IPV6.test(value) && value.split(':').length >= 3;
  if (/^[\d.]+$/.test(value)) return IPV4.test(value);
  return DNS_NAME.test(value);
}

/** The address between servers: empty, or scheme://host[:port] of http or https - no path, query, fragment or user name; at most 300 characters. The API checks again. */
export function isValidLinkAddress(input: string): boolean {
  const value = input.trim();
  if (value === '') return true;
  if (value.length > 300 || /\s/.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  return url.hostname !== '' && url.username === '' && url.password === '' && (url.pathname === '/' || url.pathname === '') && url.search === '' && url.hash === '' && !value.includes('?') && !value.includes('#');
}

const isWhole = (text: string, min: number, max: number) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max;

export const FAILOVER_MIN_SECONDS = 15;
export const FAILOVER_MAX_SECONDS = 3600;

/** The automatic takeover's time limit as typed: a whole number of seconds between 15 and 3600 (the API checks again). */
export const isValidFailoverLimit = (text: string) => /^\d+$/.test(text.trim()) && Number(text) >= FAILOVER_MIN_SECONDS && Number(text) <= FAILOVER_MAX_SECONDS;

/** The problems of a form, keyed by field; each value is an English text to pass through t(). Empty when the form is fine. */
export function checkServerForm(form: ServerFormValues): Partial<Record<keyof ServerFormValues, string>> {
  const problems: Partial<Record<keyof ServerFormValues, string>> = {};
  const name = form.name.trim();
  if (name.length === 0 || name.length > 200) problems.name = 'The name is required and at most 200 characters.';
  if (!isValidServerAddress(form.address)) problems.address = 'The address must be a host name, DNS name, IPv4 or IPv6 address, without scheme, port or path.';
  const port = form.port.trim();
  if (port !== '' && !isWhole(port, 1, 65535)) problems.port = 'The port must be between 1 and 65535.';
  if (form.role === 'Standby' && form.standbyOfServerId === '') problems.standbyOfServerId = 'A standby must name the server it is the copy of.';
  if (!isValidLinkAddress(form.linkAddress))
    problems.linkAddress = 'The address between servers must be a whole http:// or https:// address without a path, for example http://10.0.0.5:5065.';
  if (form.notes.length > 1000) problems.notes = 'The notes are at most 1000 characters.';
  return problems;
}

/** The Device id range a Company has on a server, as typed. */
export interface DeviceIdRangeValues {
  deviceIdFrom: string;
  deviceIdTo: string;
}

const RANGE_PROBLEM = 'The Device id range needs both ends, between 1 and 32767, the first not above the last.';

/** The problems of a typed Device id range (both ends or neither, 1 to 32767, the first not above the last), keyed by field. */
export function checkDeviceIdRange(range: DeviceIdRangeValues): Partial<Record<keyof DeviceIdRangeValues, string>> {
  const problems: Partial<Record<keyof DeviceIdRangeValues, string>> = {};
  const from = range.deviceIdFrom.trim();
  const to = range.deviceIdTo.trim();
  if (from !== '' || to !== '') {
    if (from === '' || !isWhole(from, 1, 32767)) problems.deviceIdFrom = RANGE_PROBLEM;
    else if (to === '' || !isWhole(to, 1, 32767) || Number(from) > Number(to)) problems.deviceIdTo = RANGE_PROBLEM;
  }
  return problems;
}

/** The address a person would open, for display: scheme from the TLS flag, the port only when given. */
export function serverUrl(server: { address: string; port?: number | null; useTls: boolean }): string {
  return `${server.useTls ? 'https' : 'http'}://${server.address.includes(':') ? `[${server.address}]` : server.address}${server.port ? `:${server.port}` : ''}`;
}

/**
 * The lines to write into a server's .env file once its key was created. The key is in them, so they are shown once and dropped.
 * A server that copies the identity from the master (every server but the master) also needs its role and the master's address.
 */
export function serverEnvLines(server: { id?: number; role?: string | null }, key: string, masterUrl: string): string {
  const own = [`Server__Id=${server.id}`, `Server__Key=${key}`];
  return (roleOf(server.role) === 'Master' ? own : ['Server__Role=Replica', own[0], `Server__MasterUrl=${masterUrl}`, own[1]]).join('\n');
}

/** The API's own refusals are English texts, some with a name or numbers in the middle; this puts them through t() with their values in the Hungarian order. */
export function translateServerError(message: string, t: (text: string, ...args: unknown[]) => string): string {
  const overlap = /^The Device id range overlaps the range of the server (.+) \((\d+)-(\d+)\)\.$/.exec(message);
  if (overlap) return t('The Device id range overlaps the range of the server {0} ({1}-{2}).', overlap[1], overlap[2], overlap[3]);
  const outside = /^Device (\d+) is outside the Device id range of this server \((\d+)-(\d+)\)\.$/.exec(message);
  if (outside) return t('Device {0} is outside the Device id range of this server ({1}-{2}).', outside[1], outside[2], outside[3]);
  const full = /^The Device id range of (this|the chosen) server \((\d+)-(\d+)\) is full\.$/.exec(message);
  if (full) return t(full[1] === 'this' ? 'The Device id range of this server ({0}-{1}) is full.' : 'The Device id range of the chosen server ({0}-{1}) is full.', full[2], full[3]);
  const atMost = /^An installation can have at most (\d+) servers\.$/.exec(message);
  if (atMost) return t('An installation can have at most {0} servers.', atMost[1]);
  const master = /^The installation already has a master: (.+)\.$/.exec(message);
  if (master) return t('The installation already has a master: {0}.', master[1]);
  const standby = /^The server (.+) is a standby of this server\. Change or delete that one first\.$/.exec(message);
  if (standby) return t('The server {0} is a standby of this server. Change or delete that one first.', standby[1]);
  // the reasons of a failed connection test
  const noAnswer = /^No answer within (\d+) seconds\.$/.exec(message);
  if (noAnswer) return t('No answer within {0} seconds.', noAnswer[1]);
  const http = /^The address answered HTTP (\d+), not as a PRECOG API of this version\.$/.exec(message);
  if (http) return t('The address answered HTTP {0}, not as a PRECOG API of this version.', http[1]);
  // the takeover of the master role
  const tookOver = /^(.+) took the master role over \(generation (\d+), this server holds (\d+)\)\. This server accepts no Devices: make it the standby of (.+)\.$/.exec(message);
  if (tookOver) return t('{0} took the master role over (generation {1}, this server holds {2}). This server accepts no Devices: make it the standby of {0}.', tookOver[1], tookOver[2], tookOver[3]);
  const handedOver = /^The master role was handed over to (.+)\. This server accepts no Devices: make it the standby of (.+)\.$/.exec(message);
  if (handedOver) return t('The master role was handed over to {0}. This server accepts no Devices: make it the standby of {0}.', handedOver[1]);
  const handing = /^Handing the master role over to (.+)\.$/.exec(message);
  if (handing) return t('Handing the master role over to {0}.', handing[1]);
  const refused = /^(.+) did not take over \(HTTP (\d+)\)\. This server stays the master\.$/.exec(message);
  if (refused) return t('{0} did not take over (HTTP {1}). This server stays the master.', refused[1], refused[2]);
  const unreachable = /^(.+) could not be reached\. This server stays the master\.$/.exec(message);
  if (unreachable) return t('{0} could not be reached. This server stays the master.', unreachable[1]);
  const notStandby = /^(.+) is not a standby of this master\.$/.exec(message);
  if (notStandby) return t('{0} is not a standby of this master.', notStandby[1]);
  const noKey = /^(.+) has no key: create its key and write it into its \.env file first\.$/.exec(message);
  if (noKey) return t('{0} has no key: create its key and write it into its .env file first.', noKey[1]);
  const limit = /^The time limit must be between (\d+) and (\d+) seconds\.$/.exec(message);
  if (limit) return t('The time limit must be between {0} and {1} seconds.', limit[1], limit[2]);
  const silent = /^Automatic: the master \((.+)\) did not answer for (\d+) seconds\.$/.exec(message);
  if (silent) return t('Automatic: the master ({0}) did not answer for {1} seconds.', silent[1], silent[2]);
  const another = /^Another server answered at that address \(Server__Id (.+)\)\.$/.exec(message);
  if (another) return t('Another server answered at that address (Server__Id {0}).', another[1]);
  const plainHttp = /^The address answered HTTP (\d+)\.$/.exec(message);
  if (plainHttp) return t('The address answered HTTP {0}.', plainHttp[1]);
  return t(message);
}
