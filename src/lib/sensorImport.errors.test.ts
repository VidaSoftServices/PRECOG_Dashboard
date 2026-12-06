import { describe, it, expect } from 'vitest';
import { parseSensorTable, type ExistingSensorInfo, type ImportDefaults } from './sensorImport';
import { CATALOG } from '@/test/sensorCatalog';

/**
 * The refusals of the Sensor import's parser: every branch that keeps a sheet (or a row) from being sent. The happy paths are in
 * sensorImport.test.ts and its siblings; the refusals of the import run itself are in api/hooks/sensors.import.errors.test.ts.
 */
const DEFAULTS: ImportDefaults = { direction: 'lowerisbetter', rawScale: 'Seconds', rawLookback: '60', rawMinIssueScore: '1', processingEnabled: true, visible: true };
const NO_DEFAULTS: ImportDefaults = { ...DEFAULTS, rawScale: '', rawLookback: '' };
const EXISTING = new Map<string, ExistingSensorInfo>([
  ['old_1', { direction: 'lowerisbetter' }],
  ['both_1', { direction: 'bidirectional' }],
]);
const parse = (lines: string[], defaults = DEFAULTS) => parseSensorTable(lines.join('\n'), defaults, CATALOG, EXISTING);
const errorsOf = (lines: string[], defaults = DEFAULTS) => parse(lines, defaults).rows.map((r) => r.errors.join(' | '));
const fieldsOf = (lines: string[], defaults = DEFAULTS) => parse(lines, defaults).rows.map((r) => r.issues.map((i) => i.field));

describe('malformed rows', () => {
  it('a row with fewer cells than the header takes the defaults for the missing ones', () => {
    const { rows } = parse(['SensorName,DisplayName,Direction,RawLookback', 'short_1']);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.errors).toEqual([]);
    expect(rows[0]).toMatchObject({ externalSensorId: 'short_1', name: '', direction: 'lowerisbetter', rawLookback: 60 });
  });

  it('an unquoted comma in a name shifts the cells, and the shifted value is refused where it lands', () => {
    // "Pump, main" without quotes is two cells: "main" lands in Direction.
    expect(errorsOf(['SensorName,DisplayName,Direction', 'pump_9,Pump, main,lowerisbetter'])[0]).toMatch(/direction "main"/);
  });

  it('a quote that is never closed is refused as a whole: the rows after it would silently become part of that cell', () => {
    const { rows, fileErrors } = parse(['SensorName,DisplayName', 'a_9,"Pump', 'b_9,Fan', 'c_9,Motor']);
    expect(fileErrors.join(' ')).toMatch(/line 2/);
    expect(fileErrors.join(' ')).toMatch(/quot/i);
    expect(rows).toEqual([]);
  });

  it('a properly quoted cell with a line break and a doubled quote inside is one row', () => {
    const { rows, fileErrors } = parse(['SensorName,DisplayName', 'a_9,"Pump ""A""\nsecond line"', 'b_9,Fan']);
    expect(fileErrors).toEqual([]);
    expect(rows.map((r) => r.externalSensorId)).toEqual(['a_9', 'b_9']);
    expect(rows[0]!.name).toBe('Pump "A"\nsecond line');
  });

  it('a row of only separators or spaces is a blank row, not an empty Sensor', () => {
    const { rows } = parse(['SensorName,DisplayName', ' , ', 'a_9,Pump', ',']);
    expect(rows.map((r) => [r.line, r.externalSensorId])).toEqual([[3, 'a_9']]);
  });
});

describe('headers', () => {
  it('a header the importer does not know is reported and its cells are not read - the row takes the default instead', () => {
    const { rows, ignoredColumns, duplicateColumns } = parse(['SensorName,Dirction,Colour', 'a_9,bidirectional,red']);
    expect(ignoredColumns).toEqual(['Dirction', 'Colour']);
    expect(duplicateColumns).toEqual([]);
    expect(rows[0]!.errors).toEqual([]);
    expect(rows[0]!.direction).toBe('lowerisbetter');
  });

  it('a column given twice (also under two of its names) is reported as a duplicate, not as an unknown column; the first one is read', () => {
    const { rows, ignoredColumns, duplicateColumns } = parse(['SensorName,DisplayName,Name,RawLookback,Lookback', 'a_9,First,Second,10,20']);
    expect(duplicateColumns).toEqual(['Name', 'Lookback']);
    expect(ignoredColumns).toEqual([]);
    expect(rows[0]).toMatchObject({ name: 'First', rawLookback: 10 });
  });

  it('a sheet without the Sensor name column is refused as a whole, whatever else it has', () => {
    const { rows, fileErrors } = parse(['DisplayName,Direction,UnitCode', 'Pump,lowerisbetter,Cel']);
    expect(rows).toEqual([]);
    expect(fileErrors).toHaveLength(1);
    expect(fileErrors[0]).toMatch(/"sensorName" column/);
  });

  it('an empty header cell is skipped without a report, the cells below it are not read', () => {
    const { rows, ignoredColumns } = parse(['SensorName,,DisplayName', 'a_9,stray,Pump']);
    expect(ignoredColumns).toEqual([]);
    expect(rows[0]).toMatchObject({ externalSensorId: 'a_9', name: 'Pump' });
  });
});

