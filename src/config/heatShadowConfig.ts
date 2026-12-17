import Config from 'react-native-config';

// The Heat Shadow API — the heat index adjusted for shade at 0.5 m
// (heat index × (1 + shade fraction × (factor − 1))). It is the single
// source of every heat index the app shows or alerts on: the card, places,
// tapped map points, the heat map layer and its animation, the forecast
// chart and the alert engine. It reads its base heat index (~200 m grid)
// from the same forecast NetCDF files as the Spatial Temperature API, so the
// two share one hourly timeline and the same base numbers; temperature and
// humidity (context only) still come from the Spatial Temperature API
// (spatialTempConfig.ts). No fallback to the unshaded heat index on
// purpose: mixing the two would let the card, map and alerts disagree.
//
// Override the server with HEAT_SHADOW_API_BASE_URL (e.g. through an SSH
// tunnel + adb reverse). The default is the server's host name (it writes
// the same one into its PNG urls), not its IP, so a new address only needs
// a DNS change.
export const HEAT_SHADOW_CONFIG = {
  baseUrl: Config.HEAT_SHADOW_API_BASE_URL || 'http://hqlx124.ust.hk:8765',
  timeoutMs: Number(Config.HEAT_SHADOW_API_TIMEOUT_MS) || 20000,
  // The multiplier for a place in full shade. null = leave it out and use
  // the server's own SHADOW_FACTOR, so the factor is tuned in one place;
  // set HEAT_SHADOW_FACTOR only to try another value from the app. Every
  // request (points, maps, animation) sends the same value, so numbers and
  // colours always agree.
  factor: Number(Config.HEAT_SHADOW_FACTOR) || null,
};
