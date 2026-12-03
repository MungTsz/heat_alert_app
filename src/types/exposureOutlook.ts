// src/types/exposureOutlook.ts
import { ExposureIo, ExposurePointKind } from './exposure';

// "Tomorrow" on the Exposure tab: the exposure backend learns each person's
// usual places and hours from their own tracked days (GET /routine) and
// compares tomorrow's forecast exposure there with what is usual for them
// (GET /outlook). The app only adapts the answer and shifts its level for
// who the person is (utils/exposureOutlookLevel) — the age range and asthma
// answers never go to the backend.

// ---- App shapes (what hooks and components read) ---------------------------

// ready: items to show. computing: the backend is still working it out in
// the background — poll again. learning: not enough tracked days of this
// kind yet. stale: the routine is too old to trust. error: the backend
// couldn't produce one (an unknown status reads as this too).
export const EXPOSURE_OUTLOOK_STATUSES = ['ready', 'computing', 'learning', 'stale', 'error'] as const;
export type ExposureOutlookStatus = (typeof EXPOSURE_OUTLOOK_STATUSES)[number];

// The levels that can be ranked, lowest first — the personal shift moves up
// this list (utils/exposureOutlookLevel). "unavailable" sits outside it: a
// level with no forecast behind it is never shifted or coloured.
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
  // The backend's place text (a stay) or road name (a route); null when it
  // sent neither — the row then names the io type.
  place: string | null;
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
  // The backend's level for a general adult — shift it per person with
  // personalOutlookLevel before showing it.
  level: ExposureOutlookLevel;
};

export type ExposureOutlook = {
  date: string; // YYYY-MM-DD, HK local
  status: ExposureOutlookStatus;
  dayType: ExposureDayType | null;
  // When the backend computed it, epoch ms; null when not sent / unreadable.
  computedAtMs: number | null;
  // Learning progress, when the backend sent it (else the hook asks
  // /routine for it).
  progress: ExposureRoutineProgress | null;
  items: ExposureOutlookItem[];
};

export const EXPOSURE_ROUTINE_STATUSES = ['ready', 'learning', 'stale', 'error'] as const;
export type ExposureRoutineStatus = (typeof EXPOSURE_ROUTINE_STATUSES)[number];

export type ExposureRoutineItem = {
  hour: number;
  kind: ExposurePointKind;
  io: ExposureIo;
  place: string | null;
  road: string | null;
};

export type ExposureRoutine = {
  status: ExposureRoutineStatus;
  dayType: ExposureDayType | null;
  progress: ExposureRoutineProgress | null;
  items: ExposureRoutineItem[];
};

// What useExposureOutlook hands the card: still on the first fetch; no
// outlook to show (backend not configured, or the call failed — the card's
// empty state, no numbers); or the backend's answer. `gaveUp` is set when it
// was still "computing" after the last allowed poll.
export type ExposureOutlookState =
  | { phase: 'loading' }
  | { phase: 'unavailable' }
  | { phase: 'loaded'; outlook: ExposureOutlook; gaveUp: boolean };

// ---- Wire shapes (what the backend sends) ----------------------------------
// Only utils/exposureOutlookAdapter reads these. Every field the app does
// not strictly need is optional, and the usual range is read both nested
// (`usual: { p25, p50, p75, days }`) and flat (`usual_p25`, …), so a small
// difference in the backend's JSON is a change in the adapter alone.

export type ExposureProgressWire = { days_seen?: number | null; days_needed?: number | null };

export type ExposureUsualWire = {
  p25?: number | null;
  p50?: number | null;
  p75?: number | null;
  days?: number | null;
};

export type ExposureOutlookItemWire = {
  hour: number;
  kind?: string | null;
  io?: string | null;
  place?: string | null;
  road?: string | null;
  lead_hours?: number | null;
  usual?: ExposureUsualWire | null;
  usual_p25?: number | null;
  usual_p50?: number | null;
  usual_p75?: number | null;
  usual_days?: number | null;
  expected?: number | null;
  level?: string | null;
};

export type ExposureOutlookWire = {
  date?: string | null;
  status?: string | null;
  day_type?: string | null;
  computed_at?: string | null;
  progress?: ExposureProgressWire | null;
  items?: ExposureOutlookItemWire[] | null;
  // The backend's day summary is for a general adult, so the app builds
  // its own from the personal levels and doesn't read this.
  summary?: unknown;
};

export type ExposureRoutineItemWire = {
  hour: number;
  kind?: string | null;
  io?: string | null;
  place?: string | null;
  road?: string | null;
};

export type ExposureRoutineWire = {
  status?: string | null;
  day_type?: string | null;
  progress?: ExposureProgressWire | null;
  items?: ExposureRoutineItemWire[] | null;
};
