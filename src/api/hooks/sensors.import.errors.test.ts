import { describe, it, expect, beforeEach } from 'vitest';
import { importSensors, type SensorDto } from '@/api/hooks/sensors';
import { parseSensorTable, type ImportDefaults, type ExistingSensorInfo, type SensorDirection } from '@/lib/sensorImport';
import { fetchMock } from '@/test/mockFetch';
import { CATALOG } from '@/test/sensorCatalog';

/**
 * What the import run does when the API refuses something in the middle: what is reported for the row, what was already written
 * and stays written, and what is never sent. (The parser's refusals, before any request: lib/sensorImport.errors.test.ts.)
 */
const DEFAULTS: ImportDefaults = { direction: 'lowerisbetter', rawScale: 'Seconds', rawLookback: '60', rawMinIssueScore: '1', processingEnabled: true, visible: true };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

interface Call {
  method: string;
  path: string;
  body?: Record<string, unknown>;
}
type Answer = (call: Call) => Response | undefined | Promise<Response | undefined>;

const SENSORS = [
  { id: 1, externalSensorId: 's1', name: 'S1', direction: 'lowerisbetter', processingEnabled: true, visible: true },
  { id: 2, externalSensorId: 's2', name: 'S2', direction: 'lowerisbetter', processingEnabled: true, visible: true },
];

/** The API: existing Sensors s1 and s2 (raw policy lookback 100, setpoint target 5 / tolerance 1). `answer` overrides a request; every request is logged. */
function api(answer: Answer = () => undefined) {
  const calls: Call[] = [];
  let nextId = 10;
  fetchMock().mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    const body = request.method === 'GET' ? undefined : ((await request.clone().json().catch(() => undefined)) as Record<string, unknown> | undefined);
    const call = { method: request.method, path, body };
    calls.push(call);
    const overridden = await answer(call);
    if (overridden) return overridden;
    if (request.method === 'GET') {
      const policies = path.match(/\/Sensors\/(\d+)\/AggregationPolicies$/);
      if (policies) return json([{ id: 100 + Number(policies[1]), sensorId: Number(policies[1]), timeScale: 'native', aggregationFunction: 'raw', scale: 'Seconds', lookback: 100, minIssueScore: 1 }]);
      if (/\/Setpoints\/Effective$/.test(path)) return json({ id: 1, target: 5, tolerance: 1 });
      return json(SENSORS);
    }
    if (request.method === 'POST' && /\/Sensors$/.test(path)) return json({ id: nextId++, externalSensorId: body?.externalSensorId }, 201);
    return json({ id: 1 }, request.method === 'POST' ? 201 : 200);
  });
  return calls;
}

const dtos = new Map<string, SensorDto>(SENSORS.map((s) => [s.externalSensorId, { ...s, deviceId: 4 } as SensorDto]));
const info = new Map<string, ExistingSensorInfo>(SENSORS.map((s) => [s.externalSensorId, { direction: s.direction as SensorDirection }]));
const rowsOf = (lines: string[]) => {
  const parsed = parseSensorTable(lines.join('\n'), DEFAULTS, CATALOG, info);
  expect(parsed.rows.flatMap((r) => r.errors)).toEqual([]);
  return parsed.rows;
};
const run = (lines: string[], signal?: AbortSignal) => importSensors({ deviceId: 4, rows: rowsOf(lines), existing: dtos, isCurve: false, signal });
const sent = (calls: Call[], method: string, pattern: RegExp) => calls.filter((c) => c.method === method && pattern.test(c.path));
const created = (calls: Call[]) => sent(calls, 'POST', /\/Sensors$/).map((c) => c.body?.externalSensorId);

