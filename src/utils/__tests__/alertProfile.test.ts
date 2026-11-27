import {
  DEFAULT_ALERT_PERSON,
  DEFAULT_PLACE_ALERT_PROFILE,
  NEW_PLACE_ALERT_PROFILE,
} from '../../config/alertConfig';
import { AlertPerson, PlaceAlertProfile } from '../../types/alerts';
import {
  adviceGroupFor,
  alertLevelFor,
  hasLevelOverride,
  normalizePerson,
  personAlertLevelFor,
  resolveAlertProfile,
  resolvePlaceAlertProfile,
  summarizeAlertLevels,
  summarizeAlertProfile,
  summarizeBirthYear,
  summarizePerson,
  withAlertLevel,
  withCaringFor,
  withPerson,
  withPlacePerson,
  withoutReview,
} from '../alertProfile';

// Noon HKT, 25 Nov 2026.
const NOW = Date.UTC(2026, 10, 25, 4);
const general = DEFAULT_PLACE_ALERT_PROFILE;
const person = (over: Partial<AlertPerson>): AlertPerson => ({ ...DEFAULT_ALERT_PERSON, ...over });
const aboutYouOlder = person({ birthYear: 1950 });
const aboutYouAsthma = person({ hasAsthma: true });

describe('normalizePerson', () => {
  it('keeps only a believable birth year and a real yes for asthma', () => {
    expect(normalizePerson(undefined, NOW)).toEqual(DEFAULT_ALERT_PERSON);
    expect(normalizePerson({ birthYear: 2099, hasAsthma: true }, NOW)).toEqual({
      birthYear: null,
      hasAsthma: true,
    });
    expect(normalizePerson({ birthYear: 1958 }, NOW)).toEqual({ birthYear: 1958, hasAsthma: false });
  });
});

describe('alert levels from the answers', () => {
  it('an adult without asthma — or no answers at all — alerts at the general levels', () => {
    [DEFAULT_ALERT_PERSON, person({ birthYear: 1990 })].forEach(p => {
      expect(personAlertLevelFor(p, 'heat', NOW)).toBe('Danger');
      expect(personAlertLevelFor(p, 'aqhi', NOW)).toBe('Very High');
    });
  });

  it.each([
    ['a child', person({ birthYear: 2018 })],
    ['an older adult', aboutYouOlder],
    ['anyone with asthma', aboutYouAsthma],
    ['an older adult with asthma', person({ birthYear: 1950, hasAsthma: true })],
  ])('%s alerts one level earlier for both hazards', (_name, p) => {
    expect(personAlertLevelFor(p, 'heat', NOW)).toBe('Extreme Caution');
    expect(personAlertLevelFor(p, 'aqhi', NOW)).toBe('High');
  });
});

describe('push advice groups', () => {
  it.each([
    ['no answers', DEFAULT_ALERT_PERSON, 'general'],
    ['an adult', person({ birthYear: 1990 }), 'general'],
    ['a child', person({ birthYear: 2018 }), 'child'],
    ['an older adult', aboutYouOlder, 'older'],
    ['asthma, any age (it beats the age group)', person({ birthYear: 1950, hasAsthma: true }), 'asthma'],
    ['a child with asthma', person({ birthYear: 2018, hasAsthma: true }), 'asthma'],
    ['an assumed older adult', person({ assumedAgeGroup: 'older' }), 'older'],
  ] as const)('%s: %s', (_name, p, group) => {
    expect(adviceGroupFor(p, 'heat', NOW)).toBe(group);
    expect(adviceGroupFor(p, 'aqhi', NOW)).toBe(group);
  });
});

