// src/utils/exposureOutlookView.ts
import { EXPOSURE_OUTLOOK_COPY, TIME_COPY } from '../config/alertCopy';
import { EXPOSURE_IO_CONFIG } from '../config/exposureIoConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import {
  ExposureDayType,
  ExposureOutlookItem,
  ExposureOutlookLevel,
  ExposureOutlookState,
  ExposureUsualRange,
  OUTLOOK_SELF,
  OutlookWho,
} from '../types/exposureOutlook';
import { adviceGroupFor } from './alertProfile';
import { formatRoadName } from './exposureFormat';
import { formatHourLabel } from './exposureHourlyBuckets';
import { toHkTimestamp } from './hkDate';
import { isOutlookWarning, outlookWarnLevelFor } from './exposureOutlookLevel';

// Everything the "Tomorrow" card and its item sheet say, worked out from
// the hook's state, the person's answers (the owner's About you, or a
// family member's) and whose card it is. Pure, so the samples'
// snapshot (exposureOutlookSamples) catalogues exactly what the screen
// shows, and the components only lay it out.

// Where the expected value and the usual band sit on a row's bar, as
// fractions 0-1 of its width. The bar starts at 0, so the band's place
// says how much exposure is usual there, and the marker's distance past it
// how much more tomorrow brings.
export type RangeBarGeometry = { bandStart: number; bandEnd: number; marker: number };

export type OutlookRowView = {
  key: string;
  item: ExposureOutlookItem;
  // The backend's level, as it is — how tomorrow compares with the person's
  // own usual (never moved for who they are).
  level: ExposureOutlookLevel;
  // Whether this person should watch this time (their warning level, see
  // isOutlookWarning).
  warn: boolean;
  time: string;
  place: string;
  levelLabel: string;
  // null for an unavailable row: dashed grey outline and "--", no marker.
  bar: RangeBarGeometry | null;
  // One thing to do, only on a warning row.
  action: string | null;
  a11yLabel: string;
};

export type OutlookMessageReason = 'learning' | 'stale' | 'unavailable' | 'empty' | 'slow';

// warn: at least one time to watch; calm: numbers, but nothing to watch;
// none: no time has numbers.
export type OutlookVerdictTone = 'warn' | 'calm' | 'none';
export type OutlookVerdict = { tone: OutlookVerdictTone; title: string; detail: string | null };

export type OutlookCardView =
  | { kind: 'working'; header: string; message: string }
  | { kind: 'message'; reason: OutlookMessageReason; header: string; message: string; footer: string[] }
  | {
      kind: 'rows';
      header: string;
      verdict: OutlookVerdict;
      // The times to watch, in time order, each with its action — shown.
      warnings: OutlookRowView[];
      // Every other time, in time order — collapsed under "Other times".
      others: OutlookRowView[];
      footer: string[];
    };

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export const rangeBarGeometryFor = (
  usual: ExposureUsualRange | null,
  expected: number | null,
): RangeBarGeometry | null => {
  if (usual === null || expected === null) return null;
  const max = Math.max(usual.p75, expected) * (1 + EXPOSURE_OUTLOOK_CONFIG.barHeadroom);
  if (!(max > 0)) return null;
  return {
    bandStart: clamp01(usual.p25 / max),
    bandEnd: clamp01(usual.p75 / max),
    marker: clamp01(expected / max),
  };
};

// "Fri 4 Dec" from a YYYY-MM-DD key (a calendar date: no time zone maths).
export const formatOutlookDate = (dateKey: string): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = TIME_COPY.weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return EXPOSURE_OUTLOOK_COPY.dateLabel(weekday, d, EXPOSURE_OUTLOOK_COPY.months[m - 1]);
};

// "6:05 pm" in HK time. HK is a whole-hour offset from UTC, so the minutes
// are UTC's.
export const formatHkClockMinutes = (ms: number): string => {
  const hour = Number(toHkTimestamp(new Date(ms)).slice(8, 10));
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const minutes = new Date(ms).getUTCMinutes().toString().padStart(2, '0');
  return `${hour12}:${minutes} ${hour < 12 ? TIME_COPY.am : TIME_COPY.pm}`;
};

// The row's place text: a route's road, else the io type's own name
// ("Home", "MTR") — the backend names no places — so a row is never blank.
export const outlookPlaceText = (item: ExposureOutlookItem): string =>
  item.road ? formatRoadName(item.road) : EXPOSURE_IO_CONFIG[item.io].label;

const daysWord = (dayType: ExposureDayType | null): string =>
  dayType ? EXPOSURE_OUTLOOK_COPY.dayTypeDays[dayType] : EXPOSURE_OUTLOOK_COPY.dayTypeDaysUnknown;

