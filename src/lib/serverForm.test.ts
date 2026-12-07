import { describe, it, expect } from 'vitest';
import { checkDeviceIdRange, checkServerForm, isValidLinkAddress, isValidServerAddress, roleOf, serverEnvLines, serverUrl, translateServerError, type ServerFormValues } from './serverForm';
import { translate } from './language';

const OK: ServerFormValues = { name: 'Plant A', address: 'plant-a.example.test', port: '', useTls: true, enabled: true, role: 'DataServer', standbyOfServerId: '', linkAddress: '', notes: '' };

describe('isValidServerAddress', () => {
  it.each(['plant-a.example.test', ' Plant-A.Example.TEST ', 'precog-server', '192.168.1.20', 'fd00::1', '2001:db8::2'])('accepts %s', (a) => {
    expect(isValidServerAddress(a)).toBe(true);
  });

  it.each(['', '   ', 'https://plant-a.example.test', 'plant-a.example.test:8443', 'plant-a.example.test/path', 'user@plant-a.example.test', 'plant a.example.test', '[fd00::1]', '999.1.1.1', '1.2.3', '-bad.example.test', 'bad_name.example.test', 'a..b', 'fd00:zz::1'])(
    'refuses "%s"',
    (a) => {
      expect(isValidServerAddress(a)).toBe(false);
    },
  );
});

describe('checkServerForm', () => {
  it('accepts a minimal form, one with port and notes, a master and a standby that names its server', () => {
    expect(checkServerForm(OK)).toEqual({});
    expect(checkServerForm({ ...OK, port: '8443', notes: 'LAN of plant A' })).toEqual({});
    expect(checkServerForm({ ...OK, role: 'Master' })).toEqual({});
    expect(checkServerForm({ ...OK, role: 'Standby', standbyOfServerId: '7' })).toEqual({});
  });

  it('names the field that is wrong', () => {
    expect(Object.keys(checkServerForm({ ...OK, name: '  ' }))).toEqual(['name']);
    expect(Object.keys(checkServerForm({ ...OK, name: 'n'.repeat(201) }))).toEqual(['name']);
    expect(Object.keys(checkServerForm({ ...OK, address: 'https://x.example.test' }))).toEqual(['address']);
    expect(Object.keys(checkServerForm({ ...OK, port: '70000' }))).toEqual(['port']);
    expect(Object.keys(checkServerForm({ ...OK, port: 'abc' }))).toEqual(['port']);
    expect(Object.keys(checkServerForm({ ...OK, notes: 'n'.repeat(1001) }))).toEqual(['notes']);
  });

  it('wants a standby to name the server it is the copy of, and nobody else', () => {
    expect(Object.keys(checkServerForm({ ...OK, role: 'Standby' }))).toEqual(['standbyOfServerId']);
    expect(checkServerForm({ ...OK, role: 'Master', standbyOfServerId: '' })).toEqual({});
  });
});

describe('checkDeviceIdRange', () => {
  it('accepts no range and a whole one', () => {
    expect(checkDeviceIdRange({ deviceIdFrom: '', deviceIdTo: '' })).toEqual({});
    expect(checkDeviceIdRange({ deviceIdFrom: ' ', deviceIdTo: '' })).toEqual({});
    expect(checkDeviceIdRange({ deviceIdFrom: '1', deviceIdTo: '32767' })).toEqual({});
    expect(checkDeviceIdRange({ deviceIdFrom: '5', deviceIdTo: '5' })).toEqual({});
  });

  it('wants both ends, inside 1..32767, the first not above the last', () => {
    expect(checkDeviceIdRange({ deviceIdFrom: '5', deviceIdTo: '' }).deviceIdTo).toBeDefined();
    expect(checkDeviceIdRange({ deviceIdFrom: '', deviceIdTo: '5' }).deviceIdFrom).toBeDefined();
    expect(checkDeviceIdRange({ deviceIdFrom: '0', deviceIdTo: '5' }).deviceIdFrom).toBeDefined();
    expect(checkDeviceIdRange({ deviceIdFrom: '1.5', deviceIdTo: '5' }).deviceIdFrom).toBeDefined();
    expect(checkDeviceIdRange({ deviceIdFrom: '10', deviceIdTo: '9' }).deviceIdTo).toBeDefined();
    expect(checkDeviceIdRange({ deviceIdFrom: '1', deviceIdTo: '32768' }).deviceIdTo).toBeDefined();
  });
});

