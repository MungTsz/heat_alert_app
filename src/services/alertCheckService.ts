// src/services/alertCheckService.ts
import { AlertEvent, AlertMessage, AlertMessageRecord } from '../types/alerts';
import { BookmarkEntry } from '../types/bookmark';
import { NotificationSettings } from '../types/settings';
import {
  BACKGROUND_ALERT_CONFIG,
  CURRENT_LOCATION_PLACE_ID,
  HAZARD_KINDS,
} from '../config/alertConfig';
import { CURRENT_LOCATION_LABEL } from '../config/alertCopy';
import { readBookmarks } from './bookmarkStorage';
import { readNotificationSettings } from './notificationSettingsStorage';
import {
  appendMessageRecords,
  clearLegacyAlertHistory,
  readAlertEvents,
  readDeliveryLog,
  readDigestLog,
  readLastKnownLocation,
  writeAlertEvents,
  writeDeliveryLog,
  writeDigestLog,
} from './alertStateStorage';
import { fetchPlaceReadings } from './alertReadings';
import { displayAlertMessage, ensureNotificationSetup } from './notificationService';
import { notifyAlertCheckDone } from './alertCheckBus';
import { resolvePlaceAlertProfile } from '../utils/alertProfile';
import { buildHazardSignal } from '../utils/alertSignals';
import { advanceEvent, markNoticeDelivered } from '../utils/alertEvents';
import {
  applyDailyCap,
  countSentToday,
  pruneDeliveryLog,
  selectDueEvents,
} from '../utils/alertDelivery';
import { dueDigestSlot, nextDigest } from '../utils/alertDigest';
import { toHkDateKey } from '../utils/hkDate';
import {
  AlertPlace,
  buildMessageRecord,
  buildSampleMessage,
  composeDigest,
  composeMessages,
} from '../utils/alertMessages';
import { buildSampleGallery } from '../utils/alertSamples';
import { runExposureWarningCheck } from './exposureWarningService';

type Coordinates = { latitude: number; longitude: number };
type CheckedPlace = AlertPlace & { coords: Coordinates };

export type AlertCheckOptions = {
  // The phone's real position; null skips the current-location place
  // rather than alerting on a fallback spot the user isn't at.
  coords: Coordinates | null;
  // Skip the batching wait — for the manual "run check now" button.
  flush?: boolean;
};

// The whole check as one plain async function: it reads places and
// settings from storage itself and takes only the position as input, so a
// background task (or, later, a server) can run it without React.
//
// Pipeline: readings → signals → event machine → delivery rules →
// messages → daily cap → display → record what was told.

const buildPlaces = (
  settings: NotificationSettings,
  bookmarks: readonly BookmarkEntry[],
  coords: Coordinates | null,
): CheckedPlace[] => {
  const places: CheckedPlace[] = [];
  if (settings.notifyCurrentLocation && coords) {
    places.push({
      id: CURRENT_LOCATION_PLACE_ID,
      label: CURRENT_LOCATION_LABEL,
      profile: settings.currentLocationProfile,
      coords,
    });
  }
  if (settings.notifyBookmarkedLocations) {
    // Hidden places still alert: hiding only tidies the Places list.
    for (const b of bookmarks) {
      places.push({
        id: b.id,
        label: b.label,
        profile: resolvePlaceAlertProfile(b.alertProfile, settings.currentLocationProfile),
        coords: { latitude: b.latitude, longitude: b.longitude },
      });
    }
  }
  return places;
};

const runCheckOnce = async ({ coords, flush }: AlertCheckOptions): Promise<void> => {
  await ensureNotificationSetup();
  await clearLegacyAlertHistory();
  const nowMs = Date.now();

  const [settings, bookmarks, previousEvents, log, digestLog] = await Promise.all([
    readNotificationSettings(),
    readBookmarks(),
    readAlertEvents(),
    readDeliveryLog(),
    readDigestLog(),
  ]);
  const places = buildPlaces(settings, bookmarks, coords);
  const readings = await Promise.all(
    places.map(place => fetchPlaceReadings(place.coords, place.profile.hazards)),
  );

  // Only enabled place × hazard pairs get a signal, so events for a deleted
  // place or a switched-off hazard simply aren't carried forward.
  const previousByKey = new Map(previousEvents.map(ev => [ev.key, ev]));
  const advanced: AlertEvent[] = places.flatMap((place, i) =>
    HAZARD_KINDS.filter(hazard => place.profile.hazards[hazard]).flatMap(hazard => {
      const signal = buildHazardSignal({
        placeId: place.id,
        hazard,
        profile: place.profile,
        reading: readings[i][hazard],
        allClear: settings.allClear,
        nowMs,
      });
      const next = advanceEvent(previousByKey.get(signal.key) ?? null, signal, nowMs);
      return next ? [next] : [];
    }),
  );

  const digestSlot = dueDigestSlot(nowMs, settings, digestLog);
  const { events, due } = selectDueEvents(advanced, {
    nowMs,
    quietHours: settings.quietHours,
    flush,
    digestNow: digestSlot !== null,
    nextDigestAtMs: nextDigest(nowMs, settings)?.atMs ?? null,
    breakingUpdates: settings.breakingUpdates,
  });
  const placesById = Object.fromEntries(places.map(place => [place.id, place]));
  const composed = digestSlot
    ? [
        composeDigest({
          slot: digestSlot,
          due,
          events,
          places: placesById,
          nowMs,
          noEventDays: settings.noEventDays,
        }),
      ].filter((m): m is AlertMessage => m !== null)
    : composeMessages(due, placesById, nowMs);
  const messages = applyDailyCap(composed, countSentToday(log, nowMs));

  // Snapshots for the detail sheet are taken before delivery marks the
  // events as told, so they show what this message was about.
  const eventsByKey = new Map(events.map(ev => [ev.key, ev]));
  const deliveredKeys = new Set<string>();
  const nextLog = [...log];
  const records: AlertMessageRecord[] = [];
  for (const message of messages) {
    try {
      await displayAlertMessage(message);
      message.eventKeys.forEach(key => deliveredKeys.add(key));
      nextLog.push({ atMs: nowMs, urgent: message.urgent });
      records.push(buildMessageRecord(message, eventsByKey, placesById, nowMs));
    } catch (error) {
      // Left pending — the next tick tries again.
      console.log('Failed to show alert:', error);
    }
  }

  const finalEvents = events.flatMap(ev => {
    if (!deliveredKeys.has(ev.key)) return [ev];
    const told = markNoticeDelivered(ev, nowMs);
    return told ? [told] : [];
  });
  await Promise.all([
    writeAlertEvents(finalEvents),
    writeDeliveryLog(pruneDeliveryLog(nextLog, nowMs)),
    appendMessageRecords(records, nowMs),
    // The slot counts as done even with nothing to say (or over the cap),
    // so it isn't re-tried on every tick of its late window.
    digestSlot
      ? writeDigestLog({ ...digestLog, [digestSlot]: toHkDateKey(new Date(nowMs)) })
      : Promise.resolve(),
  ]);

  // The opt-in exposure warning rides on the same checks (foreground and
  // background); it keeps its own once-a-day log, and a failure there never
  // undoes the heat / AQHI alerts above.
  await runExposureWarningCheck(nowMs, settings).catch(error =>
    console.log('Exposure warning check failed:', error),
  );
};

