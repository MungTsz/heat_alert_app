// src/services/heatShadowApi.ts
import { HEAT_SHADOW_CONFIG } from '../config/heatShadowConfig';
import { currentDataHour } from './spatialTempApi';
import {
  AreaTile,
  GridApi,
  GridBounds,
  boundsParams,
  clipBounds,
  getGridJson,
  toAreaTile,
} from './gridApiClient';

// The Heat Shadow API: every heat index the app shows or alerts on (see
// heatShadowConfig.ts). Times are YYYYMMDDhh HK time on the same timeline as
// the Spatial Temperature API, so "now" is still currentDataHour().

// Hourly shaded heat index at one coordinate, with the heat index before
// shade beside it. `baseValues` exists only to explain the temperature vs
// heat index gap (humidity's share — shade is not humidity); it is never
// shown as a heat index or used for a level.
export type ShadedHeatIndexSeries = {
  ts: string[]; // YYYYMMDDhh, HKT
  values: number[]; // heat index adjusted for shade — what the app shows
  baseValues: number[]; // heat index before shade
};

export type ShadedHeatIndex = {
  heatIndexC: number;
  baseHeatIndexC: number;
};

// A function, not a constant, so the config is read at call time.
const api = (): GridApi => ({ label: 'Heat shadow API', ...HEAT_SHADOW_CONFIG });

// The factor goes on every request only when the app overrides it, so by
// default the server's SHADOW_FACTOR decides for points and maps alike.
const factorParams = (): Record<string, string> =>
  HEAT_SHADOW_CONFIG.factor ? { factor: String(HEAT_SHADOW_CONFIG.factor) } : {};

type PointResponse = {
  ts: string[];
  heat_index: (number | null)[];
  base_heat_index: (number | null)[];
};

// t0..t1 inclusive. The API types each hour's value as number | null; an
// hour without both numbers is dropped, like an hour the API skipped, so it
// leaves a gap in the chart instead of a 0 or a guess.
export const fetchShadedHeatIndexSeries = async (
  lat: number,
  lng: number,
  t0: string,
  t1: string,
): Promise<ShadedHeatIndexSeries> => {
  const data: PointResponse = await getGridJson(api(), '/v1/heat-shadow/point', {
    lat: lat.toString(),
    lng: lng.toString(),
    t0,
    t1,
    ...factorParams(),
  });
  const series: ShadedHeatIndexSeries = { ts: [], values: [], baseValues: [] };
  (data.ts ?? []).forEach((ts, i) => {
    const value = data.heat_index?.[i];
    const base = data.base_heat_index?.[i];
    if (typeof value !== 'number' || typeof base !== 'number') return;
    series.ts.push(ts);
    series.values.push(value);
    series.baseValues.push(base);
  });
  return series;
};

// One hour at one coordinate. Throws when that hour has no value, so the
// screen shows "--" rather than a neighbouring hour.
export const fetchShadedHeatIndexAt = async (
  lat: number,
  lng: number,
  ts: string,
): Promise<ShadedHeatIndex> => {
  const series = await fetchShadedHeatIndexSeries(lat, lng, ts, ts);
  const i = series.ts.indexOf(ts);
  if (i < 0) {
    throw new Error(`Heat shadow API returned no heat index for ${ts}`);
  }
  return { heatIndexC: series.values[i], baseHeatIndexC: series.baseValues[i] };
};

let footprintPromise: Promise<GridBounds> | null = null;

// The box this API has data for — its own, not the Spatial Temperature
// API's, which reaches further (east edge 114.50 vs 114.44 on 2026-12-17),
// so trimming to that one would still let white pixels through at the
// edges. Read from the API itself (an /area call with no box answers with
// the whole footprint) rather than hardcoded, and cached for the session
// since the grid doesn't move; a failed read is forgotten so the next map
// tries again.
const fetchFootprint = (): Promise<GridBounds> => {
  if (footprintPromise) return footprintPromise;
  const promise = getGridJson(api(), '/v1/heat-shadow/area', {
    ts: currentDataHour(),
    ...factorParams(),
  }).then(data => {
    const { lng0, lat0, lng1, lat1 } = data.tiles;
    return { lng0, lat0, lng1, lat1 };
  });
  footprintPromise = promise;
  promise.catch(() => {
    footprintPromise = null;
  });
  return promise;
};

// Trims a map box to this API's footprint before requesting a PNG (see
// clipBounds for why). null = the box has no data at all.
export const clipToShadedHeatFootprint = async (
  bounds: GridBounds,
): Promise<GridBounds | null> => clipBounds(bounds, await fetchFootprint());

// Coloured PNG (same NWS colours as the app) for one hour. Detail follows
// the box size on the server (0.5 m for a street, a coarse layer for the
// whole of Hong Kong). Bounds are required: callers always trim to the
// footprint first, and the no-box form is only how the footprint is read.
export const fetchShadedHeatIndexTile = async (
  ts: string,
  bounds: GridBounds,
): Promise<AreaTile> => {
  const data = await getGridJson(api(), '/v1/heat-shadow/area', {
    ts,
    ...boundsParams(bounds),
    ...factorParams(),
  });
  return toAreaTile(api(), data.ts, data.tiles, data.tiles.url[0]);
};

// One PNG per hour t0..t1 for the same box, for the map's Play Forecast in
// one request. Hours without a heat index are simply absent.
export const fetchShadedHeatIndexTimeseries = async (
  t0: string,
  t1: string,
  bounds: GridBounds,
): Promise<AreaTile[]> => {
  const data = await getGridJson(api(), '/v1/heat-shadow/area/timeseries', {
    t0,
    t1,
    ...boundsParams(bounds),
    ...factorParams(),
  });
  return data.bbox.frames.map((frame: { ts: string; url: string }) =>
    toAreaTile(api(), frame.ts, data.bbox, frame.url),
  );
};