describe('duplicate Sensor names', () => {
  it('flags every repetition with the line of the first one, also when only the case or the surrounding spaces differ', () => {
    const errors = errorsOf(['SensorName', 'twin_9', ' TWIN_9 ', 'other_9', 'twin_9']);
    expect(errors[0]).toBe('');
    expect(errors[1]).toMatch(/sensorName "TWIN_9" is repeated \(first on line 2\)/);
    expect(errors[2]).toBe('');
    expect(errors[3]).toMatch(/repeated \(first on line 2\)/);
  });

  it('flags a repeated name of a Sensor that already exists too (it would be updated twice)', () => {
    const errors = errorsOf(['SensorName,DisplayName', 'old_1,A', 'OLD_1,B']);
    expect(errors[1]).toMatch(/repeated \(first on line 2\)/);
  });
});

describe('invalid direction, unit and numbers', () => {
  it('names the field and the value of a direction it cannot read, for a new and for an existing Sensor', () => {
    const result = parse(['SensorName,Direction', 'new_9,up', 'old_1,higher']);
    expect(result.rows[0]!.issues).toEqual([expect.objectContaining({ field: 'direction', value: 'up' })]);
    expect(result.rows[1]!.issues).toEqual([expect.objectContaining({ field: 'direction', value: 'higher' })]);
  });

  it('refuses a scale that is not one of the API\'s, and a missing one only for a new Sensor', () => {
    const errors = errorsOf(['SensorName,RawScale,RawLookback', 'new_9,Fortnights,5', 'new_8,,5', 'old_1,,', 'old_1b,Fortnights,5'], NO_DEFAULTS);
    expect(errors[0]).toMatch(/rawScale "Fortnights" must be one of Days, Hours, Minutes, Seconds/);
    expect(errors[1]).toMatch(/rawScale is missing/);
    expect(errors[2]).toBe('');
    expect(errors[3]).toMatch(/rawScale "Fortnights"/);
  });

  it('refuses a lookback that is not a whole number above zero', () => {
    const errors = errorsOf(['SensorName,RawLookback', 'a_9,abc', 'b_9,0', 'c_9,-5', 'd_9,1.5', 'e_9,"1,5"', 'f_9,1 000', 'old_1,zero']);
    for (const [index, value] of ['abc', '0', '-5', '1.5', '1,5', '1 000', 'zero'].entries()) expect(errors[index]).toContain(`rawLookback "${value}" must be a whole number greater than zero.`);
  });

  it('refuses a min issue score outside 0..32767 or not whole, for a new and for an existing Sensor', () => {
    const errors = errorsOf(['SensorName,RawMinIssueScore', 'a_9,-1', 'b_9,32768', 'c_9,2.5', 'd_9,many', 'old_1,40000', 'e_9,0', 'f_9,32767']);
    for (const index of [0, 1, 2, 3, 4]) expect(errors[index]).toMatch(/rawMinIssueScore ".+" must be a whole number from 0 to 32767\./);
    expect(errors[5]).toBe('');
    expect(errors[6]).toBe('');
  });

  it('refuses a wrong or unknown unit of a known metric, also when an existing Sensor\'s unit cell is filled; an empty cell of an existing one is left alone', () => {
    const metric = CATALOG.metrics[0]!;
    const other = CATALOG.units.find((u) => u.code !== metric.unitCode)!.code;
    const existing = new Map<string, ExistingSensorInfo>([[`${metric.machineName}_1`, { direction: 'lowerisbetter' }]]);
    const run = (unit: string) => parseSensorTable(`SensorName,UnitCode\n${metric.machineName}_1,${unit}`, DEFAULTS, CATALOG, existing).rows[0]!;

    expect(run('furlong').issues).toEqual([expect.objectContaining({ field: 'unitCode', value: 'furlong', message: expect.stringMatching(/^Unknown unitCode/) })]);
    expect(run(other).issues).toEqual([expect.objectContaining({ field: 'unitCode', value: other, message: expect.stringContaining(`whose unitCode is '${metric.unitCode}'`) })]);
    expect(run('').issues).toEqual([]);
  });

  it('refuses values longer than the API\'s columns and names the column as the sheet calls it', () => {
    const errors = errorsOf(['SensorName,DisplayName,SensorType', `${'n'.repeat(101)},${'d'.repeat(201)},${'t'.repeat(101)}`]);
    expect(errors[0]).toMatch(/sensorName is longer than 100 characters\./);
    expect(errors[0]).toMatch(/displayName is longer than 200 characters\./);
    expect(errors[0]).toMatch(/sensorType is longer than 100 characters\./);
  });
});