// "your" / "Mum’s".
const whoseOf = (who: OutlookWho): string =>
  who.kind === 'self' ? EXPOSURE_OUTLOOK_COPY.yourPossessive : EXPOSURE_OUTLOOK_COPY.possessive(who.name);

// The owner's sentence, or the reminder to pass on to a family member.
const voiced = (
  sentence: { self: string; family: (name: string) => string },
  who: OutlookWho,
): string => (who.kind === 'self' ? sentence.self : sentence.family(who.name));

// One short line: what the levels compare with, and that it's a forecast.
const footerFor = (
  dayType: ExposureDayType | null,
  computedAtMs: number | null,
  who: OutlookWho,
): string[] => [
  EXPOSURE_OUTLOOK_COPY.footer(
    whoseOf(who),
    daysWord(dayType),
    computedAtMs !== null ? formatHkClockMinutes(computedAtMs) : null,
  ),
];

// Which action fits what the person is doing at that time: a walk, a ride
// on the road or the MTR, a stay outdoors, or a stay indoors.
export type OutlookActionKey = keyof typeof EXPOSURE_OUTLOOK_COPY.action;
export const outlookActionKeyFor = (item: Pick<ExposureOutlookItem, 'io' | 'kind'>): OutlookActionKey => {
  switch (item.io) {
    case 'Outdoor':
      return item.kind === 'route' ? 'walk' : 'outdoorStay';
    case 'Vehicle':
      return 'vehicle';
    case 'MTR':
      return 'mtr';
    default:
      return 'indoorStay';
  }
};

// The action for a warning row, with the inhaler reminder for someone
// whose air-quality advice is asthma's (the same adviceGroupFor as alerts)
// — said once, on the day's first warning, not repeated on every row.
export const outlookActionFor = (
  item: ExposureOutlookItem,
  person: AlertPerson,
  who: OutlookWho,
  withInhaler = true,
): string => {
  const sentences = [voiced(EXPOSURE_OUTLOOK_COPY.action[outlookActionKeyFor(item)], who)];
  if (withInhaler && adviceGroupFor(person, EXPOSURE_OUTLOOK_CONFIG.sensitivityHazard) === 'asthma') {
    sentences.push(voiced(EXPOSURE_OUTLOOK_COPY.inhaler, who));
  }
  return sentences.join(' ');
};

export const outlookRowViewFor = (
  item: ExposureOutlookItem,
  person: AlertPerson,
  who: OutlookWho = OUTLOOK_SELF,
  withInhaler = true,
): OutlookRowView => {
  const level = item.level;
  const warn = isOutlookWarning(level, person);
  const time = formatHourLabel(item.hour);
  const place = outlookPlaceText(item);
  const action = warn ? outlookActionFor(item, person, who, withInhaler) : null;
  return {
    key: `${item.hour}-${item.kind}-${item.io}-${place}`,
    item,
    level,
    warn,
    time,
    place,
    levelLabel: EXPOSURE_OUTLOOK_COPY.levelLabel[level],
    bar: level === 'unavailable' ? null : rangeBarGeometryFor(item.usual, item.expected),
    action,
    a11yLabel: EXPOSURE_OUTLOOK_COPY.rowA11y(time, place, EXPOSURE_OUTLOOK_COPY.levelPhrase[level], action),
  };
};

// The verdict box: how many times to watch, else that nothing reaches this
// person's warning level, else that no time has a forecast.
export const outlookVerdictFor = (
  rows: OutlookRowView[],
  person: AlertPerson,
  who: OutlookWho,
  dayType: ExposureDayType | null,
): OutlookVerdict => {
  const warnings = rows.filter(row => row.warn).length;
  if (warnings > 0) {
    return {
      tone: 'warn',
      title: EXPOSURE_OUTLOOK_COPY.verdictWarn(warnings),
      detail: EXPOSURE_OUTLOOK_COPY.verdictWarnDetail(whoseOf(who), daysWord(dayType)),
    };
  }
  if (rows.every(row => row.level === 'unavailable')) {
    return { tone: 'none', title: EXPOSURE_OUTLOOK_COPY.verdictNone, detail: null };
  }
  return {
    tone: 'calm',
    title: EXPOSURE_OUTLOOK_COPY.verdictCalm,
    detail: EXPOSURE_OUTLOOK_COPY.verdictCalmDetail(
      EXPOSURE_OUTLOOK_COPY.warnCompare[outlookWarnLevelFor(person)],
      whoseOf(who),
    ),
  };
};

