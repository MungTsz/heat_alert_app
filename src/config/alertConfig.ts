// src/config/alertConfig.ts
import {
  AdviceGroup,
  AlertPerson,
  AgeBand,
  AgeGroup,
  HazardKind,
  PlaceAlertProfile,
} from '../types/alerts';
import {
  AqhiLevel,
  HeatLevel,
  NotificationSettings,
} from '../types/settings';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

// How often the engine re-checks while the app is open.
export const ALERT_CHECK_INTERVAL_MS = 5 * MINUTE_MS;

// Where children, adults and older adults start (utils/personGroup.ts).
// HKO's and EPD's advice names children and older adults without fixed
// ages — these boundaries need a public-health review before release.
export const AGE_GROUP_CONFIG = {
  // Children: 0 to this age.
  childMaxAge: 11,
  // Older adults: this age and up.
  olderMinAge: 65,
};

// The age ranges the About you question offers, youngest first (that is
// the order shown). Each range's age group comes from its ages, and a test
// holds that no range straddles a group boundary and that the ranges cover
// every age with no gap or overlap. maxAge null = "or over". Teenagers get
// their own range only so they don't have to pick an adults' one — their
// advice is an adult's.
// Where the teen range ends: 18, Hong Kong's age of majority.
const ADULT_BAND_MIN_AGE = 18;
export const AGE_BAND_CONFIG: readonly { band: AgeBand; minAge: number; maxAge: number | null }[] = [
  { band: 'child', minAge: 0, maxAge: AGE_GROUP_CONFIG.childMaxAge },
  { band: 'teen', minAge: AGE_GROUP_CONFIG.childMaxAge + 1, maxAge: ADULT_BAND_MIN_AGE - 1 },
  { band: 'adult', minAge: ADULT_BAND_MIN_AGE, maxAge: AGE_GROUP_CONFIG.olderMinAge - 1 },
  { band: 'older', minAge: AGE_GROUP_CONFIG.olderMinAge, maxAge: null },
];

// How much more care a person needs with each hazard than a general adult.
// Children and older adults (EPD's and HKO's own groups) and anyone with
// asthma are sensitive to both; an adult without asthma is general. The
// more careful of the age group and asthma wins (sensitivityOf).
export type Sensitivity = 'general' | 'sensitive';

export const SENSITIVITY_CONFIG: {
  ageGroups: Record<AgeGroup, Record<HazardKind, Sensitivity>>;
  asthma: Record<HazardKind, Sensitivity>;
} = {
  ageGroups: {
    child: { heat: 'sensitive', aqhi: 'sensitive' },
    adult: { heat: 'general', aqhi: 'general' },
    older: { heat: 'sensitive', aqhi: 'sensitive' },
  },
  asthma: { heat: 'sensitive', aqhi: 'sensitive' },
};

// The advice level is the hazard's level plus this (capped at 5): a
// sensitive person at AQHI High gets the advice a general adult gets at
// Very High. Only the advice moves — the Environmental Index number and
// colour describe the environment and are the same for everyone. The step
// matches the alert levels below (sensitive people are alerted one level
// earlier), held by a test, so the advice and the alerts follow one rule.
export const SENSITIVITY_LEVEL_OFFSET: Record<Sensitivity, number> = {
  general: 0,
  sensitive: 1,
};

type HazardLevels = { heat: HeatLevel; aqhi: AqhiLevel };

// AQHI follows EPD's health advice: "High" is where children, older adults
// and people with heart or lung disease (asthma among them) are advised to
// cut outdoor exertion; "Very High" is where the general public is.
// Heat uses the app's NWS heat index levels (the Spatial Temperature API's
// scale), NOT HKO warnings or the Labour Department's Hong Kong Heat Index
// bands — those are a different scale from a different source. Extreme
// Caution is where NWS warns of heat illness "with prolonged exposure and/or
// physical activity", which is what sensitive groups face first.
// These heat defaults are this app's proposal and still need a public-health
// review before release.
export const PERSON_ALERT_LEVELS: Record<Sensitivity, HazardLevels> = {
  general: { heat: 'Danger', aqhi: 'Very High' },
  sensitive: { heat: 'Extreme Caution', aqhi: 'High' },
};

