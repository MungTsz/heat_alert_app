import { HeatDataProvider } from './types';
import {
  currentDataHour,
  fetchPointValue,
} from '../../services/spatialTempApi';
import { fetchShadedHeatIndexAt } from '../../services/heatShadowApi';

export const apiHeatProvider: HeatDataProvider = {
  getConditionsAt: async ({ latitude, longitude }) => {
    // All values are read at one hour, so an hour boundary passing between
    // calls can't pair this hour's heat index with last hour's temperature.
    // Temperature and humidity come from the Spatial Temperature API, the
    // heat index from the Heat Shadow API (which adjusts that same API's
    // heat index for shade).
    const ts = currentDataHour();
    const [temperatureC, relativeHumidityPct, shaded] = await Promise.all([
      fetchPointValue('temperature', latitude, longitude, ts),
      fetchPointValue('humidity', latitude, longitude, ts),
      fetchShadedHeatIndexAt(latitude, longitude, ts),
    ]);
    return {
      ts,
      temperatureC,
      relativeHumidityPct,
      heatIndexC: shaded.heatIndexC,
      baseHeatIndexC: shaded.baseHeatIndexC,
    };
  },

  getHeatIndexAt: async ({ latitude, longitude }) =>
    (await fetchShadedHeatIndexAt(latitude, longitude, currentDataHour()))
      .heatIndexC,
};
