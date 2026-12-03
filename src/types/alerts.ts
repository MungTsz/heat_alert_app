// src/types/alerts.ts
import type { AqhiLevel, HeatLevel } from './settings';

// The two peer hazards every alert feature must treat the same way.
export type HazardKind = 'heat' | 'aqhi';

// Age group, worked out by the app from the age range picked
// (utils/personGroup.ts) — the person picks plain ages ("65 or over"),
// never a label, so nobody has to judge whether they count as "older"
// (older adults rarely see themselves that way). Boundaries in
// alertConfig.ts (AGE_GROUP_CONFIG).
export type AgeGroup = 'child' | 'adult' | 'older';

// The age ranges the About you question offers (ages in alertConfig's
// AGE_BAND_CONFIG; labels are built from those ages). Stored, so the ids
// are stable names rather than numbers — the ages behind them can be
// retuned. Two ranges can give the same AgeGroup (12-17 and 18-64 are both
// adults): a teenager shouldn't have to pick "18-64".
export type AgeBand = 'child' | 'teen' | 'adult' | 'older';

// Whoever a profile is about — the phone's owner (About you) or the person
// at a place. Only two facts are asked: the age range and asthma. Health
// data: kept on the phone only (see BookmarkEntry.alertProfile).
export type AlertPerson = {
  // null = not answered yet: an adult. The welcome form can't be finished
  // without a range, so this is only a profile from before that (or a
  // place's own answers never given).
  ageBand: AgeBand | null;
  // An extra condition on top of any age group ("older adult + asthma").
  hasAsthma: boolean;
  // Carried over from an answer saved before the age question ("Older
  // adult (65+)", a place's "Child"): the age group assumed until an age
  // range is picked or the person confirms their details. Present only on
  // converted profiles and message-log items (profileMigration).
  assumedAgeGroup?: AgeGroup;
};

// Which push advice sentence fits (alertCopy's HEAT_ADVICE / AQHI_ADVICE):
// one per kind of person. Asthma beats the age group — its advice is the
// most specific (adviceGroupFor).
export type AdviceGroup = 'general' | 'child' | 'older' | 'asthma';

// Set up for myself, or for a family member / someone else. A family place
// gets "call to remind them" wording — research shows older adults act on
// advice from people they know more than on push messages.
export type CaringFor = 'self' | 'family';

export type PlaceAlertProfile = AlertPerson & {
  caringFor: CaringFor;
  hazards: Record<HazardKind, boolean>;
  // Advanced: replaces the answers' alert level for one hazard. Absent =
  // follow the answers, which is what almost everyone should use. Also
  // where profileMigration keeps an earlier, more careful level the new
  // questions no longer give (with needsReview).
  levelOverride?: { heat?: HeatLevel; aqhi?: AqhiLevel };
  // Places only, and only 'self' ones: the AlertPerson answers are the
  // owner's "About you" answers, looked up on every read, so changing About
  // you moves all of your own places with it. Absent on About you itself and
  // on places saved before it existed — read places through
  // resolvePlaceAlertProfile().
  followsAboutYou?: boolean;
  // The answers were converted from an earlier set of questions: an age
  // group is only assumed (no age range yet), or an earlier, more careful
  // level was kept under Advanced. The person is asked to check them once;
  // saving the profile clears it. Present only when true.
  needsReview?: boolean;
};

// Where an event is in its life:
// - forecast:  the forecast reaches the alert level; nothing measured yet
// - active:    the latest reading is at or above the alert level
// - easing:    the reading dropped below, but not for long enough to clear
// - cleared:   below for long enough; kept briefly so a quick return counts
//              as the same event rather than a brand-new one
// - cancelled: a forecast the user was told about no longer reaches the
//              level; kept only until the cancellation is delivered
export type AlertEventStage =
  | 'forecast'
  | 'active'
  | 'easing'
  | 'cleared'
  | 'cancelled';

// What the user is owed a message about.
export type AlertNoticeKind =
  | 'preview' // heads-up from the forecast
  | 'breaking' // reached the level with no heads-up
  | 'escalation' // worse (or earlier) than what the user was already told
  | 'cancelled' // the heads-up no longer applies
  | 'cleared'; // all clear

// The first upcoming run of forecast hours at or above the alert level.
export type ForecastWindow = {
  startMs: number;
  endMs: number; // end of the last breaching hour
  minValue: number;
  maxValue: number;
  peakRank: number;
};

export type PendingNotice = {
  kind: AlertNoticeKind;
  // The level rank the notice is about — becomes toldRank once delivered.
  rank: number;
  // Kept from the first queued notice when a later one replaces it, so a
  // notice that keeps getting upgraded doesn't keep restarting its wait.
  queuedAtMs: number;
  // Bypasses quiet hours, the batching wait, the cooldown and the daily cap.
  urgent: boolean;
};

// One hazard at one place, from first sign to all clear. The unit of
// notification: however many hourly readings an episode spans, the user
// hears about it a handful of times.
export type AlertEvent = {
  key: string; // `${placeId}|${hazard}` — see alertEventKey()
  placeId: string;
  hazard: HazardKind;
  stage: AlertEventStage;
  openedAtMs: number;
  latestValue: number | null;
  forecast: ForecastWindow | null;
  // Set on cancellation: the new forecast's peak, so the message can say
  // what it eased to. Optional — events stored before it existed lack it.
  cancelledPeakValue?: number | null;
  // Highest level rank the user has actually been told about (-1 = never
  // told). Escalations compare against this, not against the last reading,
  // so a reading that bobs around one level never re-notifies.
  toldRank: number;
  // Start time of the heads-up the user was last told — a forecast drifting
  // earlier an hour per tick still counts as "moved earlier" against this.
  toldStartMs: number | null;
  belowSinceMs: number | null;
  clearedAtMs: number | null;
  allClearSent: boolean;
  // Last delivered breaking/escalation — drives the per-event cooldown.
  lastImmediateAtMs: number | null;
  pending: PendingNotice | null;
};

// Notices that merge into one message. Breaking and escalation share
// "live" because both say "it's bad now"; a forecast-stage escalation is a
// heads-up update, so it joins the previews.
export type AlertMessageGroup = 'live' | 'preview' | 'cancelled' | 'cleared';

// What a message is: one notice group, or one of the scheduled kinds —
// the morning "today" reminder, the no-alerts summary, a digest merging
// several of these, or the Settings sample.
export type AlertMessageKind = AlertMessageGroup | 'reminder' | 'summary' | 'digest' | 'sample';

// One push notification, possibly covering several places and both hazards.
export type AlertMessage = {
  id: string;
  group: AlertMessageKind;
  // Lower = more important; picks which messages survive the daily cap.
  priority: number;
  urgent: boolean;
  title: string;
  body: string;
  // Events this message delivers — marked as told only once it is shown.
  eventKeys: string[];
};

// One place × hazard as it stood when a message went out — a snapshot, so
// the detail sheet shows what the user was told even after the event moves
// on or the place is renamed. Its AlertPerson answers voice the advice.
export type AlertDetailItem = AlertPerson & {
  eventKey: string;
  placeId: string;
  placeLabel: string;
  latitude: number | null;
  longitude: number | null;
  hazard: HazardKind;
  stage: AlertEventStage;
  value: number | null;
  rank: number;
  forecast: ForecastWindow | null;
  caringFor: CaringFor;
};

// A delivered message, kept for the detail sheet that opens when the
// notification (or a card's alert badge) is tapped.
export type AlertMessageRecord = {
  id: string;
  title: string;
  body: string;
  sentAtMs: number;
  urgent: boolean;
  items: AlertDetailItem[];
};