// The push advice sentence each age group gets (alertCopy's HEAT_ADVICE /
// AQHI_ADVICE); an adult without asthma gets the everyday one.
export const AGE_GROUP_ADVICE_GROUP: Record<AgeGroup, AdviceGroup> = {
  child: 'child',
  adult: 'general',
  older: 'older',
};

// For one person, asthma's push advice beats the age group's: it is the
// most specific ("keep your reliever inhaler with you").
export const ADVICE_GROUP_PRECEDENCE: readonly AdviceGroup[] = ['asthma', 'older', 'child', 'general'];

// One message covering places whose people differ (Mum's home and a
// school) needs one careful sentence that fits them all: the older adults'
// "stay somewhere cool" advice names no condition and suits a child too.
export const MIXED_ADVICE_GROUP: AdviceGroup = 'older';

// Levels offered under Advanced. Levels below these are too mild to warrant
// a push (the old engine also never alerted below Extreme Caution).
export const ADVANCED_LEVEL_CHOICES: {
  heat: readonly HeatLevel[];
  aqhi: readonly AqhiLevel[];
} = {
  heat: ['Extreme Caution', 'Danger', 'Extreme Danger'],
  aqhi: ['High', 'Very High', 'Serious'],
};

// At these levels a live alert is urgent: it ignores quiet hours, the
// batching wait, the per-event cooldown and the daily cap. AQHI "Serious"
// is EPD's top band; Extreme Danger is its heat peer.
export const URGENT_LEVELS: { heat: HeatLevel; aqhi: AqhiLevel } = {
  heat: 'Extreme Danger',
  aqhi: 'Serious',
};

// Event life-cycle timing. Initial values from the design doc — to be tuned
// by replaying two years of hourly history.
export const ALERT_EVENT_CONFIG = {
  // Readings must stay below the level this long before an all clear, so a
  // reading wobbling between 7 and 8 doesn't clear and re-trigger hourly.
  clearAfterMs: 3 * HOUR_MS,
  // A return above the level within this long of clearing continues the
  // same event instead of starting (and re-announcing) a new one.
  mergeWindowMs: 6 * HOUR_MS,
  // How far ahead a forecast breach opens a heads-up.
  previewHorizonMs: 36 * HOUR_MS,
  // An event doesn't clear while the forecast still breaches this soon.
  clearForecastLookaheadMs: 6 * HOUR_MS,
  // A heads-up whose start moves this much earlier is re-sent as an update.
  earlierStartUpdateMs: 2 * HOUR_MS,
  // Data hours are hourly — a forecast point covers the hour it starts.
  forecastStepMs: HOUR_MS,
};

export const ALERT_DELIVERY_CONFIG = {
  // Non-urgent messages per day (Hong Kong calendar day). Over the cap,
  // notices stay queued and are re-checked later rather than dropped.
  dailyCap: 3,
  // A new notice waits this long so other places / the other hazard can
  // join it in one message.
  batchWindowMs: 10 * MINUTE_MS,
  // Minimum gap between two live messages about the same event.
  immediateCooldownMs: 3 * HOUR_MS,
  // Places named in a push before "and N more places".
  maxPlacesInMessage: 3,
  // Delivery log retention — only today's entries count towards the cap.
  logRetentionMs: 48 * HOUR_MS,
};

export const ALERT_MESSAGE_CONFIG = {
  // The morning reminder says "fine until about 2 pm" only when that is at
  // least this far off — "fine until 8 am" at 7:30 is no use for planning.
  fineUntilMinLeadMs: 2 * HOUR_MS,
  // Push body budget, held by tests against the worst case the templates
  // can produce (three places plus "N more", both hazards, a window across
  // midnight, the longest advice). The design doc's ~60 Chinese characters
  // is roughly three times that in English. A lock screen shows the first
  // few lines, which is why every body leads with where / what / when; the
  // rest is in Android's expanded view and iOS's long-press. Long custom
  // place names can still exceed it.
  pushBodyMaxChars: 280,
};

// Lower = more important. Urgent beats everything; then the design doc's
// order: escalation, breaking, heads-up, cancellation, all clear.
export const ALERT_MESSAGE_PRIORITY = {
  urgent: 0,
  escalation: 1,
  breaking: 2,
  // The morning "today" reminder ranks with heads-ups: both are planned,
  // scheduled information rather than news.
  reminder: 3,
  preview: 3,
  cancelled: 4,
  cleared: 5,
  summary: 6,
};

