// src/utils/personGroup.ts
import {
  AGE_BAND_CONFIG,
  AGE_GROUP_CONFIG,
  HAZARD_KINDS,
  SENSITIVITY_CONFIG,
  SENSITIVITY_LEVEL_OFFSET,
  Sensitivity,
} from '../config/alertConfig';
import { AGE_BAND_COPY } from '../config/alertCopy';
import { ENVI_LEVELS } from '../config/enviConfig';
import { AgeBand, AgeGroup, AlertPerson, HazardKind } from '../types/alerts';

// Who a person is, worked out in one place: their age group from the age
// range they picked, how sensitive they are to each hazard, and the advice
// level that follows. Alert levels (alertProfile), push advice
// (alertProfile) and the Environmental Index card's advice (enviKeywords)
// all read these, so the three can never classify one person differently.
// Pure.

// The age group of one age in years.
export const ageGroupOfAge = (age: number): AgeGroup => {
  if (age <= AGE_GROUP_CONFIG.childMaxAge) return 'child';
  if (age >= AGE_GROUP_CONFIG.olderMinAge) return 'older';
  return 'adult';
};

const AGE_BAND_IDS: ReadonlySet<string> = new Set(AGE_BAND_CONFIG.map(b => b.band));

// A stored value that is one of today's age ranges (anything else counts as
// not given).
export const isAgeBand = (value: unknown): value is AgeBand =>
  typeof value === 'string' && AGE_BAND_IDS.has(value);

// The range an age falls in (the ranges cover every age — tested).
export const ageBandOfAge = (age: number): AgeBand =>
  (AGE_BAND_CONFIG.find(b => age >= b.minAge && (b.maxAge === null || age <= b.maxAge)) ??
    AGE_BAND_CONFIG[AGE_BAND_CONFIG.length - 1]).band;

// "Under 12", "12–17", "65 or over" — built from the range's own ages, so
// a retuned boundary can never leave a label saying the old one.
export const ageBandLabel = (ageBand: AgeBand): string => {
  const range = AGE_BAND_CONFIG.find(b => b.band === ageBand);
  if (!range) return '';
  if (range.maxAge === null) return AGE_BAND_COPY.orOver(range.minAge);
  if (range.minAge === 0) return AGE_BAND_COPY.under(range.maxAge + 1);
  return AGE_BAND_COPY.range(range.minAge, range.maxAge);
};

// The age group of a picked range; null when none was picked. A range never
// straddles a group boundary (tested), so its youngest age decides.
export const ageGroupOf = (ageBand: AgeBand | null): AgeGroup | null => {
  if (ageBand === null) return null;
  const range = AGE_BAND_CONFIG.find(b => b.band === ageBand);
  return range ? ageGroupOfAge(range.minAge) : null;
};

// The age group the app uses for a person: from the age range; without
// one, the group carried over from an earlier answer (until confirmed);
// otherwise an adult — an unanswered question never makes advice or alerts
// more careful than someone asked for.
export const ageGroupFor = (person: AlertPerson): AgeGroup =>
  ageGroupOf(person.ageBand) ?? person.assumedAgeGroup ?? 'adult';

// How much care this person needs with one hazard: the more careful of
// their age group's and (with asthma) asthma's.
export const sensitivityOf = (person: AlertPerson, hazard: HazardKind): Sensitivity => {
  const candidates: Sensitivity[] = [SENSITIVITY_CONFIG.ageGroups[ageGroupFor(person)][hazard]];
  if (person.hasAsthma) candidates.push(SENSITIVITY_CONFIG.asthma[hazard]);
  return candidates.reduce((most, s) =>
    SENSITIVITY_LEVEL_OFFSET[s] > SENSITIVITY_LEVEL_OFFSET[most] ? s : most,
  );
};

// Anyone the conditions are harder on than a general adult, for either
// hazard — the "Go indoors soon" escalation is for them.
export const isMoreAtRisk = (person: AlertPerson): boolean =>
  HAZARD_KINDS.some(hazard => sensitivityOf(person, hazard) !== 'general');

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
): number | null => {
  if (level === null) return null;
  if (level <= 1) return level;
  return Math.min(MAX_LEVEL, level + SENSITIVITY_LEVEL_OFFSET[sensitivityOf(person, hazard)]);
};
