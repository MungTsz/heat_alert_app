// src/utils/exposureOutlookAdapter.ts
import { normalizeExposureIo } from '../config/exposureIoConfig';
import { ExposurePointKind } from '../types/exposure';
import {
  EXPOSURE_DAY_TYPES,
  EXPOSURE_OUTLOOK_LEVELS,
  EXPOSURE_OUTLOOK_STATUSES,
  EXPOSURE_ROUTINE_STATUSES,
  ExposureDayType,
  ExposureOutlook,
  ExposureOutlookItem,
  ExposureOutlookItemWire,
  ExposureOutlookLevel,
  ExposureOutlookStatus,
  ExposureOutlookWire,
  ExposureProgressWire,
  ExposureRoutine,
  ExposureRoutineItem,
  ExposureRoutineItemWire,
  ExposureRoutineProgress,
  ExposureRoutineStatus,
  ExposureRoutineWire,
  ExposureUsualRange,
} from '../types/exposureOutlook';

// GET /outlook and GET /routine bodies → the app's shapes. Pure. The one
// place that knows the backend's field names: everything else reads
// ExposureOutlook / ExposureRoutine.
//
// Rules that keep fake-looking data off the screen:
// - an unknown status reads as 'error' (shows the empty state), an unknown
//   level as 'unavailable' (dashed grey, "--");
// - an item whose usual range or expected value is missing is always
//   'unavailable', whatever level the backend gave it — a coloured level
//   with no numbers behind it would be a claim the app can't back.

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const numberOrNull = (value: unknown): number | null => (isFiniteNumber(value) ? value : null);

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | null =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : null;

const textOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

// A route is only ever said when the backend says so; anything else is
// drawn as a stay (the safer, plainer reading).
const kindOf = (raw: unknown): ExposurePointKind => (raw === 'route' ? 'route' : 'stay');

const dayTypeOf = (raw: unknown): ExposureDayType | null => oneOf(EXPOSURE_DAY_TYPES, raw);

const progressOf = (raw: ExposureProgressWire | null | undefined): ExposureRoutineProgress | null => {
  const daysSeen = numberOrNull(raw?.days_seen);
  const daysNeeded = numberOrNull(raw?.days_needed);
  if (daysSeen === null || daysNeeded === null || daysNeeded <= 0) return null;
  return { daysSeen, daysNeeded };
};

const usualOf = (item: ExposureOutlookItemWire): ExposureUsualRange | null => {
  const p25 = numberOrNull(item.usual?.p25 ?? item.usual_p25);
  const p50 = numberOrNull(item.usual?.p50 ?? item.usual_p50);
  const p75 = numberOrNull(item.usual?.p75 ?? item.usual_p75);
  if (p25 === null || p50 === null || p75 === null || p25 > p75) return null;
  return { p25, p50, p75 };
};

const isValidHour = (hour: unknown): hour is number =>
  isFiniteNumber(hour) && Number.isInteger(hour) && hour >= 0 && hour <= 23;

export const adaptOutlookItem = (item: ExposureOutlookItemWire): ExposureOutlookItem => {
  const usual = usualOf(item);
  const expected = numberOrNull(item.expected);
  const level: ExposureOutlookLevel =
    usual === null || expected === null
      ? 'unavailable'
      : oneOf(EXPOSURE_OUTLOOK_LEVELS, item.level) ?? 'unavailable';
  return {
    hour: item.hour,
    kind: kindOf(item.kind),
    io: normalizeExposureIo(typeof item.io === 'string' ? item.io : ''),
    place: textOrNull(item.place),
    road: textOrNull(item.road),
    leadHours: numberOrNull(item.lead_hours),
    usual,
    usualDays: numberOrNull(item.usual?.days ?? item.usual_days),
    expected,
    level,
  };
};

const parseComputedAt = (raw: unknown): number | null => {
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
};

// `date` is the day that was asked for — kept from the request when the
// body doesn't repeat it.
export const adaptOutlook = (wire: ExposureOutlookWire, date: string): ExposureOutlook => {
  const status: ExposureOutlookStatus = oneOf(EXPOSURE_OUTLOOK_STATUSES, wire.status) ?? 'error';
  const items = (wire.items ?? [])
    .filter(item => isValidHour(item?.hour))
    .map(adaptOutlookItem)
    // Time order on screen, whatever order the backend sends.
    .sort((a, b) => a.hour - b.hour);
  return {
    date: textOrNull(wire.date) ?? date,
    status,
    dayType: dayTypeOf(wire.day_type),
    computedAtMs: parseComputedAt(wire.computed_at),
    progress: progressOf(wire.progress),
    // Rows are only shown for a ready outlook; any others are dropped so no
    // screen can show half-computed numbers.
    items: status === 'ready' ? items : [],
  };
};

const adaptRoutineItem = (item: ExposureRoutineItemWire): ExposureRoutineItem => ({
  hour: item.hour,
  kind: kindOf(item.kind),
  io: normalizeExposureIo(typeof item.io === 'string' ? item.io : ''),
  place: textOrNull(item.place),
  road: textOrNull(item.road),
});

export const adaptRoutine = (wire: ExposureRoutineWire): ExposureRoutine => {
  const status: ExposureRoutineStatus = oneOf(EXPOSURE_ROUTINE_STATUSES, wire.status) ?? 'error';
  return {
    status,
    dayType: dayTypeOf(wire.day_type),
    progress: progressOf(wire.progress),
    items: (wire.items ?? [])
      .filter(item => isValidHour(item?.hour))
      .map(adaptRoutineItem)
      .sort((a, b) => a.hour - b.hour),
  };
};
