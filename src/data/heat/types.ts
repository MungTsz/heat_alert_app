export type Coordinates = {
  latitude: number;
  longitude: number;
};

// Temperature, RH and heat index at one place for one data hour. All come
// straight from the APIs — the heat index is never derived on-device, so
// every screen shows the same number the map and alerts are based on.
export type HeatConditions = {
  ts: string; // YYYYMMDDhh, HKT — the data hour, not the phone's clock
  temperatureC: number;
  relativeHumidityPct: number;
  // Heat index adjusted for shade (Heat Shadow API) — the heat index the
  // app shows, colours and alerts on.
  heatIndexC: number;
  // Heat index before the shade adjustment. Only for explaining the
  // temperature vs heat index gap as humidity's doing (FeelsLikeGapLine):
  // the shade part of the gap isn't humidity. Never shown or levelled.
  baseHeatIndexC: number;
};

// Contract the heat data source must follow
export interface HeatDataProvider {
  getConditionsAt: (coords: Coordinates) => Promise<HeatConditions>;
  // Heat index alone (shade-adjusted) — one request instead of three, for
  // lists of places (bookmarks, alert checks, tapped map points) that only
  // show heat index.
  getHeatIndexAt: (coords: Coordinates) => Promise<number>;
}