// Event id for the phone's live location (bookmarks use their own ids).
export const CURRENT_LOCATION_PLACE_ID = 'current';

export const HAZARD_KINDS: readonly HazardKind[] = ['heat', 'aqhi'];

// What applies before the questions are answered: no age range (an adult)
// and no asthma — the least careful answers, so an unanswered question
// never makes alerts come earlier than someone asked for.
export const DEFAULT_ALERT_PERSON: AlertPerson = {
  ageBand: null,
  hasAsthma: false,
};

export const DEFAULT_PLACE_ALERT_PROFILE: PlaceAlertProfile = {
  ...DEFAULT_ALERT_PERSON,
  caringFor: 'self',
  hazards: { heat: true, aqhi: true },
};

// Where Add place starts: a place for yourself, alerting at your About you
// answers — most places people save are their own.
export const NEW_PLACE_ALERT_PROFILE: PlaceAlertProfile = {
  ...DEFAULT_PLACE_ALERT_PROFILE,
  followsAboutYou: true,
};

// "Preview a notification" shows a heads-up starting at this HK hour
// tomorrow and lasting this many hours — a typical afternoon
// pollution/heat peak.
export const SAMPLE_PREVIEW_HK_HOUR = 14;
export const SAMPLE_PREVIEW_HOURS = 4;

// Quiet-hours and digest time pickers step by this much.
export const QUIET_HOURS_STEP_MINUTES = 30;

// Scheduled digests (Hong Kong time). The evening slot sits after PRAISE's
// afternoon forecast update so tomorrow's outlook is fresh, early enough to
// change tomorrow's plans; the morning slot comes before people head out.
// Ranges bound the Settings time pickers.
export const DIGEST_CONFIG = {
  evening: { defaultMinute: 19 * 60 + 30, minMinute: 18 * 60, maxMinute: 21 * 60 },
  morning: { defaultMinute: 7 * 60 + 30, minMinute: 6 * 60 + 30, maxMinute: 8 * 60 + 30 },
  // A digest the phone missed (asleep, no background run) is still sent
  // this long after its time — a 7:30 reminder at 10:00 still helps, a
  // 19:30 heads-up at 1 am does not.
  lateWindowMs: 2 * HOUR_MS,
};

export const BACKGROUND_ALERT_CONFIG = {
  // Periodic background check. The OS treats this as a minimum and may run
  // it later (Doze on Android, iOS's own scheduling).
  minimumFetchIntervalMinutes: 15,
  // One-shot task timed for the next digest, so it isn't left to the
  // periodic check's jitter. iOS only runs task ids registered under
  // BGTaskSchedulerPermittedIdentifiers in Info.plist, with this prefix.
  digestTaskId: 'com.transistorsoft.alertdigest',
  // Background runs can't ask for a GPS fix; they use the last position
  // the app saw, if it is this recent. Older than this, the current
  // location is skipped rather than alerting for somewhere the user left.
  lastLocationMaxAgeMs: 12 * HOUR_MS,
};

// Delivered messages kept for the alert detail sheet and card badges.
export const ALERT_MESSAGE_LOG_CONFIG = {
  maxEntries: 30,
  retentionMs: 72 * HOUR_MS,
};

// How often Home / Places / Alerts re-read active alerts while open (they also
// refresh whenever a check finishes).
export const ACTIVE_ALERTS_REFRESH_MS = MINUTE_MS;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  currentLocationProfile: DEFAULT_PLACE_ALERT_PROFILE,
  aboutYouConfirmed: false,
  notifyCurrentLocation: true,
  notifyBookmarkedLocations: true,
  allClear: 'auto',
  quietHours: { enabled: true, startMinute: 23 * 60, endMinute: 7 * 60 },
  digests: {
    evening: { enabled: true, minute: DIGEST_CONFIG.evening.defaultMinute },
    morning: { enabled: true, minute: DIGEST_CONFIG.morning.defaultMinute },
  },
  breakingUpdates: true,
  noEventDays: 'silent',
  // Opt-in: nothing is sent until the user agrees.
  exposureWarnings: false,
  exposureWarningsAsked: false,
  // Once agreed, everyone is included until switched off one by one.
  exposureWarningsForMe: true,
};
