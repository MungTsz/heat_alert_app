const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStore.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      mockStore.delete(key);
      return Promise.resolve();
    }),
  },
}));
jest.mock('../../config/exposureApiConfig', () => ({
  ...jest.requireActual('../../config/exposureApiConfig'),
  isExposureApiConfigured: () => true,
}));
jest.mock('../../data/exposure', () => ({
  exposureDataProvider: { getOutlook: jest.fn(), getHourlyReport: jest.fn() },
}));
jest.mock('../exposurePeopleService', () => ({ getExposurePeople: jest.fn(async () => []) }));
jest.mock('../exposureHistoryService', () => ({
  refreshHistoryCache: jest.fn(async () => []),
  getCachedDailyExposureHistory: jest.fn(async () => []),
}));
jest.mock('../notificationService', () => ({
  ensureNotificationSetup: jest.fn(async () => {}),
  displayExposureWarning: jest.fn(async () => {}),
}));

import { runExposureWarningCheck } from '../exposureWarningService';
import { getExposurePeople } from '../exposurePeopleService';
import { exposureDataProvider } from '../../data/exposure';
import { displayExposureWarning } from '../notificationService';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../../config/alertConfig';
import { ExposureOutlook } from '../../types/exposureOutlook';

const getOutlook = exposureDataProvider.getOutlook as jest.Mock;
const display = displayExposureWarning as jest.Mock;

// 19:30 HK on 8 Dec = 11:30 UTC.
const SEND_AT = Date.UTC(2026, 11, 8, 11, 30);
const MINUTE = 60 * 1000;
const ON = { ...DEFAULT_NOTIFICATION_SETTINGS, exposureWarnings: true, exposureWarningsAsked: true };

const outlook = (status: ExposureOutlook['status'], level: 'much_higher' | 'usual' = 'much_higher'): ExposureOutlook => ({
  date: '2026-12-09',
  status,
  dayType: 'weekday',
  asOf: '2026-12-08',
  computedAtMs: null,
  progress: null,
  items: [
    {
      hour: 12,
      kind: 'route',
      io: 'Outdoor',
      road: 'NATHAN ROAD',
      leadHours: 16,
      usual: { p25: 1, p50: 1.2, p75: 1.4 },
      usualDays: 6,
      expected: 3,
      level,
    },
  ],
});
// 07:30 HK on 9 Dec = 23:30 UTC on 8 Dec.
const MORNING_AT = Date.UTC(2026, 11, 8, 23, 30);

describe('runExposureWarningCheck', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
  });

  it('sends nothing until the user has agreed (off by default)', async () => {
    getOutlook.mockResolvedValue(outlook('ready'));
    expect(DEFAULT_NOTIFICATION_SETTINGS.exposureWarnings).toBe(false);
    await runExposureWarningCheck(SEND_AT + MINUTE, DEFAULT_NOTIFICATION_SETTINGS);
    expect(getOutlook).not.toHaveBeenCalled();
    expect(display).not.toHaveBeenCalled();
  });

  it('asks the backend ahead of time, then sends once at the evening time', async () => {
    getOutlook.mockResolvedValue(outlook('computing'));
    await runExposureWarningCheck(SEND_AT - 30 * MINUTE, ON);
    expect(getOutlook).toHaveBeenCalledTimes(1);
    expect(display).not.toHaveBeenCalled();

    getOutlook.mockResolvedValue(outlook('ready'));
    await runExposureWarningCheck(SEND_AT + MINUTE, ON);
    expect(display).toHaveBeenCalledTimes(1);
    expect(display.mock.calls[0][0]).toMatchObject({ title: 'Tomorrow: 12NN walk to watch', pid: 'local-device' });

    await runExposureWarningCheck(SEND_AT + 10 * MINUTE, ON);
    expect(display).toHaveBeenCalledTimes(1);
  });

  it('in the morning, says a told time still stands — or that it is back to usual', async () => {
    getOutlook.mockResolvedValue(outlook('ready'));
    await runExposureWarningCheck(SEND_AT + MINUTE, ON);
    expect(display).toHaveBeenCalledTimes(1);

    await runExposureWarningCheck(MORNING_AT + MINUTE, ON);
    expect(display).toHaveBeenCalledTimes(2);
    expect(display.mock.calls[1][0].title).toBe('Today: 12NN walk still to watch');
    // Once a morning.
    await runExposureWarningCheck(MORNING_AT + 20 * MINUTE, ON);
    expect(display).toHaveBeenCalledTimes(2);
  });

  it('tells "back to usual" when last night’s time no longer reaches the level', async () => {
    getOutlook.mockResolvedValue(outlook('ready'));
    await runExposureWarningCheck(SEND_AT + MINUTE, ON);
    getOutlook.mockResolvedValue(outlook('ready', 'usual'));
    await runExposureWarningCheck(MORNING_AT + MINUTE, ON);
    expect(display.mock.calls[1][0]).toMatchObject({ title: 'Today: back to usual' });
    expect(display.mock.calls[1][0].body).toContain('The 12NN walk is no longer expected higher');
  });

  it('includes only the people whose own switch is on', async () => {
    (getExposurePeople as jest.Mock).mockResolvedValueOnce([
      { id: 'person-mum', name: 'Mum', createdAt: 1, person: { ageBand: 'older', hasAsthma: true } },
      { id: 'person-dad', name: 'Dad', createdAt: 2, warnings: false },
    ]);
    getOutlook.mockResolvedValue(outlook('ready'));
    await runExposureWarningCheck(SEND_AT + MINUTE, { ...ON, exposureWarningsForMe: false });
    expect(getOutlook.mock.calls.map(c => c[0])).toEqual(['person-mum']);
    expect(display.mock.calls[0][0]).toMatchObject({ title: 'Mum tomorrow: 12NN walk to watch', pid: 'person-mum' });
  });

  it('waits for an outlook still being worked out, but not for ever', async () => {
    getOutlook.mockResolvedValue(outlook('computing'));
    await runExposureWarningCheck(SEND_AT + MINUTE, ON);
    expect(mockStore.get('exposure_warning_state') ?? '').not.toContain('sentDate');

    // Past the wait: settled for tonight (nothing ready to say).
    await runExposureWarningCheck(SEND_AT + 50 * MINUTE, ON);
    expect(display).not.toHaveBeenCalled();
    expect(mockStore.get('exposure_warning_state')).toContain('"sentDate":"2026-12-08"');
  });
});
