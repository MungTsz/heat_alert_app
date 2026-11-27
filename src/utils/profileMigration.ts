// src/utils/profileMigration.ts
import {
  AgeBand,
  AgeGroup,
  AlertDetailItem,
  AlertPerson,
  HazardKind,
  PlaceAlertProfile,
} from '../types/alerts';
import { AqhiLevel, HeatLevel } from '../types/settings';
import { HAZARD_KINDS, PERSON_ALERT_LEVELS } from '../config/alertConfig';
import { rankOfLevel } from './hazardLevels';
import { ageBandOfAge, ageGroupOf, isAgeBand, sensitivityOf } from './personGroup';
import { toHkDateKey } from './hkDate';

// Profiles saved by earlier versions of the questions, converted on every
// read (no storage rewrite — a profile is only rewritten when next saved):
// 1. the one-choice `audience` (first version);
// 2. `identities` + regular medicine + daily activity (second version);
// 3. birth year + asthma (third version);
// 4. now: age range + asthma.
// The rule that matters: nobody's alerts may quietly come later. Pregnancy,
// heart / lung and other long-term conditions, regular medicine and "often
// outdoors" are no longer asked, so where an earlier answer gave a more
// careful level than the new answers do, that level is kept under Advanced
// and the person is asked to check once (needsReview), where they can keep
// it or go back to the suggested level.

// ---- Earlier answers (read only here) --------------------------------------

export type LegacyAudienceGroup = 'general' | 'sensitive' | 'chronic' | 'outdoor';

type LegacyIdentity =
  | 'general'
  | 'older'
  | 'pregnant'
  | 'asthma'
  | 'heartLung'
  | 'otherChronic'
  | 'child';

type LegacyPerson = {
  identities: LegacyIdentity[];
  takesRegularMedicine: boolean;
  dailyActivity: 'indoors' | 'outdoors';
};

type LegacyFields = Partial<LegacyPerson> & {
  audience?: LegacyAudienceGroup;
  // Third version: a typed birth year.
  birthYear?: number | null;
};

// A profile as it may sit in storage: the current shape, possibly partial
// (older saves lack newer fields), or an earlier shape.
export type StoredAlertProfile = Partial<PlaceAlertProfile> & LegacyFields;

const LEGACY_DEFAULT_PERSON: LegacyPerson = {
  identities: ['general'],
  takesRegularMedicine: false,
  dailyActivity: 'indoors',
};

// First version → second, exactly as the second version converted it.
const LEGACY_AUDIENCE_MIGRATION: Record<LegacyAudienceGroup, LegacyPerson> = {
  general: LEGACY_DEFAULT_PERSON,
  sensitive: { ...LEGACY_DEFAULT_PERSON, identities: ['older'] },
  chronic: { ...LEGACY_DEFAULT_PERSON, identities: ['heartLung'] },
  outdoor: { ...LEGACY_DEFAULT_PERSON, dailyActivity: 'outdoors' },
};

// The second version's alert levels, frozen here: they describe what
// stored answers used to mean, so they must not follow later changes to
// alertConfig. Every identity but General adult was one level earlier;
// regular medicine and "often outdoors" made heat one level earlier.
type LegacyLevels = Partial<{ heat: HeatLevel; aqhi: AqhiLevel }>;
const LEGACY_GENERAL_LEVELS = { heat: 'Danger', aqhi: 'Very High' } as const;
const LEGACY_CAREFUL_LEVELS = { heat: 'Extreme Caution', aqhi: 'High' } as const;
const LEGACY_MEDICINE_LEVELS: LegacyLevels = { heat: 'Extreme Caution' };
const LEGACY_OUTDOORS_LEVELS: LegacyLevels = { heat: 'Extreme Caution', aqhi: 'Very High' };

