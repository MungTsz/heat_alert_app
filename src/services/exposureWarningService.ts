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
import { outlookCardViewFor } from '../utils/exposureOutlookView';
import { DEFAULT_PID } from '../utils/exposurePid';
import {
  ExposureWarningEntry,
  ExposureWarningSubject,
  RecentEpisode,
  composeExposureWarning,
  recentToTell,
} from '../utils/exposureWarning';
import { addHkDays, toHkDateKey } from '../utils/hkDate';
import { getExposurePeople } from './exposurePeopleService';
import { getCachedDailyExposureHistory, refreshHistoryCache } from './exposureHistoryService';
import { displayExposureWarning, ensureNotificationSetup } from './notificationService';

// The opt-in evening exposure warning — ① tomorrow's times to watch and ②
// days in a row of high exposure — for the owner and every family member
// in one message (words: utils/exposureWarning). Called on every alert
// check (foreground timer and background runs); it does something only
// around the evening heads-up time, and sends at most once a day.

const STATE_KEY = 'exposure_warning_state';

type WarningState = {
  // HK day the evening's warning was settled (sent, or nothing to say).
  sentDate?: string;
  // HK day the outlooks were asked for ahead of time.
  warmedDate?: string;
  // ② episodes already told, per pid.
  episodes: Record<string, RecentEpisode>;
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

// The owner (About you) and each family member (their own answers).
const subjectsOf = async (settings: NotificationSettings): Promise<ExposureWarningSubject[]> => [
  { pid: DEFAULT_PID, who: OUTLOOK_SELF, person: personOf(settings.currentLocationProfile) },
  ...(await getExposurePeople()).map(p => ({
    pid: p.id,
    who: { kind: 'family' as const, name: p.name },
    person: p.person ?? DEFAULT_ALERT_PERSON,
  })),
];

const outlookOf = (pid: string, date: string): Promise<ExposureOutlook | null> =>
  exposureDataProvider.getOutlook(pid, date).catch(() => null);

export const runExposureWarningCheck = async (
  nowMs: number,
  settings: NotificationSettings,
): Promise<void> => {
  // Only with the user's agreement, and only with a backend to ask.
  if (!settings.exposureWarnings || !isExposureApiConfigured()) return;
  const today = toHkDateKey(new Date(nowMs));
  const sendAtMs = digestTimeOn(today, settings.digests.evening.minute);
  const state = await readState();
  if (state.sentDate === today) return;
  const subjects = await subjectsOf(settings);
  const tomorrow = addHkDays(today, EXPOSURE_OUTLOOK_CONFIG.daysAhead);

  // Before the send time: ask once, so the backend has worked tomorrow out
  // by then (its first answer is "computing").
  if (nowMs < sendAtMs) {
    if (nowMs >= sendAtMs - EXPOSURE_WARNING_CONFIG.warmLeadMs && state.warmedDate !== today) {
      await Promise.all(subjects.map(s => outlookOf(s.pid, tomorrow)));
      await writeState({ ...state, warmedDate: today });
    }
    return;
  }
  // Past the late window (the phone slept through it): not tonight.
  if (nowMs >= sendAtMs + DIGEST_CONFIG.lateWindowMs) return;
  if (isInQuietHours(nowMs, settings.quietHours)) return;

  const outlooks = await Promise.all(subjects.map(s => outlookOf(s.pid, tomorrow)));
  // Still computing: a later check tries again, up to a limit.
  if (
    outlooks.some(o => o?.status === 'computing') &&
    nowMs < sendAtMs + EXPOSURE_WARNING_CONFIG.maxWaitForOutlookMs
  ) {
    return;
  }
  const histories = await Promise.all(
    subjects.map(s => refreshHistoryCache(s.pid).catch(() => getCachedDailyExposureHistory(s.pid))),
  );

  const episodes: Record<string, RecentEpisode> = {};
  const entries: ExposureWarningEntry[] = subjects.map((subject, i) => {
    const outlook = outlooks[i];
    const view = outlook
      ? outlookCardViewFor({ phase: 'loaded', outlook, gaveUp: false }, subject.person, tomorrow, subject.who)
      : null;
    const status = persistentExposureFor(histories[i], subject.person, today);
    const { tell, next } = recentToTell(status, state.episodes[subject.pid]);
    if (next) episodes[subject.pid] = next;
    return { subject, tomorrow: view?.kind === 'rows' ? view.warnings : [], recent: tell ? status : null };
  });

  const message = composeExposureWarning(entries);
  if (message) {
    try {
      await ensureNotificationSetup();
      await displayExposureWarning(message);
    } catch (error) {
      // Not marked as sent — the next check tries again.
      console.log('Failed to show exposure warning:', error);
      return;
    }
  }
  await writeState({ ...state, sentDate: today, episodes });
};