// Ticks and the manual button can overlap; a second call while one is
// running shares it instead of reading and writing event state twice.
let inFlight: Promise<void> | null = null;

export const runAlertCheck = (options: AlertCheckOptions): Promise<void> => {
  if (!inFlight) {
    inFlight = runCheckOnce(options)
      .catch(error => console.log('Alert check failed:', error))
      .finally(() => {
        inFlight = null;
        notifyAlertCheckDone();
      });
  }
  return inFlight;
};

// "Preview a notification": a sample heads-up worded for the user's own
// first place (or their location), shown immediately and outside the event
// machine, so it never counts towards the daily cap.
export const sendSampleNotification = async (): Promise<void> => {
  await ensureNotificationSetup();
  const [settings, bookmarks] = await Promise.all([readNotificationSettings(), readBookmarks()]);
  const firstPlace = bookmarks.find(b => !b.hidden);
  const place: AlertPlace = firstPlace
    ? {
        id: firstPlace.id,
        label: firstPlace.label,
        profile: resolvePlaceAlertProfile(firstPlace.alertProfile, settings.currentLocationProfile),
      }
    : { id: CURRENT_LOCATION_PLACE_ID, label: CURRENT_LOCATION_LABEL, profile: settings.currentLocationProfile };
  const nowMs = Date.now();
  const sample = buildSampleMessage(place, nowMs);
  await displayAlertMessage(sample);
  // Recorded too, so tapping the sample shows what the detail sheet is like.
  await appendMessageRecords(
    [{ id: sample.id, title: sample.title, body: sample.body, sentAtMs: nowMs, urgent: false, items: [] }],
    nowMs,
  );
};

// Development builds: one of every message type, worded for the user's
// first place (merged with "Your location" where a sample needs two), each
// recorded so tapping it opens a filled-in detail sheet. Outside the event
// machine, so nothing here touches real event state or the daily cap.
export const sendSampleGallery = async (): Promise<void> => {
  await ensureNotificationSetup();
  const nowMs = Date.now();
  const [settings, bookmarks, coords] = await Promise.all([
    readNotificationSettings(),
    readBookmarks(),
    // The fix the engine last recorded — only for the detail sheet's chart.
    readLastKnownLocation(nowMs, BACKGROUND_ALERT_CONFIG.lastLocationMaxAgeMs),
  ]);
  const firstPlace = bookmarks.find(b => !b.hidden);
  const current: AlertPlace = {
    id: CURRENT_LOCATION_PLACE_ID,
    label: CURRENT_LOCATION_LABEL,
    profile: settings.currentLocationProfile,
    coords: coords ?? undefined,
  };
  const primary: AlertPlace = firstPlace
    ? {
        id: firstPlace.id,
        label: firstPlace.label,
        profile: resolvePlaceAlertProfile(firstPlace.alertProfile, settings.currentLocationProfile),
        coords: { latitude: firstPlace.latitude, longitude: firstPlace.longitude },
      }
    : current;
  const secondary: AlertPlace =
    primary === current ? { ...current, id: 'sample-office', label: 'Office' } : current;
  const placesById = { [primary.id]: primary, [secondary.id]: secondary };

  const records: AlertMessageRecord[] = [];
  for (const { message, events } of buildSampleGallery(primary, secondary, nowMs)) {
    await displayAlertMessage(message);
    records.push(
      buildMessageRecord(message, new Map(events.map(ev => [ev.key, ev])), placesById, nowMs),
    );
  }
  await appendMessageRecords(records, nowMs);
};
