// src/utils/alertProfile.ts
import {
  AdviceGroup,
  AlertPerson,
  CaringFor,
  HazardKind,
  PlaceAlertProfile,
} from '../types/alerts';
import {
  ADVICE_GROUP_PRECEDENCE,
  AGE_GROUP_ADVICE_GROUP,
  DEFAULT_ALERT_PERSON,
  DEFAULT_PLACE_ALERT_PROFILE,
  HAZARD_KINDS,
  PERSON_ALERT_LEVELS,
  SENSITIVITY_CONFIG,
  URGENT_LEVELS,
} from '../config/alertConfig';
import {
  AGE_GROUP_COPY,
  CARING_FOR_COPY,
  HAZARD_COPY,
  LEVEL_SUMMARY_COPY,
  PERSON_SUMMARY_COPY,
  PLACE_ALERT_SUMMARY_COPY,
} from '../config/alertCopy';
import { rankOfLevel } from './hazardLevels';
import { ageBandLabel, ageGroupFor, isAgeBand, sensitivityOf } from './personGroup';
import { StoredAlertProfile, migrateStoredProfile } from './profileMigration';

// ---- Person ----------------------------------------------------------------

// Just the AlertPerson answers of a profile (or detail item), with the
// assumed age group only when there is one.
export const personOf = (person: AlertPerson): AlertPerson => ({
  ageBand: person.ageBand,
  hasAsthma: person.hasAsthma,
  ...(person.assumedAgeGroup ? { assumedAgeGroup: person.assumedAgeGroup } : {}),
});

// A valid person: one of today's age ranges (anything else is "not
// given"), a real yes / no for asthma.
export const normalizePerson = (person: Partial<AlertPerson> | undefined): AlertPerson =>
  personOf({
    ageBand: isAgeBand(person?.ageBand) ? person.ageBand : null,
    hasAsthma: person?.hasAsthma === true,
    assumedAgeGroup: person?.assumedAgeGroup,
  });

export const samePerson = (a: AlertPerson, b: AlertPerson): boolean =>
  a.ageBand === b.ageBand &&
  a.hasAsthma === b.hasAsthma &&
  a.assumedAgeGroup === b.assumedAgeGroup;

// ---- Stored profiles -------------------------------------------------------

// A stored profile with every field filled in. Bookmarks saved before
// profiles existed, profiles from earlier versions of the questions
// (converted by profileMigration), and saves from a future version with
// extra hazards all get a complete, valid profile without a storage
// migration.
export const resolveAlertProfile = (
  stored: StoredAlertProfile | undefined,
  nowMs: number = Date.now(),
): PlaceAlertProfile => {
  const migrated = migrateStoredProfile(stored, nowMs);
  const profile: PlaceAlertProfile = {
    ...DEFAULT_PLACE_ALERT_PROFILE,
    ...migrated,
    hazards: { ...DEFAULT_PLACE_ALERT_PROFILE.hazards, ...migrated?.hazards },
  };
  // Re-checked rather than spread, so a stray field can't slip through.
  delete profile.assumedAgeGroup;
  const next: PlaceAlertProfile = { ...profile, ...normalizePerson(migrated) };
  if (!next.needsReview) delete next.needsReview;
  return next;
};

// Saving a profile is the check its needsReview asked for, so the flag goes
// — and with it the age group assumed from an earlier answer: whether or
// not an age range was picked, the answers are now the person's own. An
// Advanced level that is now the same as the answers' own is dropped too
// (an age range can make a level kept from an earlier answer the
// suggested one), so "follows the answers" keeps one representation.
export const withoutReview = (profile: PlaceAlertProfile): PlaceAlertProfile => {
  const confirmed: PlaceAlertProfile = { ...profile };
  delete confirmed.needsReview;
  delete confirmed.assumedAgeGroup;
  return HAZARD_KINDS.reduce(
    (next, hazard) =>
      next.levelOverride?.[hazard] === personAlertLevelFor(next, hazard)
        ? withAlertLevel(next, hazard, null)
        : next,
    confirmed,
  );
};