const legacyLevelFor = (person: LegacyPerson, hazard: HazardKind): string => {
  const candidates = [
    ...person.identities.map(id =>
      id === 'general' ? LEGACY_GENERAL_LEVELS[hazard] : LEGACY_CAREFUL_LEVELS[hazard],
    ),
    person.takesRegularMedicine ? LEGACY_MEDICINE_LEVELS[hazard] : undefined,
    person.dailyActivity === 'outdoors' ? LEGACY_OUTDOORS_LEVELS[hazard] : undefined,
  ].filter((level): level is NonNullable<typeof level> => level !== undefined);
  return candidates.reduce<string>(
    (most, level) => (rankOfLevel(hazard, level) < rankOfLevel(hazard, most) ? level : most),
    LEGACY_GENERAL_LEVELS[hazard],
  );
};

// Answers the new questions can't hold. Asthma maps straight across, and
// General adult means exactly what no age range means.
const NOT_ASKED_ANY_MORE: readonly LegacyIdentity[] = ['pregnant', 'heartLung', 'otherChronic'];

// ---- Second version → now ---------------------------------------------------

// The age group an earlier answer said, assumed until confirmed. A place
// with both older adults and children ticked: they get the same levels, and
// older adults' advice ("stay somewhere cool") suits a child too.
const assumedAgeGroupOf = (identities: readonly LegacyIdentity[]): AgeGroup | undefined => {
  if (identities.includes('older')) return 'older';
  if (identities.includes('child')) return 'child';
  return undefined;
};

const personFromLegacy = (legacy: LegacyPerson): AlertPerson => {
  const assumed = assumedAgeGroupOf(legacy.identities);
  return {
    ageBand: null,
    hasAsthma: legacy.identities.includes('asthma'),
    ...(assumed ? { assumedAgeGroup: assumed } : {}),
  };
};

const legacyPersonOf = (stored: LegacyFields): LegacyPerson | null => {
  if (stored.identities !== undefined) {
    return {
      identities: stored.identities.length > 0 ? stored.identities : ['general'],
      takesRegularMedicine: stored.takesRegularMedicine === true,
      dailyActivity: stored.dailyActivity === 'outdoors' ? 'outdoors' : 'indoors',
    };
  }
  if (stored.audience !== undefined) {
    return LEGACY_AUDIENCE_MIGRATION[stored.audience] ?? LEGACY_DEFAULT_PERSON;
  }
  return null;
};

// ---- Third version → now ----------------------------------------------------

// The birth-year question's own limits, frozen here: they describe what
// stored years used to mean.
const LEGACY_MAX_AGE_YEARS = 120;
const hkYearOf = (nowMs: number): number => Number(toHkDateKey(new Date(nowMs)).slice(0, 4));

// A stored birth year as an age range. With only the year, the age is
// (this year − birth year) or one less; as the birth-year question did,
// each group boundary takes the more careful side — a possible child is a
// child, a possible 65-year-old is older. An unbelievable year is "not
// given". Read with today's date, so until the profile is saved again the
// range still moves on with the years, as the birth year did.
export const ageBandFromBirthYear = (birthYear: unknown, nowMs: number): AgeBand | null => {
  if (typeof birthYear !== 'number' || !Number.isInteger(birthYear)) return null;
  const oldest = hkYearOf(nowMs) - birthYear;
  if (oldest < 0 || oldest > LEGACY_MAX_AGE_YEARS) return null;
  const youngestBand = ageBandOfAge(Math.max(0, oldest - 1));
  return ageGroupOf(youngestBand) === 'child' ? youngestBand : ageBandOfAge(oldest);
};

// The age range of a stored person in either of the two latest shapes.
const storedAgeBand = (stored: LegacyFields & { ageBand?: unknown }, nowMs: number): AgeBand | null =>
  isAgeBand(stored.ageBand) ? stored.ageBand : ageBandFromBirthYear(stored.birthYear, nowMs);

