// src/utils/exposureLevel.ts
import { AQHI_PERCENT_AR_UPPER, EXPOSURE_LEVEL_CONFIG } from '../config/exposureLevelConfig';
import { AlertPerson } from '../types/alerts';
import { DailyExposureEntry, ExposureIo, ExposurePointKind, ExposureReport } from '../types/exposure';
import { AQHI_LEVELS_ORDERED, AqhiLevel } from '../types/settings';
import { formatAqhiValue, getAqhiInfo } from './aqhiUtils';
import { outlookShiftFor } from './exposureOutlookLevel';
import { addHkDays, toHkTimestamp } from './hkDate';

// How high exposure is, on the AQHI's own steps (see exposureLevelConfig),
// and whether it has stayed high for days in a row. Pure.

const MS_PER_HOUR = 60 * 60 * 1000;

// "Like AQHI N": 1-10, and 11 for 10+ (the app's AQHI convention).
export const aqhiEquivalentOf = (percentArPerHour: number): number => {
  const band = AQHI_PERCENT_AR_UPPER.findIndex(upper => percentArPerHour <= upper);
  return band === -1 ? AQHI_PERCENT_AR_UPPER.length + 1 : band + 1;
};

export type ExposureLevelView = {
  aqhi: number; // 1-11
  aqhiLabel: string; // "5", "10+"
  level: AqhiLevel;
  color: string; // the AQHI legend's colour for that value
};

// Category and colour come from aqhiUtils, so an exposure level can never
// disagree with how the app classifies an AQHI reading.
export const exposureLevelOf = (percentArPerHour: number): ExposureLevelView => {
  const aqhi = aqhiEquivalentOf(percentArPerHour);
  const info = getAqhiInfo(aqhi);
  return { aqhi, aqhiLabel: formatAqhiValue(aqhi), level: info.classification as AqhiLevel, color: info.color };
};

export const levelRank = (level: AqhiLevel): number => AQHI_LEVELS_ORDERED.indexOf(level);

export type DayExposure = {
  date: string;
  total: number; // %AR·h
  scoredHours: number;
  // Total ÷ scored hours — the time-weighted mean %AR; null with no
  // scored time at all.
  percentArPerHour: number | null;
  // Enough scored hours to judge the whole day (EXPOSURE_LEVEL_CONFIG).
  complete: boolean;
};

// Only time inside Hong Kong with an exposure value counts: outside-HK rows
// and rows the backend couldn't score carry no exposure (0) and would
// otherwise pull the average down.
export const dayExposureOf = (date: string, report: ExposureReport): DayExposure => {
  const scored = report.segments.filter(s => s.inHk && s.exposure > 0);
  const total = scored.reduce((sum, s) => sum + s.exposure, 0);
  const scoredHours = scored.reduce((sum, s) => sum + Math.max(0, s.endTime - s.startTime), 0) / MS_PER_HOUR;
  return {
    date,
    total,
    scoredHours,
    percentArPerHour: scoredHours > 0 ? total / scoredHours : null,
    complete: scoredHours >= EXPOSURE_LEVEL_CONFIG.minHoursPerDay,
  };
};

// The level from which this person is warned about days in a row.
export const persistentWarnLevelFor = (person: AlertPerson): AqhiLevel =>
  AQHI_LEVELS_ORDERED[
    Math.max(
      levelRank(EXPOSURE_LEVEL_CONFIG.minWarnLevel),
      levelRank(EXPOSURE_LEVEL_CONFIG.warnFromLevel) - outlookShiftFor(person),
    )
  ];

// Where most of the high days' exposure came from: the clock hour and kind
// of time (a walk, a ride, a stay at home …) with the largest share.
export type ExposureSource = { hour: number; io: ExposureIo; kind: ExposurePointKind; road: string | null };

export type PersistentExposure = {
  // The streak, oldest first; empty when the latest day isn't high.
  days: DayExposure[];
  warnLevel: AqhiLevel;
  warn: boolean;
  // Over the streak: mean %AR per hour and its level; null without a streak.
  percentArPerHour: number | null;
  level: ExposureLevelView | null;
  source: ExposureSource | null;
};

const hourOf = (ms: number): number => Number(toHkTimestamp(new Date(ms)).slice(8, 10));

const largestSource = (reports: ExposureReport[]): ExposureSource | null => {
  const sums = new Map<string, { source: ExposureSource; total: number; roads: Map<string, number> }>();
  for (const report of reports) {
    for (const s of report.segments) {
      if (!s.inHk || s.exposure <= 0) continue;
      const kind = s.kind ?? 'stay';
      const key = `${hourOf(s.startTime)}|${s.io}|${kind}`;
      const entry = sums.get(key) ?? {
        source: { hour: hourOf(s.startTime), io: s.io, kind, road: null },
        total: 0,
        roads: new Map<string, number>(),
      };
      entry.total += s.exposure;
      if (s.roadName) entry.roads.set(s.roadName, (entry.roads.get(s.roadName) ?? 0) + s.exposure);
      sums.set(key, entry);
    }
  }
  const top = [...sums.values()].sort((a, b) => b.total - a.total)[0];
  if (!top) return null;
  const road = [...top.roads.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { ...top.source, road: top.source.kind === 'route' ? road : null };
};

// Days in a row, counted back from yesterday (today isn't over), whose
// average reaches the person's warning level. A missing or half-tracked day
// ends the streak: there is no saying it was high. Warns from
// EXPOSURE_LEVEL_CONFIG.persistentMinDays days.
export const persistentExposureFor = (
  history: readonly DailyExposureEntry[],
  person: AlertPerson,
  todayKey: string,
): PersistentExposure => {
  const warnLevel = persistentWarnLevelFor(person);
  const byDate = new Map(history.map(entry => [entry.date, entry]));
  const streak: { day: DayExposure; report: ExposureReport }[] = [];
  for (let back = 1; back <= EXPOSURE_LEVEL_CONFIG.lookbackDays; back++) {
    const date = addHkDays(todayKey, -back);
    const entry = byDate.get(date);
    if (!entry) break;
    const day = dayExposureOf(date, entry.report);
    if (!day.complete || day.percentArPerHour === null) break;
    if (levelRank(exposureLevelOf(day.percentArPerHour).level) < levelRank(warnLevel)) break;
    streak.unshift({ day, report: entry.report });
  }
  if (streak.length === 0) {
    return { days: [], warnLevel, warn: false, percentArPerHour: null, level: null, source: null };
  }
  const total = streak.reduce((sum, s) => sum + s.day.total, 0);
  const hours = streak.reduce((sum, s) => sum + s.day.scoredHours, 0);
  const percentArPerHour = total / hours;
  return {
    days: streak.map(s => s.day),
    warnLevel,
    warn: streak.length >= EXPOSURE_LEVEL_CONFIG.persistentMinDays,
    percentArPerHour,
    level: exposureLevelOf(percentArPerHour),
    source: largestSource(streak.map(s => s.report)),
  };
};
