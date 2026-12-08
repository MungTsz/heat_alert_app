const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
      return Promise.resolve();
    }),
  },
}));

jest.mock('../../data/exposure', () => ({
  exposureDataProvider: { getHourlyReport: jest.fn(), deleteDay: jest.fn() },
}));

import {
  deleteHistoryDay,
  getTrackingDeletedBeforeMs,
  refreshHistoryCache,
  getCachedDailyExposureHistory,
} from '../exposureHistoryService';
import { toHkDateKey } from '../../utils/hkDate';
import { exposureDataProvider } from '../../data/exposure';
import { ExposureReport, ExposureSegmentResult } from '../../types/exposure';

const mockedGetHourlyReport = exposureDataProvider.getHourlyReport as jest.Mock;
const mockedDeleteDay = exposureDataProvider.deleteDay as jest.Mock;

const segment = (startTime: number, exposure: number): ExposureSegmentResult => ({
  startTime,
  endTime: startTime + 3600000,
  lat: 22.3,
  inHk: true,
  lon: 114.2,
  exposure,
  io: 'Outdoor',
});

const reportFrom = (segments: ExposureSegmentResult[]): ExposureReport => ({
  totalExposure: segments.reduce((s, x) => s + x.exposure, 0),
  segments,
  timeRangeStart: segments[0]?.startTime ?? 0,
  timeRangeEnd: segments[segments.length - 1]?.endTime ?? 0,
  pointCount: segments.length,
});

describe('exposureHistoryService', () => {
  beforeEach(() => {
    mockStore.clear();
    mockedGetHourlyReport.mockReset();
    mockedDeleteDay.mockReset();
  });

  it('fetches, day-slices, and caches the backend report', async () => {
    mockedGetHourlyReport.mockResolvedValue(
      reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 5)]),
    );

    const history = await refreshHistoryCache('local-device');

    expect(mockedGetHourlyReport).toHaveBeenCalledWith('local-device');
    expect(history).toHaveLength(1);
    expect(history[0].date).toBe('2026-09-07');
    expect(history[0].report.totalExposure).toBe(5);
  });

  it('getCachedDailyExposureHistory reads the cache without calling the backend', async () => {
    mockedGetHourlyReport.mockResolvedValue(
      reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 5)]),
    );
    await refreshHistoryCache('local-device');
    mockedGetHourlyReport.mockClear();

    const cached = await getCachedDailyExposureHistory('local-device');

    expect(mockedGetHourlyReport).not.toHaveBeenCalled();
    expect(cached).toHaveLength(1);
    expect(cached[0].report.totalExposure).toBe(5);
  });

  it('keeps a named device\'s cache separate from the live device\'s', async () => {
    mockedGetHourlyReport.mockResolvedValueOnce(
      reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 5)]),
    );
    await refreshHistoryCache('local-device');

    mockedGetHourlyReport.mockResolvedValueOnce(
      reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 3)]),
    );
    await refreshHistoryCache('device-abc');

    expect((await getCachedDailyExposureHistory('local-device'))[0].report.totalExposure).toBe(5);
    expect((await getCachedDailyExposureHistory('device-abc'))[0].report.totalExposure).toBe(3);
  });

  it('deleting the owner’s today stops tracking from sending today’s earlier pings again', async () => {
    mockedDeleteDay.mockResolvedValue(undefined);
    mockedGetHourlyReport.mockResolvedValue(reportFrom([]));
    expect(await getTrackingDeletedBeforeMs()).toBe(0);

    // A past day, or someone else's today, leaves tracking alone.
    await deleteHistoryDay('local-device', '2020-01-01');
    await deleteHistoryDay('person-1', toHkDateKey());
    expect(await getTrackingDeletedBeforeMs()).toBe(0);

    const before = Date.now();
    await deleteHistoryDay('local-device', toHkDateKey());
    expect(await getTrackingDeletedBeforeMs()).toBeGreaterThanOrEqual(before);
  });

  it('deleteHistoryDay deletes on the backend, then re-caches without that day', async () => {
    mockedGetHourlyReport.mockResolvedValueOnce(
      reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 5), segment(Date.UTC(2026, 8, 8, 2, 0), 3)]),
    );
    await refreshHistoryCache('device-abc');
    mockedDeleteDay.mockResolvedValue(undefined);
    mockedGetHourlyReport.mockResolvedValueOnce(reportFrom([segment(Date.UTC(2026, 8, 8, 2, 0), 3)]));

    const history = await deleteHistoryDay('device-abc', '2026-09-07');

    expect(mockedDeleteDay).toHaveBeenCalledWith('device-abc', '2026-09-07');
    expect(history.map(entry => entry.date)).toEqual(['2026-09-08']);
    expect((await getCachedDailyExposureHistory('device-abc')).map(entry => entry.date)).toEqual([
      '2026-09-08',
    ]);
  });

  it('deleteHistoryDay leaves the cache alone when the backend delete fails', async () => {
    mockedGetHourlyReport.mockResolvedValueOnce(reportFrom([segment(Date.UTC(2026, 8, 7, 2, 0), 5)]));
    await refreshHistoryCache('device-abc');
    mockedDeleteDay.mockRejectedValue(new Error('offline'));

    await expect(deleteHistoryDay('device-abc', '2026-09-07')).rejects.toThrow('offline');
    expect(await getCachedDailyExposureHistory('device-abc')).toHaveLength(1);
  });

  it('returns an empty cache before any refresh has happened', async () => {
    expect(await getCachedDailyExposureHistory('never-fetched')).toEqual([]);
  });
});
