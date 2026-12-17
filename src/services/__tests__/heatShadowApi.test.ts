// The config object is mutable, so one test can try an app-side factor.
jest.mock('../../config/heatShadowConfig', () => ({
  HEAT_SHADOW_CONFIG: {
    baseUrl: 'http://shadow.test:8765',
    timeoutMs: 1000,
    factor: null,
  },
}));

import {
  clipToShadedHeatFootprint,
  fetchShadedHeatIndexAt,
  fetchShadedHeatIndexSeries,
  fetchShadedHeatIndexTile,
  fetchShadedHeatIndexTimeseries,
} from '../heatShadowApi';
import { HEAT_SHADOW_CONFIG } from '../../config/heatShadowConfig';

const mockConfig = HEAT_SHADOW_CONFIG as { factor: number | null };

const jsonResponse = (body: unknown) =>
  ({ ok: true, status: 200, json: () => Promise.resolve(body) }) as Response;

const BOX = { lng0: 114.15, lat0: 22.275, lng1: 114.17, lat1: 22.29 };

// Shaped like the live API's answer at Central on a December morning: in
// shade at 09:00 (×1.7), in sun at 11:00, and an hour with no value.
const POINT_BODY = {
  status: 0,
  msg: null,
  unit: '°C',
  factor: 1.7,
  ts: ['2026121709', '2026121710', '2026121711'],
  heat_index: [33.0, null, 20.5],
  base_heat_index: [19.41, null, 20.5],
  shade: [1, null, 0],
  multiplier: [1.7, 1.0, 1.0],
};

