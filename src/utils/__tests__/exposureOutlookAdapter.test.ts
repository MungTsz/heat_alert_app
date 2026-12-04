import { adaptOutlook, adaptRoutine } from '../exposureOutlookAdapter';
import { ExposureOutlookItemWire } from '../../types/exposureOutlook';

const DATE = '2026-12-05';

// Shaped like the backend's own answers (docs/API.md "Read the outlook";
// fields the app doesn't read left out).
const stay = (overrides: Partial<ExposureOutlookItemWire> = {}): ExposureOutlookItemWire => ({
  id: 'stay-weekend-00-01e6abba',
  day_type: 'weekend',
  kind: 'stay',
  io: 'Office',
  hour_start: '00',
  departure: null,
  arrival: null,
  road_names: ['WANG CHIN STREET'],
  occurrences: 4,
  observed_days: 4,
  hour: '00',
  lead_hours: 12.55,
  usual: { occurrences: 4, p25: 2.79, p50: 3.05, p75: 3.47 },
  expected: 3.12,
  level: 'usual',
  unavailable_reason: null,
  ...overrides,
});

const trip = (overrides: Partial<ExposureOutlookItemWire> = {}): ExposureOutlookItemWire => ({
  id: 'trip-weekend-1315-334e07aa',
  day_type: 'weekend',
  kind: 'route',
  io: 'MTR',
  hour_start: '13',
  departure: '13:15',
  arrival: '13:58',
  road_names: ['', 'NATHAN ROAD', 'PRINCE EDWARD ROAD WEST'],
  occurrences: 4,
  observed_days: 4,
  hour: null,
  lead_hours: 25.8,
  usual: { occurrences: 3, p25: 1.1, p50: 1.3, p75: 1.5 },
  expected: 2.4,
  level: 'much_higher',
  unavailable_reason: null,
  ...overrides,
});

describe('adaptOutlook', () => {
  it('maps a ready outlook in time order: stays by their hour, trips by their departure', () => {
    const outlook = adaptOutlook(
      {
        pid: 'synthetic',
        date: DATE,
        day_type: 'weekend',
        status: 'ready',
        as_of: '2026-12-04',
        computed_at: '2026-12-04T03:27:02.289340Z',
        items: [trip(), stay()],
        summary: { counts: { usual: 1, much_higher: 1 }, highest: 'much_higher' },
      },
      DATE,
    );
    expect(outlook).toMatchObject({
      date: DATE,
      status: 'ready',
      dayType: 'weekend',
      asOf: '2026-12-04',
      computedAtMs: Date.UTC(2026, 11, 4, 3, 27, 2, 289),
      progress: null,
    });
    expect(outlook.items).toEqual([
      {
        hour: 0,
        kind: 'stay',
        io: 'Office',
        // A stay's road is only the road near it: the row says "Office".
        road: null,
        leadHours: 12.55,
        usual: { p25: 2.79, p50: 3.05, p75: 3.47 },
        usualDays: 4,
        expected: 3.12,
        level: 'usual',
      },
      {
        hour: 13,
        kind: 'route',
        io: 'MTR',
        // The first non-empty road name.
        road: 'NATHAN ROAD',
        leadHours: 25.8,
        usual: { p25: 1.1, p50: 1.3, p75: 1.5 },
        usualDays: 3,
        expected: 2.4,
        level: 'much_higher',
      },
    ]);
  });

  it('makes an item "unavailable" whenever its numbers are missing, whatever level was sent', () => {
    const { items } = adaptOutlook(
      {
        status: 'ready',
        items: [
          stay({ hour: '08', expected: null, level: 'higher', unavailable_reason: 'too_far' }),
          stay({ hour: '09', usual: { occurrences: 0, p25: null, p50: null, p75: null }, level: 'much_higher' }),
          stay({ hour: '10', level: 'scary' }),
        ],
      },
      DATE,
    );
    expect(items.map(i => i.level)).toEqual(['unavailable', 'unavailable', 'unavailable']);
    expect(items[1].usual).toBeNull();
  });

  it('reads an unknown status as an error and keeps the asked-for date', () => {
    const outlook = adaptOutlook({ status: 'thinking' }, DATE);
    expect(outlook.status).toBe('error');
    expect(outlook.date).toBe(DATE);
    expect(outlook.asOf).toBeNull();
    expect(outlook.items).toEqual([]);
  });

  it('never carries rows on an outlook that isn’t ready', () => {
    const outlook = adaptOutlook({ status: 'computing', items: [stay()] }, DATE);
    expect(outlook.items).toEqual([]);
  });

  it('drops items whose time can’t be read and maps unknown io / kind safely', () => {
    const { items } = adaptOutlook(
      {
        status: 'ready',
        items: [
          stay({ hour: '25', hour_start: null }),
          trip({ departure: null, hour_start: null }),
          stay({ hour: '06', io: 'Hovercraft', kind: 'teleport' }),
        ],
      },
      DATE,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ hour: 6, io: 'Outdoor', kind: 'stay', road: null });
  });

  it('names a trip without any road by its io type (road null)', () => {
    const { items } = adaptOutlook({ status: 'ready', items: [trip({ road_names: [] })] }, DATE);
    expect(items[0].road).toBeNull();
  });
});

describe('adaptRoutine', () => {
  it('maps status, progress and items', () => {
    expect(
      adaptRoutine({
        pid: 'local-device',
        as_of: '2026-12-04',
        status: 'learning',
        day_type: 'weekend',
        progress: { observed_days: 1, days_needed: 4 },
        items: [
          { kind: 'route', io: 'Outdoor', hour_start: '15', departure: '15:20', road_names: ['TAI TAM ROAD'] },
          { kind: 'stay', io: 'Home', hour_start: '09' },
        ],
      }),
    ).toEqual({
      status: 'learning',
      dayType: 'weekend',
      progress: { daysSeen: 1, daysNeeded: 4 },
      items: [
        { hour: 9, kind: 'stay', io: 'Home', road: null },
        { hour: 15, kind: 'route', io: 'Outdoor', road: 'TAI TAM ROAD' },
      ],
    });
  });

  it('drops a malformed progress and reads an unknown status as an error', () => {
    expect(adaptRoutine({ status: 'stale', progress: { observed_days: 8 } }).progress).toBeNull();
    expect(adaptRoutine({ status: '??' }).status).toBe('error');
  });
});
