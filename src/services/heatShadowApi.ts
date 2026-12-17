// src/services/heatShadowApi.ts
import { HEAT_SHADOW_CONFIG } from '../config/heatShadowConfig';
import {
  AreaTile,
  GridApi,
  GridBounds,
  boundsParams,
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

// Coloured PNG (same NWS colours as the app) for one hour. Bounds are
// required, unlike the Spatial Temperature API: the whole of Hong Kong at
// daytime needs the server's coarse shade layers, and callers always trim
// to the data footprint first anyway. A box too large for the server comes
// back as status 1 ("Area too large…") and the map simply has no overlay.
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
