// src/utils/profileMigration.ts
import { AgeGroup, AlertDetailItem, AlertPerson, HazardKind, PlaceAlertProfile } from '../types/alerts';
import { AqhiLevel, HeatLevel } from '../types/settings';
import { HAZARD_KINDS, PERSON_ALERT_LEVELS } from '../config/alertConfig';
import { rankOfLevel } from './hazardLevels';
import { sensitivityOf } from './personGroup';

// Profiles saved by earlier versions of the questions, converted on every
// read (no storage rewrite — a profile is only rewritten when next saved):
// 1. the one-choice `audience` (first version);
// 2. `identities` + regular medicine + daily activity (second version);
// 3. now: birth year + asthma.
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

type LegacyFields = Partial<LegacyPerson> & { audience?: LegacyAudienceGroup };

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
// General adult means exactly what no birth year means.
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
    birthYear: null,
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

// Saved in the current shape (or with nothing to convert)?
const isCurrentShape = (stored: StoredAlertProfile): boolean =>
  stored.birthYear !== undefined || stored.hasAsthma !== undefined;

const stripLegacy = <T extends LegacyFields>(stored: T): Omit<T, keyof LegacyFields> => {
  const rest = { ...stored };
  delete rest.audience;
  delete rest.identities;
  delete rest.takesRegularMedicine;
  delete rest.dailyActivity;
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
  if (!legacy) return rest;

  const person = personFromLegacy(legacy);
  // Compared against the answers WITHOUT the assumed age group: that
  // assumption ends when the person confirms, and a level must not come
  // later then either. A level someone already set under Advanced is theirs
  // and stays as it was.
  const confirmed: AlertPerson = { birthYear: null, hasAsthma: person.hasAsthma };
  const levelOverride: Record<string, string> = { ...rest.levelOverride };
  let keptEarlierLevel = false;
  HAZARD_KINDS.forEach(hazard => {
    if (levelOverride[hazard] !== undefined) return;
    const earlier = legacyLevelFor(legacy, hazard);
    const now = PERSON_ALERT_LEVELS[sensitivityOf(confirmed, hazard, nowMs)][hazard];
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

export const migrateStoredDetailItem = (stored: StoredDetailItem): AlertDetailItem => {
  const item = stripLegacy(stored);
  const legacy = isCurrentShape(stored) ? null : legacyPersonOf(stored);
  const person: AlertPerson = legacy
    ? personFromLegacy(legacy)
    : {
        birthYear: stored.birthYear ?? null,
        hasAsthma: stored.hasAsthma === true,
        ...(stored.assumedAgeGroup ? { assumedAgeGroup: stored.assumedAgeGroup } : {}),
      };
  const next = { ...item } as AlertDetailItem;
  delete next.assumedAgeGroup;
  return { ...next, ...person };
};
