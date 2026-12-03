import { adaptOutlook, adaptRoutine } from '../exposureOutlookAdapter';

const DATE = '2026-12-04';

describe('adaptOutlook', () => {
  it('maps a ready outlook, in time order', () => {
    const outlook = adaptOutlook(
      {
        date: DATE,
        status: 'ready',
        day_type: 'weekday',
        computed_at: '2026-12-03T18:05:00+08:00',
        items: [
          {
            hour: 12,
            kind: 'route',
            io: 'Outdoor',
            road: 'NATHAN ROAD',
            lead_hours: 18,
            usual: { p25: 1, p50: 1.2, p75: 1.4, days: 9 },
            expected: 2,
            level: 'much_higher',
          },
          {
            hour: 7,
            kind: 'stay',
            io: 'Home',
            place: 'Home',
            usual: { p25: 0.5, p50: 0.6, p75: 0.7 },
            expected: 0.6,
            level: 'usual',
          },
        ],
      },
      DATE,
    );
    expect(outlook.status).toBe('ready');
    expect(outlook.dayType).toBe('weekday');
    expect(outlook.computedAtMs).toBe(Date.UTC(2026, 11, 3, 10, 5));
    expect(outlook.items.map(i => i.hour)).toEqual([7, 12]);
    expect(outlook.items[1]).toEqual({
      hour: 12,
      kind: 'route',
      io: 'Outdoor',
      place: null,
      road: 'NATHAN ROAD',
      leadHours: 18,
      usual: { p25: 1, p50: 1.2, p75: 1.4 },
      usualDays: 9,
      expected: 2,
      level: 'much_higher',
    });
  });

  it('reads the usual range in flat form too', () => {
    const { items } = adaptOutlook(
      {
        status: 'ready',
        items: [
          { hour: 8, io: 'Office', usual_p25: 1, usual_p50: 2, usual_p75: 3, usual_days: 7, expected: 2, level: 'usual' },
        ],
      },
      DATE,
    );
    expect(items[0].usual).toEqual({ p25: 1, p50: 2, p75: 3 });
    expect(items[0].usualDays).toBe(7);
  });

  it('makes an item "unavailable" whenever its numbers are missing, whatever level was sent', () => {
    const { items } = adaptOutlook(
      {
        status: 'ready',
        items: [
          { hour: 8, io: 'MTR', expected: null, usual: { p25: 1, p50: 2, p75: 3 }, level: 'higher' },
          { hour: 9, io: 'MTR', expected: 2, usual: null, level: 'much_higher' },
          { hour: 10, io: 'MTR', expected: 2, usual: { p25: 1, p50: 2, p75: 3 }, level: 'scary' },
        ],
      },
      DATE,
    );
    expect(items.map(i => i.level)).toEqual(['unavailable', 'unavailable', 'unavailable']);
  });

  it('reads an unknown status as an error and keeps the asked-for date', () => {
    const outlook = adaptOutlook({ status: 'thinking' }, DATE);
    expect(outlook.status).toBe('error');
    expect(outlook.date).toBe(DATE);
    expect(outlook.items).toEqual([]);
  });

  it('never carries rows on an outlook that isn’t ready', () => {
    const outlook = adaptOutlook(
      {
        status: 'computing',
        items: [{ hour: 8, io: 'Home', usual: { p25: 1, p50: 2, p75: 3 }, expected: 2, level: 'usual' }],
      },
      DATE,
    );
    expect(outlook.items).toEqual([]);
  });

  it('reads learning progress, dropping a malformed one', () => {
    expect(
      adaptOutlook({ status: 'learning', progress: { days_seen: 4, days_needed: 6 } }, DATE).progress,
    ).toEqual({ daysSeen: 4, daysNeeded: 6 });
    expect(adaptOutlook({ status: 'learning', progress: { days_seen: 4 } }, DATE).progress).toBeNull();
  });

  it('drops items with an impossible hour and maps unknown io / kind safely', () => {
    const { items } = adaptOutlook(
      {
        status: 'ready',
        items: [
          { hour: 25, io: 'Home', level: 'usual' },
          { hour: 6, io: 'Hovercraft', kind: 'teleport', level: 'usual' },
        ],
      },
      DATE,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ hour: 6, io: 'Outdoor', kind: 'stay' });
  });
});

describe('adaptRoutine', () => {
  it('maps status, progress and items', () => {
    expect(
      adaptRoutine({
        status: 'learning',
        day_type: 'weekend',
        progress: { days_seen: 1, days_needed: 4 },
        items: [{ hour: 15, kind: 'route', io: 'Outdoor', road: 'X' }],
      }),
    ).toEqual({
      status: 'learning',
      dayType: 'weekend',
      progress: { daysSeen: 1, daysNeeded: 4 },
      items: [{ hour: 15, kind: 'route', io: 'Outdoor', place: null, road: 'X' }],
    });
    expect(adaptRoutine({ status: '??' }).status).toBe('error');
  });
});