// A saved place's profile, complete, with its person taken from "About
// you" when the place is for yourself and hasn't been given its own — the
// owner's answers live in one place only.
export const resolvePlaceAlertProfile = (
  stored: StoredAlertProfile | undefined,
  aboutYou: AlertPerson,
  nowMs: number = Date.now(),
): PlaceAlertProfile => {
  const profile = resolveAlertProfile(stored, nowMs);
  // Saved before followsAboutYou existed: a place for yourself left on the
  // default was never really answered (the old flow preselected it), so it
  // follows About you; any other answer was a real one and is kept.
  const follows =
    profile.caringFor === 'self' &&
    (stored?.followsAboutYou ?? samePerson(personOf(profile), DEFAULT_ALERT_PERSON));
  if (!follows) return { ...profile, followsAboutYou: false };
  // Nothing to check here: its answers are About you's (which asks for its
  // own check). Any level kept from an earlier answer stays under Advanced.
  const place: PlaceAlertProfile = { ...profile };
  delete place.needsReview;
  delete place.assumedAgeGroup;
  return { ...place, ...personOf(aboutYou), followsAboutYou: true };
};

// "For myself" means "the same as me" until shown otherwise, so switching
// to it always starts from the About you answers; switching to family keeps
// whatever is picked, for the person to confirm in the questions it reveals.
export const withCaringFor = (
  profile: PlaceAlertProfile,
  caringFor: CaringFor,
  aboutYou: AlertPerson,
): PlaceAlertProfile =>
  caringFor === 'self'
    ? { ...withPerson(profile, aboutYou), caringFor, followsAboutYou: true }
    : { ...profile, caringFor, followsAboutYou: false };

// Sets who is at a place. Answering exactly as About you at a place for
// yourself means "same as me" again — one representation, like
// withAlertLevel, so a later About you change still reaches this place.
export const withPlacePerson = (
  profile: PlaceAlertProfile,
  person: AlertPerson,
  aboutYou: AlertPerson,
): PlaceAlertProfile => ({
  ...withPerson(profile, person),
  followsAboutYou: profile.caringFor === 'self' && samePerson(person, aboutYou),
});

// Replaces the AlertPerson answers — an assumed age group the new answers
// don't carry is dropped rather than left behind by the spread.
export const withPerson = (profile: PlaceAlertProfile, person: AlertPerson): PlaceAlertProfile => {
  const next: PlaceAlertProfile = { ...profile };
  delete next.assumedAgeGroup;
  return { ...next, ...personOf(person) };
};

// ---- Alert levels ----------------------------------------------------------

// The level a person's answers start alerts at for one hazard: the general
// adult's, or one level earlier for anyone sensitive to that hazard (a
// child, an older adult, anyone with asthma) — the same step their advice
// moves by (personGroup.adviceLevelOf).
export const personAlertLevelFor = (person: AlertPerson, hazard: HazardKind): string =>
  PERSON_ALERT_LEVELS[sensitivityOf(person, hazard)][hazard];

// The level this place starts alerting at: the Advanced override if set,
// otherwise its answers' level.
export const alertLevelFor = (profile: PlaceAlertProfile, hazard: HazardKind): string =>
  profile.levelOverride?.[hazard] ?? personAlertLevelFor(profile, hazard);

export const hasLevelOverride = (profile: PlaceAlertProfile, hazard: HazardKind): boolean =>
  profile.levelOverride?.[hazard] !== undefined;

