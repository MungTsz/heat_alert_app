import { HAZARD_KINDS } from '../../config/alertConfig';
import { HazardKind } from '../../types/alerts';
import { alertLevelFor, resolveAlertProfile, withPerson, withoutReview } from '../alertProfile';
import { rankOfLevel } from '../hazardLevels';
import {
  LegacyAudienceGroup,
  StoredAlertProfile,
  StoredDetailItem,
  ageBandFromBirthYear,
  migrateStoredDetailItem,
  migrateStoredProfile,
} from '../profileMigration';

// Noon HKT, 25 Nov 2026.
const NOW = Date.UTC(2026, 10, 25, 4);

// The levels earlier answers alerted at, written out rather than read from
// config on purpose: the point is that nobody's alerts come later after the
// conversion, whatever the tables say now.
type Levels = Record<HazardKind, string>;
const GENERAL: Levels = { heat: 'Danger', aqhi: 'Very High' };
const CAREFUL: Levels = { heat: 'Extreme Caution', aqhi: 'High' };
const OLD_AUDIENCE_LEVELS: Record<LegacyAudienceGroup, Levels> = {
  general: GENERAL,
  sensitive: CAREFUL,
  chronic: CAREFUL,
  outdoor: { heat: 'Extreme Caution', aqhi: 'Very High' },
};

type OldIdentity = 'general' | 'older' | 'pregnant' | 'asthma' | 'heartLung' | 'otherChronic' | 'child';
const OLD_IDENTITIES: readonly OldIdentity[] = [
  'older',
  'pregnant',
  'asthma',
  'heartLung',
  'otherChronic',
  'child',
];

// The second version's level for any answers: the most careful of them.
const oldLevelsOf = (identities: OldIdentity[], medicine: boolean, outdoors: boolean): Levels => {
  const careful = identities.some(id => id !== 'general');
  return {
    heat: careful || medicine || outdoors ? CAREFUL.heat : GENERAL.heat,
    aqhi: careful ? CAREFUL.aqhi : GENERAL.aqhi,
  };
};

// Every answer the second version could store: General adult alone, or any
// mix of the rest, with or without medicine, indoors or outdoors.
// Every non-empty mix of the identities other than General adult.
const SPECIFIC_MIXES: OldIdentity[][] = OLD_IDENTITIES.reduce<OldIdentity[][]>(
  (mixes, id) => [...mixes, [id], ...mixes.map(mix => [...mix, id])],
  [],
);

const everySecondVersionAnswer = (): { stored: StoredAlertProfile; old: Levels }[] => {
  const mixes: OldIdentity[][] = [['general'], ...SPECIFIC_MIXES];
  return mixes.flatMap(identities =>
    [false, true].flatMap(medicine =>
      [false, true].map(outdoors => ({
        stored: {
          identities,
          takesRegularMedicine: medicine,
          dailyActivity: outdoors ? ('outdoors' as const) : ('indoors' as const),
          caringFor: 'family' as const,
        },
        old: oldLevelsOf(identities, medicine, outdoors),
      })),
    ),
  );
};

const expectNeverLater = (levels: (hazard: HazardKind) => string, old: Levels) =>
  HAZARD_KINDS.forEach(hazard =>
    expect(rankOfLevel(hazard, levels(hazard))).toBeLessThanOrEqual(rankOfLevel(hazard, old[hazard])),
  );

