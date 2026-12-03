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
} from '../types/exposureOutlook';
import { formatRoadName } from './exposureFormat';
import { formatHourLabel } from './exposureHourlyBuckets';
import { toHkTimestamp } from './hkDate';
import { outlookLevelRank, personalOutlookLevel } from './exposureOutlookLevel';

// Everything the "Tomorrow" card and its item sheet say, worked out from
// the hook's state and the owner's About you answers. Pure, so the samples'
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
  // The level this person sees (shifted for who they are).
  level: ExposureOutlookLevel;
  time: string;
  place: string;
  levelLabel: string;
  // null for an unavailable row: dashed grey outline and "--", no marker.
  bar: RangeBarGeometry | null;
  a11yLabel: string;
};

export type OutlookMessageReason = 'learning' | 'stale' | 'unavailable' | 'empty' | 'slow';

export type OutlookCardView =
  | { kind: 'working'; header: string; message: string }
  | { kind: 'message'; reason: OutlookMessageReason; header: string; message: string; footer: string[] }
  | {
      kind: 'rows';
      header: string;
      summary: string;
      // The day's highest personal level — colours the summary's dot.
      summaryLevel: ExposureOutlookLevel;
      rows: OutlookRowView[];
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

// The row's place text: the backend's place or road, else the io type's
// own name ("Home", "MTR") so a row is never blank.
export const outlookPlaceText = (item: ExposureOutlookItem): string => {
  if (item.kind === 'route' && item.road) return formatRoadName(item.road);
  return item.place ?? (item.road ? formatRoadName(item.road) : EXPOSURE_IO_CONFIG[item.io].label);
};

const daysWord = (dayType: ExposureDayType | null): string =>
  dayType ? EXPOSURE_OUTLOOK_COPY.dayTypeDays[dayType] : EXPOSURE_OUTLOOK_COPY.dayTypeDaysUnknown;

const footerFor = (dayType: ExposureDayType | null, computedAtMs: number | null): string[] => [
  dayType ? EXPOSURE_OUTLOOK_COPY.basedOn[dayType] : EXPOSURE_OUTLOOK_COPY.basedOnUnknown,
  EXPOSURE_OUTLOOK_COPY.forecastNote,
  ...(computedAtMs !== null
    ? [EXPOSURE_OUTLOOK_COPY.updatedAt(formatHkClockMinutes(computedAtMs))]
    : []),
];

export const outlookRowViewFor = (item: ExposureOutlookItem, person: AlertPerson): OutlookRowView => {
  const level = personalOutlookLevel(item.level, person);
  const time = formatHourLabel(item.hour);
  const place = outlookPlaceText(item);
  const levelLabel = EXPOSURE_OUTLOOK_COPY.levelLabel[level];
  return {
    key: `${item.hour}-${item.kind}-${item.io}-${place}`,
    item,
    level,
    time,
    place,
    levelLabel,
    bar: level === 'unavailable' ? null : rangeBarGeometryFor(item.usual, item.expected),
    a11yLabel: EXPOSURE_OUTLOOK_COPY.rowA11y(time, place, EXPOSURE_OUTLOOK_COPY.levelPhrase[level]),
  };
};

// The header's one line, from the day's highest personal level: how many
// of the usual times reach it ("Higher than usual at 2 of your usual
// times"); a calm line when every time is as usual.
export const outlookSummaryFor = (
  rows: OutlookRowView[],
): { summary: string; summaryLevel: ExposureOutlookLevel } => {
  const highest = rows.reduce<ExposureOutlookLevel>(
    (top, row) => (outlookLevelRank(row.level) > outlookLevelRank(top) ? row.level : top),
    'unavailable',
  );
  if (highest === 'unavailable') {
    return { summary: EXPOSURE_OUTLOOK_COPY.summaryUnavailable, summaryLevel: highest };
  }
  if (highest === 'usual') {
    return { summary: EXPOSURE_OUTLOOK_COPY.summaryAllUsual, summaryLevel: highest };
  }
  const count = rows.filter(row => row.level === highest).length;
  return {
    summary: EXPOSURE_OUTLOOK_COPY.summaryAtTimes(EXPOSURE_OUTLOOK_COPY.levelPhrase[highest], count),
    summaryLevel: highest,
  };
};

export const outlookCardViewFor = (
  state: ExposureOutlookState,
  person: AlertPerson,
  date: string,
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
              outlook.progress.daysSeen,
              outlook.progress.daysNeeded,
              daysWord(outlook.dayType),
            )
          : EXPOSURE_OUTLOOK_COPY.learningNoProgress,
      );
    case 'stale':
      return message('stale', EXPOSURE_OUTLOOK_COPY.stale);
    case 'error':
      return message('unavailable', EXPOSURE_OUTLOOK_COPY.unavailable);
    case 'ready': {
      const footer = footerFor(outlook.dayType, outlook.computedAtMs);
      if (outlook.items.length === 0) return message('empty', EXPOSURE_OUTLOOK_COPY.empty, footer);
      const rows = outlook.items.map(item => outlookRowViewFor(item, person));
      return { kind: 'rows', header, ...outlookSummaryFor(rows), rows, footer };
    }
  }
};

export type OutlookItemDetail = { title: string; levelPhrase: string; lines: string[] };

const formatValue = (value: number): string => value.toFixed(EXPOSURE_OUTLOOK_CONFIG.valueDecimals);

// The item sheet's words: what the range means, the numbers, how many past
// days it rests on, how far ahead the forecast was made, and that more
// sensitive people see warnings one level earlier (and whether this
// person's level was moved).
export const outlookItemDetailFor = (
  row: OutlookRowView,
  dayType: ExposureDayType | null,
): OutlookItemDetail => {
  const { item, level } = row;
  const lines: string[] = [];
  // The band and dot are only explained where they are drawn.
  if (level !== 'unavailable' && item.usual && item.expected !== null) {
    lines.push(
      EXPOSURE_OUTLOOK_COPY.sheetRangeMeaning,
      EXPOSURE_OUTLOOK_COPY.sheetValues(
        formatValue(item.usual.p25),
        formatValue(item.usual.p75),
        formatValue(item.expected),
      ),
    );
  } else {
    lines.push(EXPOSURE_OUTLOOK_COPY.sheetNoValues);
  }
  if (item.usualDays !== null) {
    lines.push(EXPOSURE_OUTLOOK_COPY.sheetBasedOnDays(item.usualDays, daysWord(dayType)));
  }
  if (item.leadHours !== null) {
    lines.push(EXPOSURE_OUTLOOK_COPY.sheetLeadTime(Math.round(item.leadHours)));
  }
  lines.push(EXPOSURE_OUTLOOK_COPY.sheetSensitive);
  if (level !== item.level) {
    lines.push(EXPOSURE_OUTLOOK_COPY.sheetShiftedForYou(EXPOSURE_OUTLOOK_COPY.levelLabel[item.level]));
  }
  return {
    title: EXPOSURE_OUTLOOK_COPY.sheetTitle(row.time, row.place),
    levelPhrase: EXPOSURE_OUTLOOK_COPY.levelPhrase[level],
    lines,
  };
};