// Sets the Advanced level for one hazard (null = back to the answers').
// Picking the answers' own level also clears the override, so "follows
// who is here" has a single representation and a later answer change
// still moves the level with it. Callers only offer that hazard's
// ADVANCED_LEVEL_CHOICES, so the level is valid for it.
export const withAlertLevel = (
  profile: PlaceAlertProfile,
  hazard: HazardKind,
  level: string | null,
): PlaceAlertProfile => {
  const levelOverride: Record<string, string> = { ...profile.levelOverride };
  if (level === null || level === personAlertLevelFor(profile, hazard)) {
    delete levelOverride[hazard];
  } else {
    levelOverride[hazard] = level;
  }
  const next: PlaceAlertProfile = { ...profile };
  if (Object.keys(levelOverride).length > 0) {
    next.levelOverride = levelOverride as PlaceAlertProfile['levelOverride'];
  } else {
    delete next.levelOverride;
  }
  return next;
};

// Back to the levels the answers give, for every hazard.
export const withoutLevelOverrides = (profile: PlaceAlertProfile): PlaceAlertProfile => {
  const next: PlaceAlertProfile = { ...profile };
  delete next.levelOverride;
  return next;
};

// "Heat index Danger · Air quality Very High" — the levels this profile
// alerts at, overrides included, for a collapsed settings row.
export const summarizeAlertLevels = (profile: PlaceAlertProfile): string =>
  HAZARD_KINDS.some(h => profile.hazards[h])
    ? HAZARD_KINDS.map(h =>
        profile.hazards[h]
          ? LEVEL_SUMMARY_COPY.level(HAZARD_COPY[h].name, alertLevelFor(profile, h))
          : LEVEL_SUMMARY_COPY.off(HAZARD_COPY[h].name),
      ).join(LEVEL_SUMMARY_COPY.separator)
    : LEVEL_SUMMARY_COPY.allOff;

export const alertRankFor = (profile: PlaceAlertProfile, hazard: HazardKind): number =>
  rankOfLevel(hazard, alertLevelFor(profile, hazard));

export const urgentRankFor = (hazard: HazardKind): number =>
  rankOfLevel(hazard, URGENT_LEVELS[hazard]);

export const alertEventKey = (placeId: string, hazard: HazardKind): string =>
  `${placeId}|${hazard}`;

// ---- Advice ----------------------------------------------------------------

// Which push advice sentence fits one person for one hazard: asthma's when
// they have it (and asthma counts for that hazard), else their age group's.
export const adviceGroupFor = (person: AlertPerson, hazard: HazardKind): AdviceGroup => {
  const asked = new Set<AdviceGroup>([AGE_GROUP_ADVICE_GROUP[ageGroupFor(person)]]);
  if (person.hasAsthma && SENSITIVITY_CONFIG.asthma[hazard] !== 'general') asked.add('asthma');
  return ADVICE_GROUP_PRECEDENCE.find(group => asked.has(group)) ?? 'general';
};

// ---- Summaries -------------------------------------------------------------

// "Older adult · Asthma", "Adult" — who the app takes the person to be.
export const summarizePerson = (person: AlertPerson): string =>
  [
    AGE_GROUP_COPY[ageGroupFor(person)].label,
    ...(person.hasAsthma ? [PERSON_SUMMARY_COPY.asthma] : []),
  ].join(PERSON_SUMMARY_COPY.partSeparator);

// "Age 65 or over", or that no age was given — the answer the age group
// comes from, so a group can be traced to it (12-17 gives "Adult").
export const summarizeAgeBand = (person: AlertPerson): string =>
  person.ageBand !== null
    ? PERSON_SUMMARY_COPY.age(ageBandLabel(person.ageBand))
    : PERSON_SUMMARY_COPY.noAge;

// One line for a place card, e.g. "Older adult · Asthma · For family or
// others", "Alerts off" when both hazards are switched off, or a request to
// check answers converted from earlier questions.
export const summarizeAlertProfile = (profile: PlaceAlertProfile): string => {
  if (!HAZARD_KINDS.some(h => profile.hazards[h])) return PLACE_ALERT_SUMMARY_COPY.off;
  if (profile.needsReview) return PLACE_ALERT_SUMMARY_COPY.needsReview;
  return PLACE_ALERT_SUMMARY_COPY.summary(
    summarizePerson(profile),
    CARING_FOR_COPY[profile.caringFor],
  );
};