export const outlookCardViewFor = (
  state: ExposureOutlookState,
  person: AlertPerson,
  date: string,
  who: OutlookWho = OUTLOOK_SELF,
): OutlookCardView => {
  const header = EXPOSURE_OUTLOOK_COPY.header(formatOutlookDate(date));
  const message = (reason: OutlookMessageReason, text: string, footer: string[] = []): OutlookCardView => ({
    kind: 'message',
    reason,
    header,
    message: text,
    footer,
  });

  if (state.phase === 'loading') {
    return { kind: 'working', header, message: EXPOSURE_OUTLOOK_COPY.computing };
  }
  if (state.phase === 'unavailable') return message('unavailable', EXPOSURE_OUTLOOK_COPY.unavailable);

  const { outlook, gaveUp } = state;
  switch (outlook.status) {
    case 'computing':
      return gaveUp
        ? message('slow', EXPOSURE_OUTLOOK_COPY.slow)
        : { kind: 'working', header, message: EXPOSURE_OUTLOOK_COPY.computing };
    case 'learning':
      return message(
        'learning',
        outlook.progress
          ? EXPOSURE_OUTLOOK_COPY.learning(
              whoseOf(who),
              outlook.progress.daysSeen,
              outlook.progress.daysNeeded,
              daysWord(outlook.dayType),
            )
          : voiced(EXPOSURE_OUTLOOK_COPY.learningNoProgress, who),
      );
    case 'stale':
      return message('stale', voiced(EXPOSURE_OUTLOOK_COPY.stale, who));
    case 'error':
      return message('unavailable', EXPOSURE_OUTLOOK_COPY.unavailable);
    case 'ready': {
      const footer = footerFor(outlook.dayType, outlook.computedAtMs, who);
      if (outlook.items.length === 0) {
        return message('empty', EXPOSURE_OUTLOOK_COPY.empty(whoseOf(who)), footer);
      }
      // The inhaler line goes on the first warning only.
      const firstWarning = outlook.items.findIndex(item => isOutlookWarning(item.level, person));
      const rows = outlook.items.map((item, i) => outlookRowViewFor(item, person, who, i === firstWarning));
      return {
        kind: 'rows',
        header,
        verdict: outlookVerdictFor(rows, person, who, outlook.dayType),
        warnings: rows.filter(row => row.warn),
        others: rows.filter(row => !row.warn),
        footer,
      };
    }
  }
};

// How many times this person should watch tomorrow — the badge on their
// chip on the Exposure tab. 0 until a ready outlook is in.
export const outlookWarningCount = (state: ExposureOutlookState, person: AlertPerson): number =>
  state.phase === 'loaded' && state.outlook.status === 'ready'
    ? state.outlook.items.filter(item => isOutlookWarning(item.level, person)).length
    : 0;

// What a row's sheet shows: the level, two numbers (the usual range and
// tomorrow's value) beside the bar, the action on a warning, and one small
// line of where the numbers come from. No paragraphs — the bar and tiles
// are the explanation.
export type OutlookItemDetail = {
  title: string;
  levelPhrase: string;
  action: string | null;
  // "1.20–1.80" / "3.10" (%AR·h); null without a forecast.
  usual: string | null;
  expected: string | null;
  // "9 past weekdays · forecast 18 h ahead"; null when neither is known.
  meta: string | null;
};

const formatValue = (value: number): string => value.toFixed(EXPOSURE_OUTLOOK_CONFIG.valueDecimals);

export const outlookItemDetailFor = (row: OutlookRowView, dayType: ExposureDayType | null): OutlookItemDetail => {
  const { item, level } = row;
  const hasNumbers = level !== 'unavailable' && item.usual !== null && item.expected !== null;
  const meta = [
    ...(item.usualDays !== null ? [EXPOSURE_OUTLOOK_COPY.sheetPastDays(item.usualDays, daysWord(dayType))] : []),
    ...(item.leadHours !== null ? [EXPOSURE_OUTLOOK_COPY.sheetLead(Math.round(item.leadHours))] : []),
  ];
  return {
    title: EXPOSURE_OUTLOOK_COPY.sheetTitle(row.time, row.place),
    levelPhrase: hasNumbers ? EXPOSURE_OUTLOOK_COPY.levelPhrase[level] : EXPOSURE_OUTLOOK_COPY.sheetNoForecast,
    action: row.action,
    usual:
      hasNumbers && item.usual
        ? EXPOSURE_OUTLOOK_COPY.sheetRange(formatValue(item.usual.p25), formatValue(item.usual.p75))
        : null,
    expected: hasNumbers && item.expected !== null ? formatValue(item.expected) : null,
    meta: meta.length > 0 ? meta.join(EXPOSURE_OUTLOOK_COPY.metaSeparator) : null,
  };
};