describe('roleOf', () => {
  it('keeps the three roles and reads anything else as a data server', () => {
    expect(roleOf('Master')).toBe('Master');
    expect(roleOf('Standby')).toBe('Standby');
    expect(roleOf('DataServer')).toBe('DataServer');
    expect(roleOf(null)).toBe('DataServer');
    expect(roleOf(undefined)).toBe('DataServer');
    expect(roleOf('something new')).toBe('DataServer');
  });
});

describe('serverEnvLines', () => {
  it('gives the master its id and key only', () => {
    expect(serverEnvLines({ id: 1, role: 'Master' }, 'k', 'https://master.example.test')).toBe('Server__Id=1\nServer__Key=k');
  });

  it('gives every other server the replica role and the address of the master too', () => {
    const lines = 'Server__Role=Replica\nServer__Id=8\nServer__MasterUrl=https://master.example.test\nServer__Key=k';
    expect(serverEnvLines({ id: 8, role: 'DataServer' }, 'k', 'https://master.example.test')).toBe(lines);
    expect(serverEnvLines({ id: 8, role: 'Standby' }, 'k', 'https://master.example.test')).toBe(lines);
    expect(serverEnvLines({ id: 8 }, 'k', 'https://master.example.test')).toBe(lines);
  });
});

describe('serverUrl', () => {
  it('shows the scheme from the TLS flag, brackets an IPv6 address and the port only when given', () => {
    expect(serverUrl({ address: 'a.example.test', useTls: true })).toBe('https://a.example.test');
    expect(serverUrl({ address: '192.168.1.20', port: 8080, useTls: false })).toBe('http://192.168.1.20:8080');
    expect(serverUrl({ address: 'fd00::1', port: 443, useTls: true })).toBe('https://[fd00::1]:443');
  });
});

describe('translateServerError', () => {
  const hu = (text: string, ...args: unknown[]) => translate(text, 'hu', args);

  it('translates the refusals that carry a name or numbers, in Hungarian order', () => {
    expect(translateServerError('The Device id range overlaps the range of the server Plant A (1000-1999).', hu)).toBe(
      'Az eszközazonosító-tartomány átfed a(z) Plant A szerver tartományával (1000–1999).',
    );
    expect(translateServerError('Device 7 is outside the Device id range of this server (1000-1999).', hu)).toBe(
      'A(z) 7. eszköz a szerver eszközazonosító-tartományán (1000–1999) kívül esik.',
    );
    expect(translateServerError('The Device id range of this server (1000-1999) is full.', hu)).toBe(hu('The Device id range of this server ({0}-{1}) is full.', '1000', '1999'));
    expect(translateServerError('The Device id range of the chosen server (1000-1999) is full.', hu)).toBe(hu('The Device id range of the chosen server ({0}-{1}) is full.', '1000', '1999'));
    expect(translateServerError('An installation can have at most 10000 servers.', hu)).toBe(hu('An installation can have at most {0} servers.', '10000'));
    expect(translateServerError('The installation already has a master: Cloud 1.', hu)).toBe(hu('The installation already has a master: {0}.', 'Cloud 1'));
    expect(translateServerError('The server Spare is a standby of this server. Change or delete that one first.', hu)).toBe(
      hu('The server {0} is a standby of this server. Change or delete that one first.', 'Spare'),
    );
    expect(translateServerError('No answer within 8 seconds.', hu)).toBe(hu('No answer within {0} seconds.', '8'));
    expect(translateServerError('The address answered HTTP 404, not as a PRECOG API of this version.', hu)).toBe(
      hu('The address answered HTTP {0}, not as a PRECOG API of this version.', '404'),
    );
  });

  it('has a Hungarian text for every refusal with values in it (none falls back to English)', () => {
    const refusals: [string, string][] = [
      ['The Device id range of this server (1000-1999) is full.', '1000'],
      ['The Device id range of the chosen server (1000-1999) is full.', '1999'],
      ['An installation can have at most 10000 servers.', '10000'],
      ['The installation already has a master: Cloud 1.', 'Cloud 1'],
      ['The server Spare is a standby of this server. Change or delete that one first.', 'Spare'],
      ['No answer within 8 seconds.', '8'],
      ['The address answered HTTP 404, not as a PRECOG API of this version.', '404'],
    ];
    for (const [message, value] of refusals) {
      const translated = translateServerError(message, hu);
      expect(translated).not.toBe(message);
      expect(translated).toContain(value);
    }
  });

  it('translates a fixed refusal and passes an unknown text through unchanged', () => {
    expect(translateServerError('A server with this name already exists.', hu)).toBe('Már van ilyen nevű szerver.');
    expect(translateServerError('Something unexpected', hu)).toBe('Something unexpected');
  });
});