describe('heatShadowApi', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
    mockConfig.factor = null;
  });

  it('reads the shaded heat index and its base, dropping hours without a value', async () => {
    fetchMock.mockResolvedValue(jsonResponse(POINT_BODY));

    await expect(
      fetchShadedHeatIndexSeries(22.2819, 114.1582, '2026121709', '2026121711'),
    ).resolves.toEqual({
      ts: ['2026121709', '2026121711'],
      values: [33.0, 20.5],
      baseValues: [19.41, 20.5],
    });
    // No factor sent by default: the server's SHADOW_FACTOR decides.
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://shadow.test:8765/v1/heat-shadow/point?lat=22.2819&lng=114.1582&t0=2026121709&t1=2026121711',
    );
  });

  it('gives one hour as shaded + base, and fails an hour with no value instead of using another', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ ...POINT_BODY, ts: ['2026121709'], heat_index: [33.0], base_heat_index: [19.41] }),
    );
    await expect(
      fetchShadedHeatIndexAt(22.2819, 114.1582, '2026121709'),
    ).resolves.toEqual({ heatIndexC: 33.0, baseHeatIndexC: 19.41 });

    fetchMock.mockResolvedValue(
      jsonResponse({ ...POINT_BODY, ts: ['2026121710'], heat_index: [null], base_heat_index: [null] }),
    );
    await expect(
      fetchShadedHeatIndexAt(22.2819, 114.1582, '2026121710'),
    ).rejects.toThrow('no heat index for 2026121710');
  });

  it('throws on status 1 even though the HTTP status is 200', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 1,
        msg: 'No heat index for 2026121713-2026121713 at this place',
      }),
    );
    await expect(
      fetchShadedHeatIndexAt(22.6, 114.6, '2026121713'),
    ).rejects.toThrow('No heat index');
  });

  it('fails a map box the server refuses, so the map shows no overlay rather than a wrong one', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 1,
        msg: 'Area too large for raw shade tiles (120 tiles); zoom in or build the coarse shade layers first',
      }),
    );
    await expect(fetchShadedHeatIndexTile('2026121713', BOX)).rejects.toThrow(
      'Area too large',
    );
  });

  it("trims a map box to this API's own footprint so no white out-of-data pixels are requested", async () => {
    jest.useFakeTimers().setSystemTime(new Date(Date.UTC(2026, 11, 17, 4, 15))); // 12:15 HKT
    // The footprint the live API answered with on 2026-12-17 — smaller than
    // the Spatial Temperature API's (east edge 114.50), whose extra strip
    // the Heat Shadow API paints white.
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 0,
        msg: null,
        ts: '2026121712',
        factor: 1.7,
        shade_date: '20260621',
        shade_time: '1200',
        resolution_m: 50,
        tiles: {
          lng0: 113.8315,
          lat0: 22.1489,
          lng1: 114.4441,
          lat1: 22.5664,
          url: ['http://hqlx124.ust.hk:8765/files/heat-shadow/full.png'],
        },
      }),
    );

    // Box sticking out past the east edge → clipped to it
    await expect(
      clipToShadedHeatFootprint({ lng0: 114.4, lat0: 22.3, lng1: 114.5, lat1: 22.4 }),
    ).resolves.toEqual({ lng0: 114.4, lat0: 22.3, lng1: 114.4441, lat1: 22.4 });

    // Box entirely outside → no data at all
    await expect(
      clipToShadedHeatFootprint({ lng0: 114.46, lat0: 22.3, lng1: 114.5, lat1: 22.4 }),
    ).resolves.toBeNull();

    // Read once, at the current hour, with no box, and reused.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://shadow.test:8765/v1/heat-shadow/area?ts=2026121712',
    );
    jest.useRealTimers();
  });

  it("requests a map PNG for the box and rewrites the server's own host to the configured one", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 0,
        msg: 'heat index taken at the area centre (no heat index grid available yet)',
        ts: '2026121714',
        factor: 1.7,
        shade_date: '20260621',
        shade_time: '1400',
        resolution_m: 0.5,
        tiles: {
          ...BOX,
          url: ['http://localhost:8765/files/heat-shadow/2026121714_ab12.png'],
        },
      }),
    );

    await expect(fetchShadedHeatIndexTile('2026121714', BOX)).resolves.toEqual({
      ts: '2026121714',
      uri: 'http://shadow.test:8765/files/heat-shadow/2026121714_ab12.png',
      bounds: [
        [22.29, 114.17],
        [22.275, 114.15],
      ],
    });
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://shadow.test:8765/v1/heat-shadow/area?ts=2026121714&lng0=114.15&lat0=22.275&lng1=114.17&lat1=22.29',
    );
  });

  it('returns one frame per hour for the animation', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 0,
        msg: null,
        factor: 1.7,
        bbox: {
          ...BOX,
          frames: [
            { ts: '2026121712', url: 'http://143.89.115.180:8765/files/heat-shadow/a.png' },
            { ts: '2026121713', url: 'http://143.89.115.180:8765/files/heat-shadow/b.png' },
          ],
        },
      }),
    );

    const frames = await fetchShadedHeatIndexTimeseries('2026121712', '2026121714', BOX);
    expect(frames.map(f => [f.ts, f.uri])).toEqual([
      ['2026121712', 'http://shadow.test:8765/files/heat-shadow/a.png'],
      ['2026121713', 'http://shadow.test:8765/files/heat-shadow/b.png'],
    ]);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://shadow.test:8765/v1/heat-shadow/area/timeseries?t0=2026121712&t1=2026121714&lng0=114.15&lat0=22.275&lng1=114.17&lat1=22.29',
    );
  });

  it('sends an app-side shadow factor on points, maps and animation alike', async () => {
    mockConfig.factor = 1.3;
    fetchMock.mockResolvedValueOnce(jsonResponse(POINT_BODY));
    await fetchShadedHeatIndexSeries(22.2819, 114.1582, '2026121709', '2026121711');
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ status: 0, msg: null, ts: '2026121714', tiles: { ...BOX, url: ['http://x/a.png'] } }),
    );
    await fetchShadedHeatIndexTile('2026121714', BOX);
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ status: 0, msg: null, bbox: { ...BOX, frames: [] } }),
    );
    await fetchShadedHeatIndexTimeseries('2026121712', '2026121714', BOX);

    fetchMock.mock.calls.forEach(([url]) => expect(url).toContain('factor=1.3'));
  });
});
