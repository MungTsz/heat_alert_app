// src/services/exposureWarningService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_ALERT_PERSON, DIGEST_CONFIG } from '../config/alertConfig';
import { isExposureApiConfigured } from '../config/exposureApiConfig';
import { EXPOSURE_WARNING_CONFIG } from '../config/exposureLevelConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { exposureDataProvider } from '../data/exposure';
import { ExposureOutlook, OUTLOOK_SELF } from '../types/exposureOutlook';
import { NotificationSettings } from '../types/settings';
import { personOf } from '../utils/alertProfile';
import { isInQuietHours } from '../utils/alertDelivery';
import { digestTimeOn } from '../utils/alertDigest';
import { persistentExposureFor } from '../utils/exposureLevel';
import { OutlookRowView, outlookCardViewFor } from '../utils/exposureOutlookView';
import { DEFAULT_PID } from '../utils/exposurePid';
import {
  ExposureWarningEntry,
  ExposureWarningMessage,
  ExposureWarningSubject,
  MorningEntry,
  RecentEpisode,
  ToldTime,
  composeExposureMorning,
  composeExposureWarning,
  recentToTell,
  toldTimeOf,
} from '../utils/exposureWarning';
import { addHkDays, toHkDateKey, toHkTimestamp } from '../utils/hkDate';
import { getExposurePeople } from './exposurePeopleService';
import { getCachedDailyExposureHistory, refreshHistoryCache } from './exposureHistoryService';
import { displayExposureWarning, ensureNotificationSetup } from './notificationService';

// The opt-in exposure warnings for the owner and every family member whose
// own switch is on, one message per slot (words: utils/exposureWarning):
// - evening (digests.evening.minute): ① tomorrow's times to watch and ②
//   days in a row of high exposure;
// - morning (digests.morning.minute): today's outlook asked again — the
//   times told last night that still stand, new ones, and the ones back to
//   usual (only times still ahead).
// Called on every alert check (foreground timer and background runs); each
// slot sends at most once a day, inside its late window.

const STATE_KEY = 'exposure_warning_state';

type WarningState = {
  // HK day each slot was settled (sent, or nothing to say).
  sentDate?: string;
  morningSentDate?: string;
  // HK day the outlooks were asked for ahead of each slot.
  warmedDate?: string;
  morningWarmedDate?: string;
  // ② episodes already told, per pid.
  episodes: Record<string, RecentEpisode>;
  // What the evening message told, for the morning: the HK day the times
  // are on, and the times per pid.
  told?: { date: string; byPid: Record<string, ToldTime[]> };
};

const readState = async (): Promise<WarningState> => {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    return raw ? { episodes: {}, ...JSON.parse(raw) } : { episodes: {} };
  } catch {
    return { episodes: {} };
  }
};

const writeState = (state: WarningState) => AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));

// The owner (About you) and each family member (their own answers) — only
// those whose own switch is on.
const subjectsOf = async (settings: NotificationSettings): Promise<ExposureWarningSubject[]> => [
  ...(settings.exposureWarningsForMe
    ? [{ pid: DEFAULT_PID, who: OUTLOOK_SELF, person: personOf(settings.currentLocationProfile) }]
    : []),
  ...(await getExposurePeople())
    .filter(p => p.warnings !== false)
    .map(p => ({
      pid: p.id,
      who: { kind: 'family' as const, name: p.name },
      person: p.person ?? DEFAULT_ALERT_PERSON,
    })),
];

const outlookOf = (pid: string, date: string): Promise<ExposureOutlook | null> =>
  exposureDataProvider.getOutlook(pid, date).catch(() => null);

const warningRowsOf = (
  outlook: ExposureOutlook | null,
  subject: ExposureWarningSubject,
  date: string,
): OutlookRowView[] | null => {
  if (!outlook || outlook.status !== 'ready') return null;
  const view = outlookCardViewFor({ phase: 'loaded', outlook, gaveUp: false }, subject.person, date, subject.who);
  return view.kind === 'rows' ? view.warnings : [];
};

type SlotTiming = 'early' | 'warm' | 'send' | 'over';

// Where now sits around a slot: before its warm-up, in it (ask the backend
// ahead), in its send window (until the late window ends), or past it.
const slotTiming = (nowMs: number, atMs: number): SlotTiming => {
  if (nowMs < atMs - EXPOSURE_WARNING_CONFIG.warmLeadMs) return 'early';
  if (nowMs < atMs) return 'warm';
  return nowMs < atMs + DIGEST_CONFIG.lateWindowMs ? 'send' : 'over';
};

// A still-computing outlook is waited for (later checks try again), up to a
// limit past the slot time; then what is ready is used.
const stillWaiting = (outlooks: (ExposureOutlook | null)[], nowMs: number, atMs: number): boolean =>
  outlooks.some(o => o?.status === 'computing') && nowMs < atMs + EXPOSURE_WARNING_CONFIG.maxWaitForOutlookMs;

