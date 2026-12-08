// src/services/exposureHistoryService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DailyExposureEntry } from '../types/exposure';
import { exposureDataProvider } from '../data/exposure';
import { splitExposureReportByDay } from '../utils/splitReportByDay';
import { DEFAULT_PID } from '../utils/exposurePid';
import { normalizeExposureIo } from '../config/exposureIoConfig';
import { toHkDateKey } from '../utils/hkDate';

// The ETL backend is now the source of truth for a pid's full history
// (GET /exposure/hourly/{pid} returns everything ever ingested, unfiltered
// by date) — this is just an AsyncStorage cache of the last successful
// fetch, for instant paint and an offline fallback, not an accumulating log.
const HISTORY_KEY = 'exposure_daily_history';
// Bounds cache size for long-lived devices — the backend itself is the
// unbounded store; this only needs enough days for recent browsing.
export const MAX_CACHED_DAYS = 90;

type HistoryMap = Record<string, DailyExposureEntry>;

// The live device (DEFAULT_PID) keeps the original unprefixed storage key —
// no migration needed for existing installs. Family members (see
// exposurePeopleService.ts) each get their own key so their history
// never mixes with the live device's or each other's.
const historyKeyFor = (deviceId: string): string =>
  deviceId === DEFAULT_PID ? HISTORY_KEY : `${HISTORY_KEY}:${deviceId}`;

const readCache = async (deviceId: string): Promise<HistoryMap> => {
  try {
    const raw = await AsyncStorage.getItem(historyKeyFor(deviceId));
    const map: HistoryMap = raw ? JSON.parse(raw) : {};
    // Caches written before the backend split indoor into Home/Other Indoor
    // still hold io 'Indoor' — normalize so the instant (pre-refresh) paint
    // never hands an unknown io to the per-io color/totals lookups.
    for (const entry of Object.values(map)) {
      for (const segment of entry.report.segments) {
        segment.io = normalizeExposureIo(segment.io);
      }
    }
    return map;
  } catch (error) {
    console.log('Failed to read cached exposure history:', error);
    return {};
  }
};

const toSortedEntries = (map: HistoryMap): DailyExposureEntry[] =>
  Object.values(map).sort((a, b) => a.date.localeCompare(b.date));

// Re-fetches the pid's full history from the backend, re-caches it, and
// returns it — call this whenever the UI needs fresh data (a live poll tick,
// opening a device's history, after an import).
export const refreshHistoryCache = async (
  deviceId: string = DEFAULT_PID,
): Promise<DailyExposureEntry[]> => {
  const report = await exposureDataProvider.getHourlyReport(deviceId);
  const now = Date.now();
  const slices = splitExposureReportByDay(report);
  const map: HistoryMap = {};
  for (const { date, report: dayReport } of slices.slice(-MAX_CACHED_DAYS)) {
    map[date] = { date, report: dayReport, updatedAt: now };
  }

  try {
    await AsyncStorage.setItem(historyKeyFor(deviceId), JSON.stringify(map));
  } catch (error) {
    console.log('Failed to cache exposure history:', error);
  }

  return toSortedEntries(map);
};

// When the owner deletes TODAY, tracking must not send today's earlier
// pings again (useTodayExposure re-sends the day's pings on every mount),
// or the deleted day would quietly come back. Pings recorded up to this
// moment are skipped; tracking after it goes on as usual.
const TRACKING_DELETED_BEFORE_KEY = 'exposure_tracking_deleted_before';

export const getTrackingDeletedBeforeMs = async (): Promise<number> => {
  try {
    return Number(await AsyncStorage.getItem(TRACKING_DELETED_BEFORE_KEY)) || 0;
  } catch {
    return 0;
  }
};

// Deletes one day on the backend, then re-fetches so the cache (and the
// returned history) drops the day too. Throws if the backend delete fails —
// unlike a refresh, there's no stale-cache fallback that would be honest
// here, so the caller must tell the user the day is still there.
export const deleteHistoryDay = async (
  deviceId: string,
  dateKey: string,
): Promise<DailyExposureEntry[]> => {
  await exposureDataProvider.deleteDay(deviceId, dateKey);
  // Only today needs the marker: a past day's pings are never sent again,
  // and marking on another day could skip pings not yet sent.
  if (deviceId === DEFAULT_PID && dateKey === toHkDateKey()) {
    await AsyncStorage.setItem(TRACKING_DELETED_BEFORE_KEY, String(Date.now()));
  }
  return refreshHistoryCache(deviceId);
};

// Cache-only read — no network call, so it renders instantly and still
// works if the backend is unreachable.
export const getCachedDailyExposureHistory = async (
  deviceId: string = DEFAULT_PID,
): Promise<DailyExposureEntry[]> => toSortedEntries(await readCache(deviceId));