describe('importSensors: the API refuses a new Sensor', () => {
  beforeEach(() => fetchMock().mockReset());

  it('a refused row is reported with the API\'s own text and its line; the rows before and after it are created', async () => {
    const calls = api((c) => (c.body?.externalSensorId === 'b_9' ? json('RawLookback must be greater than zero.', 400) : undefined));

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9']);

    expect(outcomes.map((o) => [o.line, o.externalSensorId, o.status])).toEqual([[2, 'a_9', 'created'], [3, 'b_9', 'failed'], [4, 'c_9', 'created']]);
    expect(outcomes[1]!.message).toBe('RawLookback must be greater than zero.');
    expect(outcomes[1]!.sensorId).toBeUndefined();
    expect(created(calls)).toEqual(['a_9', 'b_9', 'c_9']);
  });

  it('"already exists" (409) is a skip, any other 409 is a failure; neither stops the import', async () => {
    api((c) =>
      c.body?.externalSensorId === 'a_9' ? json('A Sensor with this ExternalSensorId already exists on the Device.', 409) : c.body?.externalSensorId === 'b_9' ? json('The Device is being deleted.', 409) : undefined,
    );

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9']);

    expect(outcomes.map((o) => o.status)).toEqual(['skipped', 'failed', 'created']);
    expect(outcomes[1]!.message).toBe('The Device is being deleted.');
  });

  it('403 stops the whole import: the refused row is reported, the rows after it are never sent and have no outcome', async () => {
    const calls = api((c) => (c.body?.externalSensorId === 'b_9' ? json('Forbidden', 403) : undefined));

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9', 'd_9']);

    expect(outcomes.map((o) => [o.externalSensorId, o.status])).toEqual([['a_9', 'created'], ['b_9', 'failed']]);
    expect(created(calls)).toEqual(['a_9', 'b_9']);
  });

  it('a row that stays rate limited is tried 5 times (the first try and 4 retries), then fails, and the import goes on', async () => {
    const calls = api((c) => (c.body?.externalSensorId === 'b_9' ? new Response(JSON.stringify('Too many requests.'), { status: 429, headers: { 'content-type': 'application/json', 'Retry-After': '0' } }) : undefined));

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9']);

    expect(outcomes.map((o) => o.status)).toEqual(['created', 'failed', 'created']);
    expect(outcomes[1]!.message).toBe('Too many requests.');
    expect(created(calls).filter((id) => id === 'b_9')).toHaveLength(5);
  });

  it('a request that never reaches the API fails its row and the import goes on', async () => {
    const calls = api((c) => {
      if (c.body?.externalSensorId === 'b_9') throw new TypeError('Failed to fetch');
      return undefined;
    });

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9']);

    expect(outcomes.map((o) => o.status)).toEqual(['created', 'failed', 'created']);
    expect(outcomes[1]!.message).toBeTruthy();
    expect(created(calls)).toEqual(['a_9', 'b_9', 'c_9']);
  });

  it('a Sensor whose first setpoint is refused stays created and says why the setpoint failed', async () => {
    const calls = api((c) => (c.method === 'POST' && /\/Setpoints$/.test(c.path) ? json('ValidTo must be later than ValidFrom.', 400) : undefined));

    const outcomes = await run(['SensorName,Target', 'a_9,5']);

    expect(outcomes).toEqual([expect.objectContaining({ status: 'created', sensorId: 10, setpoint: 'failed', setpointMessage: 'ValidTo must be later than ValidFrom.' })]);
    expect(sent(calls, 'POST', /\/Sensors\/10\/Setpoints$/)).toHaveLength(1);
  });

  it('Stop ends the import before the next row: what the API already created stays and is reported, the rows after it are never sent', async () => {
    const controller = new AbortController();
    const calls = api((c) => {
      if (c.body?.externalSensorId === 'b_9') controller.abort();
      return undefined;
    });

    const outcomes = await run(['SensorName', 'a_9', 'b_9', 'c_9'], controller.signal);

    // Stop was pressed while b_9 was being created; the API answered, so b_9 exists and is reported.
    expect(outcomes.map((o) => [o.externalSensorId, o.status])).toEqual([['a_9', 'created'], ['b_9', 'created']]);
    expect(created(calls)).toEqual(['a_9', 'b_9']);
  });
});