describe('half-filled setpoint columns', () => {
  const header = 'SensorName,Direction,Target,Tolerance,TargetAbove,TargetBelow,ToleranceAbove,ToleranceBelow';

  it('a new one-sided Sensor with only a tolerance is refused on the target', () => {
    expect(fieldsOf([header, 'a_9,lowerisbetter,,0.5,,,,'])[0]).toEqual(['target']);
  });

  it('a new bidirectional Sensor with only tolerances is refused on the target and on each tolerance that has no target of its side', () => {
    expect(fieldsOf([header, 'a_9,bidirectional,,,,,1,2'])[0]).toEqual(['targetAbove', 'toleranceAbove', 'toleranceBelow']);
    // One side complete, the other only a tolerance: only that tolerance is refused.
    expect(fieldsOf([header, 'b_9,bidirectional,,,10,,1,2'])[0]).toEqual(['toleranceBelow']);
  });

  it('the columns of the other direction are refused and do not count as the row\'s target', () => {
    expect(fieldsOf([header, 'a_9,lowerisbetter,,,10,,1,'])[0]).toEqual(['targetAbove', 'toleranceAbove', 'target']);
    expect(fieldsOf([header, 'b_9,bidirectional,5,1,,,,'])[0]).toEqual(['target', 'tolerance', 'targetAbove']);
  });

  it('for a Sensor that exists a tolerance without a target is accepted here (its target is only known when the import runs), the other direction\'s columns are not', () => {
    expect(fieldsOf([header, 'old_1,,,0.5,,,,'])[0]).toEqual([]);
    expect(fieldsOf([header, 'both_1,,,,,,1,'])[0]).toEqual([]);
    expect(fieldsOf([header, 'old_1,,,,10,,,'])[0]).toEqual(['targetAbove']);
    expect(fieldsOf([header, 'both_1,,5,,,,,'])[0]).toEqual(['target']);
  });

  it('a value that is not a number or a negative tolerance is refused in every setpoint column', () => {
    expect(fieldsOf([header, 'a_9,lowerisbetter,five,-1,,,,'])[0]).toEqual(['target', 'tolerance', 'target']);
    expect(fieldsOf([header, 'b_9,bidirectional,,,1e,2,-0.1,-3'])[0]).toEqual(['targetAbove', 'toleranceAbove', 'toleranceBelow']);
  });

  it('with an unreadable direction only the direction and the cell values are judged (the side rules need a direction)', () => {
    expect(fieldsOf([header, 'a_9,sideways,,0.5,,,,'])[0]).toEqual(['direction']);
  });
});

describe('Calculate and Visible that are not true / false', () => {
  it('are refused for a new and for an existing Sensor, each on its own field with the value', () => {
    const { rows } = parse(['SensorName,Calculate,Visible', 'a_9,maybe,2', 'old_1,perhaps,-']);
    expect(rows[0]!.issues).toEqual([expect.objectContaining({ field: 'Calculate', value: 'maybe' }), expect.objectContaining({ field: 'Visible', value: '2' })]);
    expect(rows[1]!.issues).toEqual([expect.objectContaining({ field: 'Calculate', value: 'perhaps' }), expect.objectContaining({ field: 'Visible', value: '-' })]);
  });

  it('accept the words an Excel user types, in any case', () => {
    const { rows } = parse(['SensorName,Calculate,Visible', 'a_9,TRUE,Nem', 'b_9,igen,OFF', 'c_9,X,0']);
    expect(rows.map((r) => [r.errors.length, r.processingEnabled, r.visible])).toEqual([[0, true, false], [0, true, false], [0, true, false]]);
  });
});

describe('a row that names a Sensor the Device does not have', () => {
  it('is a NEW Sensor: an "update" sheet with a mistyped name is refused for the missing scale and lookback when the dialog has no defaults', () => {
    const { rows } = parse(['SensorName,Visible', 'old_1,false', 'old_l,false'], NO_DEFAULTS);
    expect(rows.map((r) => r.exists)).toEqual([true, false]);
    expect(rows[0]!.errors).toEqual([]);
    expect(rows[1]!.issues.map((i) => i.field)).toEqual(['rawScale', 'rawLookback']);
  });

  it('is a NEW Sensor that would be created when the dialog has defaults: nothing in the parser can tell a typo from a new name', () => {
    const { rows } = parse(['SensorName,Visible', 'old_l,false']);
    expect(rows[0]).toMatchObject({ exists: false, errors: [], rawScale: 'Seconds', rawLookback: 60 });
  });
});

describe('the sheet as a whole', () => {
  it('a header with only blank rows below it has no Sensor rows', () => {
    expect(parse(['SensorName,DisplayName', ' , ', '']).fileErrors.join(' ')).toMatch(/no Sensor rows/);
  });

  it('keeps every row\'s problems apart: one bad row does not hide the next one', () => {
    const errors = errorsOf(['SensorName,Direction,RawLookback,Calculate', 'a_9,up,0,maybe', 'b_9,lowerisbetter,5,true', 'c_9,down,5,true']);
    expect(errors[0]!.split(' | ')).toHaveLength(3);
    expect(errors[1]).toBe('');
    expect(errors[2]).toMatch(/direction "down"/);
  });
});
