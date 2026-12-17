// src/services/gridApiClient.ts
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import { MapOverlayBounds } from '../types/mapSettings';

// The request rules shared by the two HKUST grid APIs — the Spatial
// Temperature API (spatialTempApi.ts) and the Heat Shadow API
// (heatShadowApi.ts). The Heat Shadow API deliberately copies the Spatial
// Temperature API's conventions (HTTP 200 + a `status` field, YYYYMMDDhh HK
// times, `tiles` / `bbox.frames` PNG responses), so both go through this one
// client instead of two copies drifting apart.

// Which server a request goes to. Read from the caller's config object at
// call time (not captured at import), so tests can mock each config file.
export type GridApi = {
  label: string; // for logs and error messages, e.g. "Heat shadow API"
  baseUrl: string;
  timeoutMs: number;
};

export type GridBounds = {
  lng0: number;
  lat0: number;
  lng1: number;
  lat1: number;
};

export type AreaTile = {
  ts: string;
  uri: string;
  bounds: MapOverlayBounds;
};

// Every JSON endpoint answers HTTP 200 and signals errors via status !== 0,
// so the HTTP code alone can't be trusted. A non-null msg on success is a
// note (e.g. "Partially out of bound", "no shade data for this hour") —
// worth logging, not failing on.
export const getGridJson = async (
  api: GridApi,
  path: string,
  params: Record<string, string> = {},
) => {
  const query = new URLSearchParams(params).toString();
  const url = `${api.baseUrl}${path}${query ? `?${query}` : ''}`;
  const response = await fetchWithTimeout(url, {}, api.timeoutMs);
  if (!response.ok) {
    throw new Error(`${api.label} ${path} failed: HTTP ${response.status}`);
  }
  const data = await response.json();
  if (data.status !== 0) {
    throw new Error(data.msg ?? `${api.label} ${path} failed`);
  }
  if (data.msg) console.log(`${api.label} ${path} note:`, data.msg);
  return data;
};

export const boundsParams = (bounds: GridBounds): Record<string, string> => ({
  lng0: bounds.lng0.toString(),
  lat0: bounds.lat0.toString(),
  lng1: bounds.lng1.toString(),
  lat1: bounds.lat1.toString(),
});

// Trims a map box to an API's data footprint. Both APIs paint any part of a
// box outside their footprint as opaque white pixels, which would lay a
// white veil over the map when zoomed out or panned to the edge — trimming
// first means the server never draws them. null = the box has no data.
export const clipBounds = (
  bounds: GridBounds,
  footprint: GridBounds,
): GridBounds | null => {
  const clipped = {
    lng0: Math.max(bounds.lng0, footprint.lng0),
    lat0: Math.max(bounds.lat0, footprint.lat0),
    lng1: Math.min(bounds.lng1, footprint.lng1),
    lat1: Math.min(bounds.lat1, footprint.lat1),
  };
  return clipped.lng0 < clipped.lng1 && clipped.lat0 < clipped.lat1
    ? clipped
    : null;
};

// The server bakes its own host into PNG urls (http://localhost:8000/... when
// reached through a tunnel), which the phone can't resolve if we reach it
// on a different host/port — so keep only the path and join it to our
// configured base URL.
const toAppReachableUrl = (api: GridApi, serverUrl: string): string =>
  serverUrl.replace(/^https?:\/\/[^/]+/, api.baseUrl);

export const toAreaTile = (
  api: GridApi,
  ts: string,
  box: GridBounds,
  url: string,
): AreaTile => ({
  ts,
  uri: toAppReachableUrl(api, url),
  bounds: [
    [box.lat1, box.lng1], // northEast
    [box.lat0, box.lng0], // southWest
  ],
});