describe('resolvePlaceAlertProfile', () => {
  it('a new place for yourself uses your About you answers', () => {
    const p = resolvePlaceAlertProfile(NEW_PLACE_ALERT_PROFILE, aboutYouOlder, NOW);
    expect(p.birthYear).toBe(1950);
    expect(p.followsAboutYou).toBe(true);
  });

  it('follows a later About you change without re-saving the place', () => {
    const saved = resolvePlaceAlertProfile(NEW_PLACE_ALERT_PROFILE, aboutYouOlder, NOW);
    const later = resolvePlaceAlertProfile(saved, aboutYouAsthma, NOW);
    expect(later.birthYear).toBeNull();
    expect(later.hasAsthma).toBe(true);
  });

  it('keeps a place’s own answers and a family place’s answers', () => {
    const own: PlaceAlertProfile = { ...general, birthYear: 2018, followsAboutYou: false };
    expect(resolvePlaceAlertProfile(own, aboutYouOlder, NOW).birthYear).toBe(2018);
    const mum: PlaceAlertProfile = { ...general, caringFor: 'family' };
    const resolvedMum = resolvePlaceAlertProfile(mum, aboutYouAsthma, NOW);
    expect(resolvedMum.hasAsthma).toBe(false);
    expect(resolvedMum.followsAboutYou).toBe(false);
  });

  it('older saves: a place for yourself left on the default follows About you', () => {
    expect(resolvePlaceAlertProfile(undefined, aboutYouOlder, NOW).birthYear).toBe(1950);
    expect(resolvePlaceAlertProfile(general, aboutYouOlder, NOW).birthYear).toBe(1950);
    // Any other answer was a real choice for that place.
    const chose: PlaceAlertProfile = { ...general, hasAsthma: true };
    expect(resolvePlaceAlertProfile(chose, aboutYouOlder, NOW).hasAsthma).toBe(true);
  });

  it('earlier saves: a family "Older adult" is assumed older and asks to be checked', () => {
    const mum = resolvePlaceAlertProfile(
      { identities: ['older'], caringFor: 'family', hazards: { heat: true, aqhi: true } },
      aboutYouAsthma,
      NOW,
    );
    expect(mum.assumedAgeGroup).toBe('older');
    expect(mum.needsReview).toBe(true);
    expect(summarizeAlertProfile(mum, NOW)).toBe('Please check who is here');
  });

  it('a place that follows About you has nothing of its own to check', () => {
    const old = resolvePlaceAlertProfile({ audience: 'sensitive', caringFor: 'self' }, aboutYouAsthma, NOW);
    expect(old.followsAboutYou).toBe(false); // an answer other than the default: its own
    const followed = resolvePlaceAlertProfile(
      { identities: ['older'], caringFor: 'self', followsAboutYou: true },
      aboutYouAsthma,
      NOW,
    );
    expect(followed).not.toHaveProperty('needsReview');
    expect(followed).not.toHaveProperty('assumedAgeGroup');
    expect(followed.hasAsthma).toBe(true);
  });
});

describe('withCaringFor / withPlacePerson', () => {
  const mine = resolvePlaceAlertProfile(NEW_PLACE_ALERT_PROFILE, aboutYouOlder, NOW);

  it('switching to "for myself" starts from the About you answers', () => {
    const family: PlaceAlertProfile = { ...mine, caringFor: 'family', birthYear: 2018 };
    const back = withCaringFor(family, 'self', aboutYouOlder);
    expect(back.birthYear).toBe(1950);
    expect(back.followsAboutYou).toBe(true);
  });

  it('switching to family stops following and keeps the answers', () => {
    const family = withCaringFor(mine, 'family', aboutYouOlder);
    expect(family.followsAboutYou).toBe(false);
    expect(family.birthYear).toBe(1950);
  });

  it('other answers give a place for yourself its own', () => {
    const own = withPlacePerson(mine, person({ birthYear: 2018 }), aboutYouOlder);
    expect(own.followsAboutYou).toBe(false);
    expect(resolvePlaceAlertProfile(own, aboutYouAsthma, NOW).birthYear).toBe(2018);
  });

  it('answering exactly as About you means "same as me" again', () => {
    const own = withPlacePerson(mine, person({ birthYear: 2018 }), aboutYouOlder);
    expect(withPlacePerson(own, aboutYouOlder, aboutYouOlder).followsAboutYou).toBe(true);
  });

  it('a family place never follows, even with the same answers', () => {
    const family = withCaringFor(mine, 'family', aboutYouOlder);
    expect(withPlacePerson(family, aboutYouOlder, aboutYouOlder).followsAboutYou).toBe(false);
  });

  it('new answers drop an age group assumed from an earlier answer', () => {
    const assumed: PlaceAlertProfile = { ...general, assumedAgeGroup: 'older' };
    expect(withPerson(assumed, person({ birthYear: 1990 }))).not.toHaveProperty('assumedAgeGroup');
  });
});