describe('the address between servers and the takeover texts (S13)', () => {
  const hu = (text: string, ...args: unknown[]) => translate(text, 'hu', args);

  it('accepts an empty value or a whole http(s) address without a path, and nothing else', () => {
    for (const ok of ['', '  ', 'http://10.0.0.5:5065', 'https://spare.example.test', 'https://spare.example.test/', 'http://[fd00::5]:5065']) expect(isValidLinkAddress(ok)).toBe(true);
    for (const bad of ['spare.example.test', 'ftp://spare.example.test', 'http://spare.example.test/api', 'http://user@spare.example.test', 'http://spare.example.test?x=1', 'http://spare.example.test#a', 'http://a b', `http://${'a'.repeat(300)}.test`])
      expect(isValidLinkAddress(bad)).toBe(false);
    expect(Object.keys(checkServerForm({ name: 'A', address: 'a.example.test', port: '', useTls: true, enabled: true, role: 'DataServer', standbyOfServerId: '', linkAddress: 'a.example.test', notes: '' }))).toEqual(['linkAddress']);
  });

  it('translates what the API says about a takeover, with the names and numbers in place', () => {
    const texts: [string, string][] = [
      ['Spare took the master role over (generation 3, this server holds 2). This server accepts no Devices: make it the standby of Spare.', 'Spare átvette a master szerepet (számláló: 3, ezen a szerveren: 2). Ez a szerver nem fogad eszközöket: állítsd be Spare tartalékaként.'],
      ['The master role was handed over to Spare. This server accepts no Devices: make it the standby of Spare.', 'A master szerepet átadtuk neki: Spare. Ez a szerver nem fogad eszközöket: állítsd be Spare tartalékaként.'],
      ['Spare did not take over (HTTP 403). This server stays the master.', 'Spare nem vette át (HTTP 403). Ez a szerver marad a master.'],
      ['Spare could not be reached. This server stays the master.', 'Spare nem érhető el. Ez a szerver marad a master.'],
      ['Spare is not a standby of this master.', 'Spare nem ennek a masternek a tartaléka.'],
      ['Spare has no key: create its key and write it into its .env file first.', 'Spare szervernek nincs kulcsa: előbb hozd létre a kulcsát, és írd be a .env fájljába.'],
      ['The time limit must be between 15 and 3600 seconds.', 'Az időkorlát 15 és 3600 másodperc között lehet.'],
      ['Automatic: the master (Cloud 1) did not answer for 61 seconds.', 'Automatikus: a master (Cloud 1) 61 másodpercig nem válaszolt.'],
      ['Another server answered at that address (Server__Id 7).', 'Azon a címen egy másik szerver válaszolt (Server__Id 7).'],
      ['The address answered HTTP 502.', 'A cím HTTP 502 választ adott.'],
      ['Handed over by the platform administrator.', 'A platform adminisztrátora adta át.'],
      ['Only the master can hand its role over. Open the Servers page of the master.', 'Csak a master adhatja át a szerepét. Nyisd meg a master Szerverek oldalát.'],
    ];
    for (const [english, hungarian] of texts) expect(translateServerError(english, hu)).toBe(hungarian);
  });
});
