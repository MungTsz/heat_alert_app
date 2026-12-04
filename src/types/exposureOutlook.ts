// src/types/exposureOutlook.ts
import { ExposureIo, ExposurePointKind } from './exposure';

// "Tomorrow" on the Exposure tab: the exposure backend learns each person's
// usual places and hours from their own tracked days (GET /routine) and
// compares tomorrow's forecast exposure there with what is usual for them
// (GET /outlook). The app only adapts the answer and decides, for who the
// person is, from which level a time is a warning (utils/exposureOutlookLevel)
// — the age range and asthma answers never go to the backend.

// ---- App shapes (what hooks and components read) ---------------------------

// ready: items to show. computing: the backend is still working it out in
// the background — poll again. learning: not enough tracked days of this
// kind yet. stale: the routine is too old to trust. error: the backend
// couldn't produce one (an unknown status reads as this too).
export const EXPOSURE_OUTLOOK_STATUSES = ['ready', 'computing', 'learning', 'stale', 'error'] as const;
export type ExposureOutlookStatus = (typeof EXPOSURE_OUTLOOK_STATUSES)[number];

// The levels that can be ranked, lowest first — a person's warning level
// is one of them (utils/exposureOutlookLevel). "unavailable" sits outside
// it: a level with no forecast behind it is never a warning or coloured.
export const EXPOSURE_OUTLOOK_RANKED_LEVELS = ['usual', 'higher', 'much_higher'] as const;
export type ExposureOutlookRankedLevel = (typeof EXPOSURE_OUTLOOK_RANKED_LEVELS)[number];
export type ExposureOutlookLevel = ExposureOutlookRankedLevel | 'unavailable';
export const EXPOSURE_OUTLOOK_LEVELS: readonly ExposureOutlookLevel[] = [
  ...EXPOSURE_OUTLOOK_RANKED_LEVELS,
  'unavailable',
];

// The routine is learned separately for weekdays and weekend days (people
// go to different places on each).
export const EXPOSURE_DAY_TYPES = ['weekday', 'weekend'] as const;
export type ExposureDayType = (typeof EXPOSURE_DAY_TYPES)[number];

// How far the backend has got learning the routine: "4 of 6 weekdays".
export type ExposureRoutineProgress = { daysSeen: number; daysNeeded: number };

// The person's usual exposure at one item-hour: the middle half of their
// past days (25th to 75th percentile) and the median.
export type ExposureUsualRange = { p25: number; p50: number; p75: number };

// One usual hour of tomorrow: a stay at a place or a route on a road.
export type ExposureOutlookItem = {
  hour: number; // 0-23, HK local
  kind: ExposurePointKind;
  io: ExposureIo;
  // A route's first named road (the backend names no places, so a stay —
  // and a route without a named road — is called by its io type: "Home",
  // "MTR"); null otherwise.
  road: string | null;
  // How far ahead of this hour the forecast was made; null when not sent.
  leadHours: number | null;
  // null with `expected` null whenever the backend couldn't score the hour;
  // the level is then always 'unavailable' (adapter rule), so a colour is
  // never shown without numbers behind it.
  usual: ExposureUsualRange | null;
  // How many past days of this day type the usual range is built from.
  usualDays: number | null;
  expected: number | null;
  // The backend's level: how tomorrow compares with this person's own
  // usual. Always shown as it is — who the person is only decides from
  // which level a row is a warning (isOutlookWarning).
  level: ExposureOutlookLevel;
};

export type ExposureOutlook = {
  date: string; // YYYY-MM-DD, HK local
  status: ExposureOutlookStatus;
  dayType: ExposureDayType | null;
  // When the backend computed it, epoch ms; null when not sent / unreadable.
  computedAtMs: number | null;
  // The HK day the routine was learnt up to (YYYY-MM-DD); null when not
  // sent. The hook asks /routine as of this day for learning progress.
  asOf: string | null;
  // Learning progress: /outlook never sends it, so the hook fills it from
  // /routine; null until then.
  progress: ExposureRoutineProgress | null;
  items: ExposureOutlookItem[];
};

export const EXPOSURE_ROUTINE_STATUSES = ['ready', 'learning', 'stale', 'error'] as const;
export type ExposureRoutineStatus = (typeof EXPOSURE_ROUTINE_STATUSES)[number];

export type ExposureRoutineItem = {
  hour: number;
  kind: ExposurePointKind;
  io: ExposureIo;
  road: string | null;
};

export type ExposureRoutine = {
  status: ExposureRoutineStatus;
  dayType: ExposureDayType | null;
  progress: ExposureRoutineProgress | null;
  items: ExposureRoutineItem[];
};

// Whose outlook a card is about: the phone's owner ("your routine") or a
// family member on the Exposure tab ("Mum’s routine", "Remind Mum: …").
export type OutlookWho = { kind: 'self' } | { kind: 'family'; name: string };
export const OUTLOOK_SELF: OutlookWho = { kind: 'self' };

// What useExposureOutlook hands the card: still on the first fetch; no
// outlook to show (backend not configured, or the call failed — the card's
// empty state, no numbers); or the backend's answer. `gaveUp` is set when it
// was still "computing" after the last allowed poll.
export type ExposureOutlookState =
  | { phase: 'loading' }
  | { phase: 'unavailable' }
  | { phase: 'loaded'; outlook: ExposureOutlook; gaveUp: boolean };

// ---- Wire shapes (what the backend sends) ----------------------------------
// GET /routine/{pid} and GET /outlook/{pid} as documented in the exposure
// backend's docs/API.md ("Read the routine" / "Read the outlook"). Only
// utils/exposureOutlookAdapter reads these. Fields the app doesn't use
// (points, candidates, excluded, summary, unit_note, ...) are left out;
// everything is optional so a missing field degrades to "--" instead of a
// crash.

export type ExposureProgressWire = { observed_days?: number | null; days_needed?: number | null };

// One routine item (a stay in one HK clock hour, or a whole trip).
export type ExposureRoutineItemWire = {
  id?: string | null;
  day_type?: string | null;
  kind?: string | null; // 'stay' | 'route'
  io?: string | null;
  hour_start?: string | null; // 'HH': a stay's hour, a trip's usual departure hour
  departure?: string | null; // trips: usual departure 'HH:MM'
  arrival?: string | null;
  road_names?: string[] | null; // stay: the named road within 100 m; trip: its vehicle roads, in order
  occurrences?: number | null;
  observed_days?: number | null;
};

export type ExposureUsualWire = {
  occurrences?: number | null; // settled past occurrences with exposure values
  p25?: number | null;
  p50?: number | null;
  p75?: number | null;
};

export type ExposureOutlookItemWire = ExposureRoutineItemWire & {
  hour?: string | null; // stays: 'HH' on the target day; null for trips (they use departure)
  lead_hours?: number | null;
  usual?: ExposureUsualWire | null;
  expected?: number | null;
  level?: string | null;
  unavailable_reason?: string | null;
};

export type ExposureOutlookWire = {
  pid?: string | null;
  date?: string | null;
  day_type?: string | null;
  status?: string | null;
  as_of?: string | null; // the HK day the routine was learnt up to
  computed_at?: string | null; // ISO 8601 UTC
  items?: ExposureOutlookItemWire[] | null;
  // The backend's day summary is for a general adult, so the app builds
  // its own from the personal levels and doesn't read it.
  summary?: unknown;
  error_detail?: string | null;
};

export type ExposureRoutineWire = {
  pid?: string | null;
  as_of?: string | null;
  day_type?: string | null;
  status?: string | null;
  progress?: ExposureProgressWire | null;
  items?: ExposureRoutineItemWire[] | null;
};