describe('migrateStoredProfile — nobody’s alerts come later', () => {
  const cases = everySecondVersionAnswer();

  it('covers every second-version answer', () => {
    // 2^6 - 1 mixes plus General adult alone, × medicine × daily activity.
    expect(SPECIFIC_MIXES).toHaveLength(2 ** OLD_IDENTITIES.length - 1);
    expect(cases).toHaveLength((SPECIFIC_MIXES.length + 1) * 4);
  });

  it('alerts at exactly the earlier levels after the conversion', () => {
    cases.forEach(({ stored, old }) => {
      const profile = resolveAlertProfile(stored, NOW);
      HAZARD_KINDS.forEach(hazard => expect(alertLevelFor(profile, hazard)).toBe(old[hazard]));
    });
  });

  it('and still no later once confirmed without an age range', () => {
    cases.forEach(({ stored, old }) => {
      const confirmed = withoutReview(resolveAlertProfile(stored, NOW));
      expectNeverLater(hazard => alertLevelFor(confirmed, hazard), old);
    });
  });

  it.each(Object.keys(OLD_AUDIENCE_LEVELS) as LegacyAudienceGroup[])(
    'first-version "%s": the same levels as before',
    audience => {
      const profile = resolveAlertProfile({ audience }, NOW);
      HAZARD_KINDS.forEach(hazard =>
        expect(alertLevelFor(profile, hazard)).toBe(OLD_AUDIENCE_LEVELS[audience][hazard]),
      );
      const confirmed = withoutReview(profile);
      expectNeverLater(hazard => alertLevelFor(confirmed, hazard), OLD_AUDIENCE_LEVELS[audience]);
    },
  );

  it('keeps a level the person had already set under Advanced', () => {
    const profile = resolveAlertProfile(
      { identities: ['pregnant'], levelOverride: { heat: 'Extreme Danger' } },
      NOW,
    );
    expect(profile.levelOverride).toEqual({ heat: 'Extreme Danger', aqhi: 'High' });
  });
});

describe('migrateStoredProfile — what each answer becomes', () => {
  it('General adult: no age range, no asthma, nothing to check', () => {
    expect(
      migrateStoredProfile({ identities: ['general'], takesRegularMedicine: false, dailyActivity: 'indoors' }, NOW),
    ).toEqual({ ageBand: null, hasAsthma: false });
    expect(migrateStoredProfile({ audience: 'general' }, NOW)).toEqual({
      ageBand: null,
      hasAsthma: false,
    });
  });

  it('Asthma maps straight across, with nothing to check', () => {
    expect(migrateStoredProfile({ identities: ['asthma'] }, NOW)).toEqual({
      ageBand: null,
      hasAsthma: true,
    });
  });

  it('Older adult / Child: assumed until confirmed; the levels kept under Advanced', () => {
    expect(migrateStoredProfile({ identities: ['older'] }, NOW)).toEqual({
      ageBand: null,
      hasAsthma: false,
      assumedAgeGroup: 'older',
      levelOverride: CAREFUL,
      needsReview: true,
    });
    expect(migrateStoredProfile({ identities: ['child'] }, NOW)).toMatchObject({
      assumedAgeGroup: 'child',
      needsReview: true,
    });
    // An older adult with asthma: asthma already gives the careful levels.
    expect(migrateStoredProfile({ identities: ['older', 'asthma'] }, NOW)).toEqual({
      ageBand: null,
      hasAsthma: true,
      assumedAgeGroup: 'older',
      needsReview: true,
    });
  });

  it.each([
    ['pregnant', { identities: ['pregnant'] }, CAREFUL],
    ['heart or lung condition', { identities: ['heartLung'] }, CAREFUL],
    ['other long-term condition', { identities: ['otherChronic'] }, CAREFUL],
    ['regular medicine', { identities: ['general'], takesRegularMedicine: true }, { heat: 'Extreme Caution' }],
    ['often outdoors', { identities: ['general'], dailyActivity: 'outdoors' }, { heat: 'Extreme Caution' }],
  ] as const)('%s: an adult, the earlier level kept, asked to check', (_name, stored, kept) => {
    expect(migrateStoredProfile(stored as unknown as StoredAlertProfile, NOW)).toEqual({
      ageBand: null,
      hasAsthma: false,
      levelOverride: kept,
      needsReview: true,
    });
  });

  it('passes the current shape through, dropping stray old fields', () => {
    expect(
      migrateStoredProfile({ ageBand: 'older', hasAsthma: false, identities: ['pregnant'], audience: 'outdoor' }, NOW),
    ).toEqual({ ageBand: 'older', hasAsthma: false });
  });

  it('turns a saved birth year into its age range, nothing to check', () => {
    const fromYear = (birthYear: number | null) =>
      migrateStoredProfile({ birthYear, hasAsthma: true, levelOverride: { heat: 'Danger' } }, NOW);
    expect(fromYear(1990)).toEqual({ ageBand: 'adult', hasAsthma: true, levelOverride: { heat: 'Danger' } });
    expect(fromYear(2012)).toEqual(expect.objectContaining({ ageBand: 'teen' }));
    expect(fromYear(null)).toEqual(expect.objectContaining({ ageBand: null }));
    expect(fromYear(1950)).not.toHaveProperty('needsReview');
  });

  it('a birth year keeps the careful side at each group boundary, as the year question did', () => {
    // Born 2014: 11 or 12 in 2026 — still a child.
    expect(ageBandFromBirthYear(2014, NOW)).toBe('child');
    // Born 2013: 12 or 13 — a teenager.
    expect(ageBandFromBirthYear(2013, NOW)).toBe('teen');
    // Born 1961: 64 or 65 — older.
    expect(ageBandFromBirthYear(1961, NOW)).toBe('older');
    // Born 1962: 63 or 64 — not yet.
    expect(ageBandFromBirthYear(1962, NOW)).toBe('adult');
    // A year that can't be right counts as not given.
    expect(ageBandFromBirthYear(2027, NOW)).toBeNull();
    expect(ageBandFromBirthYear(1960.5, NOW)).toBeNull();
    expect(ageBandFromBirthYear('1960', NOW)).toBeNull();
  });

  it('a birth year is read on the Hong Kong calendar, whatever the phone’s timezone', () => {
    // 31 Dec 2026, 20:00 UTC is already 1 Jan 2027 in Hong Kong: born 1962
    // is then 64 or 65.
    expect(ageBandFromBirthYear(1962, Date.UTC(2026, 11, 31, 20))).toBe('older');
  });

  it('a kept level stops being an override once an age range gives it anyway', () => {
    const profile = resolveAlertProfile({ identities: ['older'] }, NOW);
    const saved = withoutReview(withPerson(profile, { ageBand: 'older', hasAsthma: false }));
    expect(saved).not.toHaveProperty('levelOverride');
    expect(alertLevelFor(saved, 'heat')).toBe('Extreme Caution');
  });
});

