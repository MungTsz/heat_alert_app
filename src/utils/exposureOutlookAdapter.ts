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

// GET /outlook and GET /routine bodies (the exposure backend's docs/API.md)
// → the app's shapes. Pure. The one place that knows the backend's field
// names: everything else reads ExposureOutlook / ExposureRoutine.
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

// "08" or "08:15" → 8; anything else (missing, "25", "8am") → null.
const hourOfClock = (raw: unknown): number | null => {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{1,2})(?::\d{2})?$/.exec(raw.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : null;
};

// A stay's hour on the target day; a trip has no `hour` and is placed at
// its usual departure. `hour_start` (the routine's own field) is the last
// resort for both.
const itemHourOf = (item: ExposureOutlookItemWire): number | null =>
  hourOfClock(item.hour) ?? hourOfClock(item.departure) ?? hourOfClock(item.hour_start);

// A route's first named road names the row ("Nathan Road"); a stay's
// road_names is just the road near it, so a stay is named by its io type.
const routeRoadOf = (item: ExposureRoutineItemWire, kind: ExposurePointKind): string | null =>
  kind === 'route' ? textOrNull(item.road_names?.find(name => textOrNull(name) !== null)) : null;

const progressOf = (raw: ExposureProgressWire | null | undefined): ExposureRoutineProgress | null => {
  const daysSeen = numberOrNull(raw?.observed_days);
  const daysNeeded = numberOrNull(raw?.days_needed);
  if (daysSeen === null || daysNeeded === null || daysNeeded <= 0) return null;
  return { daysSeen, daysNeeded };
};

const usualOf = (item: ExposureOutlookItemWire): ExposureUsualRange | null => {
  const p25 = numberOrNull(item.usual?.p25);
  const p50 = numberOrNull(item.usual?.p50);
  const p75 = numberOrNull(item.usual?.p75);
  if (p25 === null || p50 === null || p75 === null || p25 > p75) return null;
  return { p25, p50, p75 };
};

// Only called with an item whose hour was readable.
const adaptOutlookItem = (item: ExposureOutlookItemWire, hour: number): ExposureOutlookItem => {
  const kind = kindOf(item.kind);
  const usual = usualOf(item);
  const expected = numberOrNull(item.expected);
  const level: ExposureOutlookLevel =
    usual === null || expected === null
      ? 'unavailable'
      : oneOf(EXPOSURE_OUTLOOK_LEVELS, item.level) ?? 'unavailable';
  return {
    hour,
    kind,
    io: normalizeExposureIo(typeof item.io === 'string' ? item.io : ''),
    road: routeRoadOf(item, kind),
    leadHours: numberOrNull(item.lead_hours),
    usual,
    usualDays: numberOrNull(item.usual?.occurrences),
    expected,
    level,
  };
};

const parseComputedAt = (raw: unknown): number | null => {
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : ms;
};

// Items with a readable hour, adapted and in time order (whatever order
// the backend sends); an item with no readable hour can't be placed on the
// card and is dropped.
const timedItems = <W, A extends { hour: number }>(
  items: W[] | null | undefined,
  hourOf: (item: W) => number | null,
  adapt: (item: W, hour: number) => A,
): A[] =>
  (items ?? [])
    .flatMap(item => {
      const hour = item ? hourOf(item) : null;
      return hour === null ? [] : [adapt(item, hour)];
    })
    .sort((a, b) => a.hour - b.hour);

// `date` is the day that was asked for — kept from the request when the
// body doesn't repeat it.
export const adaptOutlook = (wire: ExposureOutlookWire, date: string): ExposureOutlook => {
  const status: ExposureOutlookStatus = oneOf(EXPOSURE_OUTLOOK_STATUSES, wire.status) ?? 'error';
  return {
    date: textOrNull(wire.date) ?? date,
    status,
    dayType: dayTypeOf(wire.day_type),
    asOf: textOrNull(wire.as_of),
    computedAtMs: parseComputedAt(wire.computed_at),
    // /outlook carries no progress; the hook fills it from /routine.
    progress: null,
    // Rows are only shown for a ready outlook; any others are dropped so no
    // screen can show half-computed numbers.
    items: status === 'ready' ? timedItems(wire.items, itemHourOf, adaptOutlookItem) : [],
  };
};

const adaptRoutineItem = (item: ExposureRoutineItemWire, hour: number): ExposureRoutineItem => {
  const kind = kindOf(item.kind);
  return {
    hour,
    kind,
    io: normalizeExposureIo(typeof item.io === 'string' ? item.io : ''),
    road: routeRoadOf(item, kind),
  };
};

export const adaptRoutine = (wire: ExposureRoutineWire): ExposureRoutine => {
  const status: ExposureRoutineStatus = oneOf(EXPOSURE_ROUTINE_STATUSES, wire.status) ?? 'error';
  return {
    status,
    dayType: dayTypeOf(wire.day_type),
    progress: progressOf(wire.progress),
    items: timedItems(
      wire.items,
      item => hourOfClock(item.departure) ?? hourOfClock(item.hour_start),
      adaptRoutineItem,
    ),
  };
};
