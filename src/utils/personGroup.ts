// src/utils/personGroup.ts
import {
  AGE_GROUP_CONFIG,
  HAZARD_KINDS,
  SENSITIVITY_CONFIG,
  SENSITIVITY_LEVEL_OFFSET,
  Sensitivity,
} from '../config/alertConfig';
import { ENVI_LEVELS } from '../config/enviConfig';
import { AgeGroup, AlertPerson, HazardKind } from '../types/alerts';
import { toHkDateKey } from './hkDate';

// Who a person is, worked out in one place: their age group from the birth
// year, how sensitive they are to each hazard, and the advice level that
// follows. Alert levels (alertProfile), push advice (alertProfile) and the
// Environmental Index card's advice (enviKeywords) all read these, so the
// three can never classify one person differently. Pure; `nowMs` only
// gives the current year.

// The year on the Hong Kong calendar, whatever the phone's own timezone.
export const hkYearOf = (nowMs: number): number => Number(toHkDateKey(new Date(nowMs)).slice(0, 4));

// A birth year the question accepts: a whole year, not in the future, and
// not more than AGE_GROUP_CONFIG.maxAgeYears ago.
export const isValidBirthYear = (year: number, nowMs: number): boolean => {
  const thisYear = hkYearOf(nowMs);
  return Number.isInteger(year) && year <= thisYear && year >= thisYear - AGE_GROUP_CONFIG.maxAgeYears;
};

// The age group of a birth year; null when there is none (or it is not a
// believable year). With only the year, someone is either (this year −
// birth year) or one less, depending on their birthday — each boundary
// takes the more careful side, so nobody is left out of a group they might
// belong to (the two boundaries are far apart, so no one is both).
export const ageGroupOf = (birthYear: number | null, nowMs: number): AgeGroup | null => {
  if (birthYear === null || !isValidBirthYear(birthYear, nowMs)) return null;
  const oldest = hkYearOf(nowMs) - birthYear;
  const youngest = oldest - 1;
  if (youngest <= AGE_GROUP_CONFIG.childMaxAge) return 'child';
  if (oldest >= AGE_GROUP_CONFIG.olderMinAge) return 'older';
  return 'adult';
};

// The age group the app uses for a person: from the birth year; without
// one, the group carried over from an earlier answer (until confirmed);
// otherwise an adult — a skipped question never makes advice or alerts
// more careful than someone asked for.
export const ageGroupFor = (person: AlertPerson, nowMs: number): AgeGroup =>
  ageGroupOf(person.birthYear, nowMs) ?? person.assumedAgeGroup ?? 'adult';

// How much care this person needs with one hazard: the more careful of
// their age group's and (with asthma) asthma's.
export const sensitivityOf = (
  person: AlertPerson,
  hazard: HazardKind,
  nowMs: number,
): Sensitivity => {
  const candidates: Sensitivity[] = [SENSITIVITY_CONFIG.ageGroups[ageGroupFor(person, nowMs)][hazard]];
  if (person.hasAsthma) candidates.push(SENSITIVITY_CONFIG.asthma[hazard]);
  return candidates.reduce((most, s) =>
    SENSITIVITY_LEVEL_OFFSET[s] > SENSITIVITY_LEVEL_OFFSET[most] ? s : most,
  );
};

// Anyone the conditions are harder on than a general adult, for either
// hazard — the "Go indoors soon" escalation is for them.
export const isMoreAtRisk = (person: AlertPerson, nowMs: number): boolean =>
  HAZARD_KINDS.some(hazard => sensitivityOf(person, hazard, nowMs) !== 'general');

const MAX_LEVEL = ENVI_LEVELS.length;

// The level whose advice fits this person: the hazard's own level (1-5)
// moved up by their sensitivity, capped at the top. Level 1 stays 1 for
// everyone — it is calm air or no heat caution at all (heat's level 1
// includes cold days), so there is nothing to bring forward. null without
// a reading. Only the advice uses this; the index never does.
export const adviceLevelOf = (
  level: number | null,
  person: AlertPerson,
  hazard: HazardKind,
  nowMs: number,
): number | null => {
  if (level === null) return null;
  if (level <= 1) return level;
  return Math.min(MAX_LEVEL, level + SENSITIVITY_LEVEL_OFFSET[sensitivityOf(person, hazard, nowMs)]);
};
