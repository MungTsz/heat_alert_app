// src/services/spatialTempApi.ts
import { SPATIAL_TEMP_CONFIG } from '../config/spatialTempConfig';
import { toHkTimestamp } from '../utils/hkDate';
import { GridApi, getGridJson } from './gridApiClient';

// The Spatial Temperature API — temperature and humidity only (context next
// to the heat index). Every heat index, number or map, comes from the Heat
// Shadow API (heatShadowApi.ts). The API's own 'heat-index' family is
// deliberately not a family here, so the unshaded heat index can't be
// fetched as a stand-in by accident.
export type SpatialTempFamily = 'temperature' | 'humidity';

export type PointSeries = {
  ts: string[]; // YYYYMMDDhh, HKT
  values: number[];
};

// A function, not a constant, so the config is read at call time.
const api = (): GridApi => ({ label: 'Spatial temp API', ...SPATIAL_TEMP_CONFIG });

// The hour every "now" value is read at: the phone's HK clock rounded down
// to the hour (12:15 → the 12:00 data); every later hour is forecast. The
// API serves one continuous hourly timeline — past hours and about 8 days
// of forecast — so /latest is now the *end of the forecast*, never "now",
// and must not be used as an anchor. If the current hour is missing, the
// lookup fails (status 1) and the screen shows "--" rather than an older
// or later hour standing in for it. The Heat Shadow API reads the same
// forecast files, so this is "now" for heat index too.
export const currentDataHour = (now: Date = new Date()): string =>
  toHkTimestamp(now);

// Hourly series at one coordinate, t0..t1 inclusive (YYYYMMDDhh, HKT).
// /point returns the series under the family's own name.
export const fetchPointSeries = async (
  family: SpatialTempFamily,
  lat: number,
  lng: number,
  t0: string,
  t1: string,
): Promise<PointSeries> => {
  const data = await getGridJson(api(), `/${family}/point`, {
    lat: lat.toString(),
    lng: lng.toString(),
    t0,
    t1,
  });
  return { ts: data.ts, values: data[family] };
};

// Single value at one coordinate for one hour.
export const fetchPointValue = async (
  family: SpatialTempFamily,
  lat: number,
  lng: number,
  ts: string,
): Promise<number> => {
  const { values } = await fetchPointSeries(family, lat, lng, ts, ts);
  if (typeof values?.[0] !== 'number') {
    throw new Error(`Spatial temp API returned no ${family} value for ${ts}`);
  }
  return values[0];
};