// Saved in the latest two shapes (or with nothing to convert)? Their
// person converts one-to-one, with nothing to review.
const isCurrentShape = (stored: StoredAlertProfile): boolean =>
  stored.ageBand !== undefined || stored.birthYear !== undefined || stored.hasAsthma !== undefined;

const stripLegacy = <T extends LegacyFields>(stored: T): Omit<T, keyof LegacyFields> => {
  const rest = { ...stored };
  delete rest.audience;
  delete rest.identities;
  delete rest.takesRegularMedicine;
  delete rest.dailyActivity;
  delete rest.birthYear;
  return rest;
};

// Converts a stored profile from an earlier shape; one already in the
// current shape passes through (minus any stray old fields).
export const migrateStoredProfile = (
  stored: StoredAlertProfile | undefined,
  nowMs: number = Date.now(),
): Partial<PlaceAlertProfile> | undefined => {
  if (!stored) return undefined;
  const rest: Partial<PlaceAlertProfile> = stripLegacy(stored);
  const legacy = isCurrentShape(stored) ? null : legacyPersonOf(stored);
  if (!legacy) {
    return stored.ageBand === undefined && stored.birthYear === undefined
      ? rest
      : { ...rest, ageBand: storedAgeBand(stored, nowMs) };
  }

  const person = personFromLegacy(legacy);
  // Compared against the answers WITHOUT the assumed age group: that
  // assumption ends when the person confirms, and a level must not come
  // later then either. A level someone already set under Advanced is theirs
  // and stays as it was.
  const confirmed: AlertPerson = { ageBand: null, hasAsthma: person.hasAsthma };
  const levelOverride: Record<string, string> = { ...rest.levelOverride };
  let keptEarlierLevel = false;
  HAZARD_KINDS.forEach(hazard => {
    if (levelOverride[hazard] !== undefined) return;
    const earlier = legacyLevelFor(legacy, hazard);
    const now = PERSON_ALERT_LEVELS[sensitivityOf(confirmed, hazard)][hazard];
    if (rankOfLevel(hazard, earlier) < rankOfLevel(hazard, now)) {
      levelOverride[hazard] = earlier;
      keptEarlierLevel = true;
    }
  });

  const needsReview =
    rest.needsReview === true ||
    keptEarlierLevel ||
    person.assumedAgeGroup !== undefined ||
    legacy.takesRegularMedicine ||
    legacy.dailyActivity === 'outdoors' ||
    legacy.identities.some(id => NOT_ASKED_ANY_MORE.includes(id));

  const migrated: Partial<PlaceAlertProfile> = { ...rest, ...person };
  if (Object.keys(levelOverride).length > 0) {
    migrated.levelOverride = levelOverride as PlaceAlertProfile['levelOverride'];
  }
  if (needsReview) migrated.needsReview = true;
  else delete migrated.needsReview;
  return migrated;
};

// ---- Message log ------------------------------------------------------------

// A delivered message's detail item as it may sit in the message log: the
// log keeps a few days, so items written before the questions changed are
// still read — and their advice still voiced — after an update. Only the
// person converts: a past message has no alert levels to keep.
export type StoredDetailItem = Omit<AlertDetailItem, keyof AlertPerson> &
  Partial<AlertPerson> &
  LegacyFields;

export const migrateStoredDetailItem = (
  stored: StoredDetailItem,
  nowMs: number = Date.now(),
): AlertDetailItem => {
  const item = stripLegacy(stored);
  const legacy = isCurrentShape(stored) ? null : legacyPersonOf(stored);
  const person: AlertPerson = legacy
    ? personFromLegacy(legacy)
    : {
        ageBand: storedAgeBand(stored, nowMs),
        hasAsthma: stored.hasAsthma === true,
        ...(stored.assumedAgeGroup ? { assumedAgeGroup: stored.assumedAgeGroup } : {}),
      };
  const next = { ...item } as AlertDetailItem;
  delete next.assumedAgeGroup;
  return { ...next, ...person };
};
