import { apiHeatProvider } from '../apiHeatProvider';
import {
  currentDataHour,
  fetchPointValue,
} from '../../../services/spatialTempApi';
import { fetchShadedHeatIndexAt } from '../../../services/heatShadowApi';

jest.mock('../../../services/spatialTempApi');
jest.mock('../../../services/heatShadowApi');

const VALUES: Record<string, number> = {
  temperature: 25.43,
  humidity: 83.4,
};

describe('apiHeatProvider', () => {
  beforeEach(() => {
    (currentDataHour as jest.Mock).mockReturnValue('2026110408');
    (fetchPointValue as jest.Mock).mockImplementation(
      async (family: string) => VALUES[family],
    );
    (fetchShadedHeatIndexAt as jest.Mock).mockResolvedValue({
      heatIndexC: 43.18,
      baseHeatIndexC: 25.4,
    });
  });

  it('reads temperature and RH from the Spatial Temperature API and the shaded heat index from the Heat Shadow API, all at one hour', async () => {
    const conditions = await apiHeatProvider.getConditionsAt({
      latitude: 22.3,
      longitude: 114.17,
    });

    expect(conditions).toEqual({
      ts: '2026110408',
      temperatureC: 25.43,
      relativeHumidityPct: 83.4,
      heatIndexC: 43.18,
      baseHeatIndexC: 25.4,
    });
    // Every value is queried at the same current hour.
    (fetchPointValue as jest.Mock).mock.calls.forEach(call => {
      expect(call.slice(1)).toEqual([22.3, 114.17, '2026110408']);
    });
    expect(fetchShadedHeatIndexAt).toHaveBeenCalledWith(22.3, 114.17, '2026110408');
    // The unshaded heat index is never fetched as a stand-in.
    expect(fetchPointValue).not.toHaveBeenCalledWith(
      'heat-index',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it("gives places the shade-adjusted heat index", async () => {
    await expect(
      apiHeatProvider.getHeatIndexAt({ latitude: 22.3, longitude: 114.17 }),
    ).resolves.toBe(43.18);
  });

  it('propagates API errors instead of falling back to the unshaded heat index', async () => {
    (fetchShadedHeatIndexAt as jest.Mock).mockRejectedValue(new Error('network down'));
    await expect(
      apiHeatProvider.getHeatIndexAt({ latitude: 22.3, longitude: 114.17 }),
    ).rejects.toThrow('network down');
    await expect(
      apiHeatProvider.getConditionsAt({ latitude: 22.3, longitude: 114.17 }),
    ).rejects.toThrow('network down');
  });
});