describe('importSensors: the API refuses a change of an existing Sensor', () => {
  beforeEach(() => fetchMock().mockReset());

  it('a Sensor that is gone meanwhile (404) fails its row, named by the step, and the other row is updated', async () => {
    api((c) => (c.method === 'PUT' && c.path.endsWith('/Sensors/1') ? json('Sensor not found.', 404) : undefined));

    const outcomes = await run(['SensorName,DisplayName', 's1,New one', 's2,New two']);

    expect(outcomes[0]).toMatchObject({ line: 2, status: 'failed', message: 'Sensor: Sensor not found.' });
    expect(outcomes[0]!.changes).toBeUndefined();
    expect(outcomes[1]).toMatchObject({ line: 3, status: 'updated', changes: ['name "S2" -> "New two"'] });
  });

  it('the three steps are independent: a refused policy change fails the row, but the Sensor change and the setpoint that were written are listed as changes', async () => {
    const calls = api((c) => (c.method === 'PUT' && /\/AggregationPolicies\/\d+$/.test(c.path) ? json('Lookback must be greater than zero.', 400) : undefined));

    const outcomes = await run(['SensorName,DisplayName,RawLookback,Target', 's1,Renamed,200,7']);

    expect(outcomes[0]).toMatchObject({ status: 'failed', message: 'Policy: Lookback must be greater than zero.', setpoint: 'created' });
    expect(outcomes[0]!.changes).toEqual(['name "S1" -> "Renamed"', 'target 5 -> 7']);
    expect(sent(calls, 'PUT', /\/Sensors\/1$/)).toHaveLength(1);
    expect(sent(calls, 'POST', /\/Sensors\/1\/Setpoints$/)).toHaveLength(1);
  });

  it('a Sensor without a raw policy fails the policy step with a clear text and writes no policy', async () => {
    const calls = api((c) => (c.method === 'GET' && /\/Sensors\/1\/AggregationPolicies$/.test(c.path) ? json([{ id: 7, sensorId: 1, timeScale: 'Days', aggregationFunction: 'AVG', scale: 'Days', lookback: 60, minIssueScore: 1 }]) : undefined));

    const outcomes = await run(['SensorName,RawLookback', 's1,200']);

    expect(outcomes[0]).toMatchObject({ status: 'failed', message: 'Policy: the Sensor has no raw/base aggregation policy to update.' });
    expect(sent(calls, 'PUT', /AggregationPolicies/)).toEqual([]);
  });

  it('a setpoint that cannot be read fails the setpoint step and writes none', async () => {
    const calls = api((c) => (c.method === 'GET' && /\/Sensors\/1\/Setpoints\/Effective$/.test(c.path) ? json('Database is busy.', 500) : undefined));

    const outcomes = await run(['SensorName,Target', 's1,7']);

    expect(outcomes[0]).toMatchObject({ status: 'failed', setpoint: 'failed', message: 'Setpoint: Database is busy.' });
    expect(sent(calls, 'POST', /Setpoints$/)).toEqual([]);
  });

  it('a refused setpoint leaves the Sensor change applied and says which setpoint failed', async () => {
    api((c) => (c.method === 'POST' && /\/Setpoints$/.test(c.path) ? json('Setpoints overlap.', 409) : undefined));

    const outcomes = await run(['SensorName,DisplayName,Target', 's1,Renamed,7']);

    expect(outcomes[0]).toMatchObject({ status: 'failed', setpoint: 'failed', setpointMessage: 'Setpoints overlap.', message: 'Setpoint: Setpoints overlap.' });
    expect(outcomes[0]!.changes).toEqual(['name "S1" -> "Renamed"']);
  });

  it('when the change of the direction is refused, no setpoint is written for the direction the Sensor did not get', async () => {
    const calls = api((c) => (c.method === 'PUT' && c.path.endsWith('/Sensors/1') ? json('The direction cannot be changed while a recalculation runs.', 409) : undefined));

    const outcomes = await run(['SensorName,Direction,TargetAbove,TargetBelow', 's1,bidirectional,10,2']);

    // The Sensor is still lowerisbetter: a setpoint with only targetAbove / targetBelow would end its current one and leave it without a target.
    expect(sent(calls, 'POST', /Setpoints$/)).toEqual([]);
    expect(outcomes[0]!.status).toBe('failed');
    expect(outcomes[0]!.message).toMatch(/^Sensor: The direction cannot be changed while a recalculation runs\./);
    expect(outcomes[0]!.message).toMatch(/Setpoint: not written, because the direction of the Sensor was not changed\./);
    expect(outcomes[0]!.setpoint).toBe('failed');
  });

  it('a refused Sensor change that does not touch the direction does not hold back the setpoint', async () => {
    const calls = api((c) => (c.method === 'PUT' && c.path.endsWith('/Sensors/1') ? json('Name is too long.', 400) : undefined));

    const outcomes = await run(['SensorName,DisplayName,Target', 's1,Renamed,7']);

    expect(sent(calls, 'POST', /\/Sensors\/1\/Setpoints$/)).toHaveLength(1);
    expect(outcomes[0]).toMatchObject({ status: 'failed', message: 'Sensor: Name is too long.', setpoint: 'created', changes: ['target 5 -> 7'] });
  });

  it('403 on the first step stops the row and the import: no policy, no setpoint, and no later row is sent', async () => {
    const calls = api((c) => (c.method === 'PUT' && c.path.endsWith('/Sensors/1') ? json('Forbidden', 403) : undefined));

    const outcomes = await run(['SensorName,DisplayName,RawLookback,Target', 's1,Renamed,200,7', 'n_9,New,,']);

    expect(outcomes.find((o) => o.externalSensorId === 's1')).toMatchObject({ status: 'failed', message: 'Sensor: Forbidden' });
    expect(sent(calls, 'PUT', /AggregationPolicies/)).toEqual([]);
    expect(sent(calls, 'POST', /Setpoints$/)).toEqual([]);
  });
});
