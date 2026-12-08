import {
  aqhiEquivalentOf,
  dayExposureOf,
  exposureLevelOf,
  persistentExposureFor,
  persistentWarnLevelFor,
} from '../exposureLevel';
import { AQHI_PERCENT_AR_UPPER, EXPOSURE_LEVEL_CONFIG } from '../../config/exposureLevelConfig';
import { AlertPerson } from '../../types/alerts';
import { DailyExposureEntry, ExposureReport, ExposureSegmentResult } from '../../types/exposure';

const ADULT: AlertPerson = { ageBand: 'adult', hasAsthma: false };
const OLDER: AlertPerson = { ageBand: 'older', hasAsthma: false };
const ASTHMA: AlertPerson = { ageBand: 'adult', hasAsthma: true };
const TODAY = '2026-12-08';
const HOUR = 60 * 60 * 1000;

// HK midnight of a date = 16:00 UTC the day before.
const hkMidnight = (date: string) => Date.parse(`${date}T00:00:00+08:00`);

// A day of `hours` one-hour stays, each at `percentAr` (so the day's
// average is exactly that), starting at midnight HK.
const day = (date: string, percentAr: number, hours = 24, extra: Partial<ExposureSegmentResult> = {}): DailyExposureEntry => {
  const segments: ExposureSegmentResult[] = Array.from({ length: hours }, (_, h) => ({
    startTime: hkMidnight(date) + h * HOUR,
    endTime: hkMidnight(date) + (h + 1) * HOUR,
    lat: 22.3,
    lon: 114.2,
    exposure: percentAr,
    io: 'Home',
    inHk: true,
    kind: 'stay',
    ...extra,
  }));
  const report: ExposureReport = {
    totalExposure: percentAr * hours,
    segments,
    timeRangeStart: segments[0].startTime,
    timeRangeEnd: segments[segments.length - 1].endTime,
    pointCount: segments.length,
  };
  return { date, report, updatedAt: 0 };
};

describe('exposure levels on the AQHI steps', () => {
  it('uses EPD’s %AR bands, each lower bound exclusive', () => {
    expect(aqhiEquivalentOf(0)).toBe(1);
    expect(aqhiEquivalentOf(1.87)).toBe(1);
    expect(aqhiEquivalentOf(1.88)).toBe(2);
    expect(aqhiEquivalentOf(5.6)).toBe(3);
    expect(aqhiEquivalentOf(5.61)).toBe(4);
    expect(aqhiEquivalentOf(11.2)).toBe(6);
    expect(aqhiEquivalentOf(12.81)).toBe(7);
    expect(aqhiEquivalentOf(19.21)).toBe(10);
    expect(aqhiEquivalentOf(19.22)).toBe(11);
    expect(AQHI_PERCENT_AR_UPPER).toHaveLength(10);
  });

  it('names the level and colour exactly as the app classifies an AQHI reading', () => {
    expect(exposureLevelOf(3.86)).toMatchObject({ aqhi: 3, aqhiLabel: '3', level: 'Low' });
    expect(exposureLevelOf(6.7)).toMatchObject({ aqhi: 4, level: 'Moderate' });
    expect(exposureLevelOf(11.5)).toMatchObject({ aqhi: 7, level: 'High' });
    expect(exposureLevelOf(13)).toMatchObject({ aqhi: 8, level: 'Very High' });
    expect(exposureLevelOf(25)).toMatchObject({ aqhi: 11, aqhiLabel: '10+', level: 'Serious' });
  });
});

describe('dayExposureOf', () => {
  it('averages over scored time in Hong Kong only', () => {
    const entry = day('2026-12-07', 4, 20);
    // Four hours outside Hong Kong and two the backend couldn't score.
    entry.report.segments.push(
      ...day('2026-12-07', 0, 4, { inHk: false }).report.segments,
      ...day('2026-12-07', 0, 2).report.segments,
    );
    const result = dayExposureOf('2026-12-07', entry.report);
    expect(result.scoredHours).toBeCloseTo(20);
    expect(result.percentArPerHour).toBeCloseTo(4);
    expect(result.complete).toBe(true);
  });

  it('calls a day with too few hours incomplete', () => {
    const result = dayExposureOf(TODAY, day(TODAY, 4, EXPOSURE_LEVEL_CONFIG.minHoursPerDay - 1).report);
    expect(result.complete).toBe(false);
  });
});

describe('persistentExposureFor', () => {
  it('warns a general adult from High, and someone more at risk one level earlier, from Moderate', () => {
    expect(persistentWarnLevelFor(ADULT)).toBe('High');
    expect(persistentWarnLevelFor(OLDER)).toBe('Moderate');
    expect(persistentWarnLevelFor(ASTHMA)).toBe('Moderate');
  });

  it('warns on the second high day in a row', () => {
    const one = [day('2026-12-06', 4), day('2026-12-07', 6.8)];
    expect(persistentExposureFor(one, OLDER, TODAY).warn).toBe(false);

    const two = [day('2026-12-06', 6.2), day('2026-12-07', 7.2)];
    const result = persistentExposureFor(two, OLDER, TODAY);
    expect(result.warn).toBe(true);
    expect(result.days.map(d => d.date)).toEqual(['2026-12-06', '2026-12-07']);
    expect(result.percentArPerHour).toBeCloseTo(6.7);
    expect(result.level).toMatchObject({ level: 'Moderate', aqhi: 4 });
  });

  it('never warns a general adult about Moderate days', () => {
    const days = [day('2026-12-05', 8), day('2026-12-06', 9), day('2026-12-07', 10)];
    expect(persistentExposureFor(days, ADULT, TODAY).warn).toBe(false);
    expect(persistentExposureFor(days, OLDER, TODAY).warn).toBe(true);
  });

  it('counts back from yesterday: today isn’t over, and a gap or half-tracked day ends the streak', () => {
    // Today high, yesterday high, the day before missing.
    expect(persistentExposureFor([day('2026-12-07', 7), day(TODAY, 9)], OLDER, TODAY).days).toHaveLength(1);
    // A half-tracked day in between.
    const halfTracked = [day('2026-12-05', 7), day('2026-12-06', 7, 6), day('2026-12-07', 7)];
    expect(persistentExposureFor(halfTracked, OLDER, TODAY).warn).toBe(false);
  });

  it('says where most of it came from', () => {
    const walk = day('2026-12-07', 9, 24);
    // 11AM's hour is a walk on Nathan Road with three times the exposure.
    const eleven = walk.report.segments[11];
    Object.assign(eleven, { io: 'Outdoor', kind: 'route', roadName: 'NATHAN ROAD', exposure: 27 });
    const result = persistentExposureFor([day('2026-12-06', 9), walk], OLDER, TODAY);
    expect(result.source).toEqual({ hour: 11, io: 'Outdoor', kind: 'route', road: 'NATHAN ROAD' });
  });
});