describe('migrateStoredDetailItem', () => {
  const base = {
    eventKey: 'home|heat',
    placeId: 'home',
    placeLabel: 'Home',
    latitude: null,
    longitude: null,
    hazard: 'heat' as const,
    stage: 'active' as const,
    value: 41,
    rank: 3,
    forecast: null,
    caringFor: 'family' as const,
  };

  it('converts message-log items from both earlier shapes', () => {
    expect(migrateStoredDetailItem({ ...base, audience: 'sensitive' } as StoredDetailItem)).toEqual({
      ...base,
      ageBand: null,
      hasAsthma: false,
      assumedAgeGroup: 'older',
    });
    expect(
      migrateStoredDetailItem({
        ...base,
        identities: ['asthma', 'pregnant'],
        takesRegularMedicine: true,
        dailyActivity: 'outdoors',
      } as StoredDetailItem),
    ).toEqual({ ...base, ageBand: null, hasAsthma: true });
  });

  it('leaves a current item as it is', () => {
    const item = { ...base, ageBand: 'child' as const, hasAsthma: false };
    expect(migrateStoredDetailItem(item)).toEqual(item);
  });

  it('turns a logged birth year into its age range', () => {
    const logged = { ...base, birthYear: 1950, hasAsthma: false } as StoredDetailItem;
    expect(migrateStoredDetailItem(logged, NOW)).toEqual({ ...base, ageBand: 'older', hasAsthma: false });
  });
});