describe('withoutReview (saving)', () => {
  it('drops the flag and the assumed age group, keeping a kept earlier level', () => {
    const flagged = resolveAlertProfile({ identities: ['older'] }, NOW);
    expect(flagged.needsReview).toBe(true);
    const saved = withoutReview(flagged, NOW);
    expect(saved).not.toHaveProperty('needsReview');
    expect(saved).not.toHaveProperty('assumedAgeGroup');
    // Confirmed without a birth year: still alerted as early as before.
    expect(alertLevelFor(saved, 'heat', NOW)).toBe('Extreme Caution');
    expect(resolveAlertProfile(saved, NOW)).not.toHaveProperty('needsReview');
  });

  it('drops a kept level that the new answers now give anyway', () => {
    const flagged = resolveAlertProfile({ identities: ['older'] }, NOW);
    const withYear = withPerson(flagged, aboutYouOlder);
    expect(withoutReview(withYear, NOW)).not.toHaveProperty('levelOverride');
  });
});

describe('withAlertLevel', () => {
  it('sets an override for a level other than the answers’ own', () => {
    const p = withAlertLevel(general, 'aqhi', 'High', NOW);
    expect(p.levelOverride).toEqual({ aqhi: 'High' });
    expect(alertLevelFor(p, 'aqhi', NOW)).toBe('High');
  });

  it('picking the answers’ own level clears the override instead of storing it', () => {
    const changed = withAlertLevel(general, 'aqhi', 'High', NOW);
    const back = withAlertLevel(changed, 'aqhi', 'Very High', NOW);
    expect(back).not.toHaveProperty('levelOverride');
    expect(hasLevelOverride(back, 'aqhi')).toBe(false);
  });

  it('resets one hazard without touching the other', () => {
    const both = withAlertLevel(withAlertLevel(general, 'aqhi', 'High', NOW), 'heat', 'Extreme Danger', NOW);
    expect(withAlertLevel(both, 'aqhi', null, NOW).levelOverride).toEqual({ heat: 'Extreme Danger' });
  });

  it('a reset level follows a later answer change', () => {
    const p = withAlertLevel(withAlertLevel(general, 'aqhi', 'High', NOW), 'aqhi', null, NOW);
    expect(alertLevelFor({ ...p, birthYear: 1950 }, 'aqhi', NOW)).toBe('High');
    expect(alertLevelFor({ ...p, birthYear: 1990 }, 'aqhi', NOW)).toBe('Very High');
  });
});

describe('summaries', () => {
  it('lists the level in effect for each hazard, overrides included', () => {
    expect(summarizeAlertLevels(general, NOW)).toBe('Heat index Danger · Air quality Very High');
    expect(summarizeAlertLevels(withAlertLevel(general, 'aqhi', 'High', NOW), NOW)).toBe(
      'Heat index Danger · Air quality High',
    );
  });

  it('marks a switched-off hazard, or all alerts off', () => {
    expect(summarizeAlertLevels({ ...general, hazards: { heat: false, aqhi: true } }, NOW)).toBe(
      'Heat index off · Air quality Very High',
    );
    expect(summarizeAlertLevels({ ...general, hazards: { heat: false, aqhi: false } }, NOW)).toBe(
      'Alerts off',
    );
  });

  it('names the age group the app worked out, asthma, and the year it came from', () => {
    const mum: PlaceAlertProfile = { ...general, birthYear: 1950, hasAsthma: true, caringFor: 'family' };
    expect(summarizeAlertProfile(mum, NOW)).toBe('Older adult · Asthma · For family or others');
    expect(summarizePerson(general, NOW)).toBe('Adult');
    expect(summarizeBirthYear(mum, NOW)).toBe('Born 1950');
    expect(summarizeBirthYear(general, NOW)).toBe('Birth year not given');
  });
});
