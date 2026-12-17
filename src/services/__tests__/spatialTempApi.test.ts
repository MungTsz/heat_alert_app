jest.mock('../../config/spatialTempConfig', () => ({
  SPATIAL_TEMP_CONFIG: {
    baseUrl: 'http://api.test:8001',
    timeoutMs: 1000,
    forecastHorizonHours: 48,
  },
}));

import {
  currentDataHour,
  fetchPointSeries,
  fetchPointValue,
} from '../spatialTempApi';

const jsonResponse = (body: unknown) =>
  ({ ok: true, status: 200, json: () => Promise.resolve(body) }) as Response;

describe('spatialTempApi', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
  });

  it("reads a family's series from the key named after it", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 0,
        msg: null,
        unit: '%',
        ts: ['2026110407', '2026110408'],
        humidity: [81.2, 80.6],
      }),
    );

    await expect(
      fetchPointSeries('humidity', 22.3, 114.17, '2026110407', '2026110408'),
    ).resolves.toEqual({ ts: ['2026110407', '2026110408'], values: [81.2, 80.6] });

    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://api.test:8001/humidity/point?lat=22.3&lng=114.17&t0=2026110407&t1=2026110408',
    );
  });

  it('throws on status 1 even though the HTTP status is 200', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 1,
        msg: 'No temperature data found for the specified time range.',
        ts: null,
        temperature: null,
      }),
    );

    await expect(
      fetchPointValue('temperature', 22.3, 114.17, '2026110410'),
    ).rejects.toThrow('No temperature data found');
  });

  it('reads "now" as the current HK hour, rounded down (12:15 → 12:00)', () => {
    // 04:15 UTC = 12:15 HKT
    expect(currentDataHour(new Date(Date.UTC(2026, 10, 19, 4, 15)))).toBe(
      '2026111912',
    );
    // 15:59 UTC = 23:59 HKT, still the 23:00 hour of the same HK day
    expect(currentDataHour(new Date(Date.UTC(2026, 10, 19, 15, 59)))).toBe(
      '2026111923',
    );
  });
});