// Shows a message; false if it couldn't be shown (left for the next check).
const show = async (message: ExposureWarningMessage | null): Promise<boolean> => {
  if (!message) return true;
  try {
    await ensureNotificationSetup();
    await displayExposureWarning(message);
    return true;
  } catch (error) {
    console.log('Failed to show exposure warning:', error);
    return false;
  }
};

const runEvening = async (
  nowMs: number,
  settings: NotificationSettings,
  state: WarningState,
  subjects: ExposureWarningSubject[],
): Promise<WarningState> => {
  const today = toHkDateKey(new Date(nowMs));
  if (state.sentDate === today) return state;
  const atMs = digestTimeOn(today, settings.digests.evening.minute);
  const tomorrow = addHkDays(today, EXPOSURE_OUTLOOK_CONFIG.daysAhead);
  const timing = slotTiming(nowMs, atMs);
  if (timing === 'warm' && state.warmedDate !== today) {
    // Asked ahead, so the backend has worked tomorrow out by the slot.
    await Promise.all(subjects.map(s => outlookOf(s.pid, tomorrow)));
    return { ...state, warmedDate: today };
  }
  if (timing !== 'send' || isInQuietHours(nowMs, settings.quietHours)) return state;

  const outlooks = await Promise.all(subjects.map(s => outlookOf(s.pid, tomorrow)));
  if (stillWaiting(outlooks, nowMs, atMs)) return state;
  const histories = await Promise.all(
    subjects.map(s => refreshHistoryCache(s.pid).catch(() => getCachedDailyExposureHistory(s.pid))),
  );

  const episodes: Record<string, RecentEpisode> = {};
  const byPid: Record<string, ToldTime[]> = {};
  const entries: ExposureWarningEntry[] = subjects.map((subject, i) => {
    const tomorrowRows = warningRowsOf(outlooks[i], subject, tomorrow) ?? [];
    const status = persistentExposureFor(histories[i], subject.person, today);
    const { tell, next } = recentToTell(status, state.episodes[subject.pid]);
    if (next) episodes[subject.pid] = next;
    return { subject, tomorrow: tomorrowRows, recent: tell ? status : null };
  });
  const message = composeExposureWarning(entries);
  if (!(await show(message))) return state;
  // What the morning compares with: only times actually told.
  if (message) entries.forEach(e => (byPid[e.subject.pid] = e.tomorrow.map(toldTimeOf)));
  return { ...state, sentDate: today, episodes, told: { date: tomorrow, byPid } };
};

const runMorning = async (
  nowMs: number,
  settings: NotificationSettings,
  state: WarningState,
  subjects: ExposureWarningSubject[],
): Promise<WarningState> => {
  const today = toHkDateKey(new Date(nowMs));
  if (state.morningSentDate === today) return state;
  const atMs = digestTimeOn(today, settings.digests.morning.minute);
  const timing = slotTiming(nowMs, atMs);
  if (timing === 'warm' && state.morningWarmedDate !== today) {
    await Promise.all(subjects.map(s => outlookOf(s.pid, today)));
    return { ...state, morningWarmedDate: today };
  }
  if (timing !== 'send' || isInQuietHours(nowMs, settings.quietHours)) return state;

  const outlooks = await Promise.all(subjects.map(s => outlookOf(s.pid, today)));
  if (stillWaiting(outlooks, nowMs, atMs)) return state;
  // Only times still ahead: a 7AM walk at 7:30 is already under way.
  const nowHour = Number(toHkTimestamp(new Date(nowMs)).slice(8, 10));
  const toldToday = state.told?.date === today ? state.told.byPid : {};
  const entries: MorningEntry[] = subjects.flatMap((subject, i) => {
    const rows = warningRowsOf(outlooks[i], subject, today);
    // Without a ready outlook nothing is claimed for this person.
    if (rows === null) return [];
    return [
      {
        subject,
        today: rows.filter(r => r.item.hour > nowHour),
        told: (toldToday[subject.pid] ?? []).filter(t => t.hour > nowHour),
      },
    ];
  });
  if (!(await show(composeExposureMorning(entries)))) return state;
  return { ...state, morningSentDate: today };
};

export const runExposureWarningCheck = async (
  nowMs: number,
  settings: NotificationSettings,
): Promise<void> => {
  // Only with the user's agreement, and only with a backend to ask.
  if (!settings.exposureWarnings || !isExposureApiConfigured()) return;
  const subjects = await subjectsOf(settings);
  if (subjects.length === 0) return;
  const before = await readState();
  const afterMorning = await runMorning(nowMs, settings, before, subjects);
  const after = await runEvening(nowMs, settings, afterMorning, subjects);
  if (after !== before) await writeState(after);
};
