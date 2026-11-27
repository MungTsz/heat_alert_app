import { HAZARD_KINDS } from '../../config/alertConfig';
import { HazardKind } from '../../types/alerts';
import { alertLevelFor, resolveAlertProfile, withPerson, withoutReview } from '../alertProfile';
import { rankOfLevel } from '../hazardLevels';
import {
  LegacyAudienceGroup,
  StoredAlertProfile,
  StoredDetailItem,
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
      HAZARD_KINDS.forEach(hazard => expect(alertLevelFor(profile, hazard, NOW)).toBe(old[hazard]));
    });
  });

  it('and still no later once confirmed without a birth year', () => {
    cases.forEach(({ stored, old }) => {
      const confirmed = withoutReview(resolveAlertProfile(stored, NOW), NOW);
      expectNeverLater(hazard => alertLevelFor(confirmed, hazard, NOW), old);
    });
  });

  it.each(Object.keys(OLD_AUDIENCE_LEVELS) as LegacyAudienceGroup[])(
    'first-version "%s": the same levels as before',
    audience => {
      const profile = resolveAlertProfile({ audience }, NOW);
      HAZARD_KINDS.forEach(hazard =>
        expect(alertLevelFor(profile, hazard, NOW)).toBe(OLD_AUDIENCE_LEVELS[audience][hazard]),
      );
      const confirmed = withoutReview(profile, NOW);
      expectNeverLater(hazard => alertLevelFor(confirmed, hazard, NOW), OLD_AUDIENCE_LEVELS[audience]);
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
  it('General adult: no birth year, no asthma, nothing to check', () => {
    expect(
      migrateStoredProfile({ identities: ['general'], takesRegularMedicine: false, dailyActivity: 'indoors' }, NOW),
    ).toEqual({ birthYear: null, hasAsthma: false });
    expect(migrateStoredProfile({ audience: 'general' }, NOW)).toEqual({
      birthYear: null,
      hasAsthma: false,
    });
  });

  it('Asthma maps straight across, with nothing to check', () => {
    expect(migrateStoredProfile({ identities: ['asthma'] }, NOW)).toEqual({
      birthYear: null,
      hasAsthma: true,
    });
  });

  it('Older adult / Child: assumed until confirmed; the levels kept under Advanced', () => {
    expect(migrateStoredProfile({ identities: ['older'] }, NOW)).toEqual({
      birthYear: null,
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
      birthYear: null,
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
      birthYear: null,
      hasAsthma: false,
      levelOverride: kept,
      needsReview: true,
    });
  });

  it('passes the current shape through, dropping stray old fields', () => {
    expect(
      migrateStoredProfile({ birthYear: 1950, hasAsthma: false, identities: ['pregnant'], audience: 'outdoor' }, NOW),
    ).toEqual({ birthYear: 1950, hasAsthma: false });
  });

  it('a kept level stops being an override once a birth year gives it anyway', () => {
    const profile = resolveAlertProfile({ identities: ['older'] }, NOW);
    const saved = withoutReview(withPerson(profile, { birthYear: 1950, hasAsthma: false }), NOW);
    expect(saved).not.toHaveProperty('levelOverride');
    expect(alertLevelFor(saved, 'heat', NOW)).toBe('Extreme Caution');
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
      birthYear: null,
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
    ).toEqual({ ...base, birthYear: null, hasAsthma: true });
  });

  it('leaves a current item as it is', () => {
    const item = { ...base, birthYear: 2018, hasAsthma: false };
    expect(migrateStoredDetailItem(item)).toEqual(item);
  });
});
