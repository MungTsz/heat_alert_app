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
  summarizeAgeBand,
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
const aboutYouOlder = person({ ageBand: 'older' });
const aboutYouAsthma = person({ hasAsthma: true });

describe('normalizePerson', () => {
  it('keeps only one of today’s age ranges and a real yes for asthma', () => {
    expect(normalizePerson(undefined)).toEqual(DEFAULT_ALERT_PERSON);
    expect(normalizePerson({ ageBand: 'senior' as AlertPerson['ageBand'], hasAsthma: true })).toEqual({
      ageBand: null,
      hasAsthma: true,
    });
    expect(normalizePerson({ ageBand: 'older' })).toEqual({ ageBand: 'older', hasAsthma: false });
  });
});

describe('alert levels from the answers', () => {
  it('an adult without asthma — or no answers at all — alerts at the general levels', () => {
    [DEFAULT_ALERT_PERSON, person({ ageBand: 'adult' })].forEach(p => {
      expect(personAlertLevelFor(p, 'heat')).toBe('Danger');
      expect(personAlertLevelFor(p, 'aqhi')).toBe('Very High');
    });
  });

  it.each([
    ['a child', person({ ageBand: 'child' })],
    ['an older adult', aboutYouOlder],
    ['anyone with asthma', aboutYouAsthma],
    ['an older adult with asthma', person({ ageBand: 'older', hasAsthma: true })],
  ])('%s alerts one level earlier for both hazards', (_name, p) => {
    expect(personAlertLevelFor(p, 'heat')).toBe('Extreme Caution');
    expect(personAlertLevelFor(p, 'aqhi')).toBe('High');
  });
});

describe('push advice groups', () => {
  it.each([
    ['no answers', DEFAULT_ALERT_PERSON, 'general'],
    ['an adult', person({ ageBand: 'adult' }), 'general'],
    ['a child', person({ ageBand: 'child' }), 'child'],
    ['an older adult', aboutYouOlder, 'older'],
    ['asthma, any age (it beats the age group)', person({ ageBand: 'older', hasAsthma: true }), 'asthma'],
    ['a child with asthma', person({ ageBand: 'child', hasAsthma: true }), 'asthma'],
    ['an assumed older adult', person({ assumedAgeGroup: 'older' }), 'older'],
  ] as const)('%s: %s', (_name, p, group) => {
    expect(adviceGroupFor(p, 'heat')).toBe(group);
    expect(adviceGroupFor(p, 'aqhi')).toBe(group);
  });
});

describe('resolvePlaceAlertProfile', () => {
  it('a new place for yourself uses your About you answers', () => {
    const p = resolvePlaceAlertProfile(NEW_PLACE_ALERT_PROFILE, aboutYouOlder, NOW);
    expect(p.ageBand).toBe('older');
    expect(p.followsAboutYou).toBe(true);
  });

  it('follows a later About you change without re-saving the place', () => {
    const saved = resolvePlaceAlertProfile(NEW_PLACE_ALERT_PROFILE, aboutYouOlder, NOW);
    const later = resolvePlaceAlertProfile(saved, aboutYouAsthma, NOW);
    expect(later.ageBand).toBeNull();
    expect(later.hasAsthma).toBe(true);
  });

  it('keeps a place’s own answers and a family place’s answers', () => {
    const own: PlaceAlertProfile = { ...general, ageBand: 'child', followsAboutYou: false };
    expect(resolvePlaceAlertProfile(own, aboutYouOlder, NOW).ageBand).toBe('child');
    const mum: PlaceAlertProfile = { ...general, caringFor: 'family' };
    const resolvedMum = resolvePlaceAlertProfile(mum, aboutYouAsthma, NOW);
    expect(resolvedMum.hasAsthma).toBe(false);
    expect(resolvedMum.followsAboutYou).toBe(false);
  });

  it('older saves: a place for yourself left on the default follows About you', () => {
    expect(resolvePlaceAlertProfile(undefined, aboutYouOlder, NOW).ageBand).toBe('older');
    expect(resolvePlaceAlertProfile(general, aboutYouOlder, NOW).ageBand).toBe('older');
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
    expect(summarizeAlertProfile(mum)).toBe('Please check who is here');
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
    const family: PlaceAlertProfile = { ...mine, caringFor: 'family', ageBand: 'child' };
    const back = withCaringFor(family, 'self', aboutYouOlder);
    expect(back.ageBand).toBe('older');
    expect(back.followsAboutYou).toBe(true);
  });

  it('switching to family stops following and keeps the answers', () => {
    const family = withCaringFor(mine, 'family', aboutYouOlder);
    expect(family.followsAboutYou).toBe(false);
    expect(family.ageBand).toBe('older');
  });

  it('other answers give a place for yourself its own', () => {
    const own = withPlacePerson(mine, person({ ageBand: 'child' }), aboutYouOlder);
    expect(own.followsAboutYou).toBe(false);
    expect(resolvePlaceAlertProfile(own, aboutYouAsthma, NOW).ageBand).toBe('child');
  });

  it('answering exactly as About you means "same as me" again', () => {
    const own = withPlacePerson(mine, person({ ageBand: 'child' }), aboutYouOlder);
    expect(withPlacePerson(own, aboutYouOlder, aboutYouOlder).followsAboutYou).toBe(true);
  });

  it('a family place never follows, even with the same answers', () => {
    const family = withCaringFor(mine, 'family', aboutYouOlder);
    expect(withPlacePerson(family, aboutYouOlder, aboutYouOlder).followsAboutYou).toBe(false);
  });

  it('new answers drop an age group assumed from an earlier answer', () => {
    const assumed: PlaceAlertProfile = { ...general, assumedAgeGroup: 'older' };
    expect(withPerson(assumed, person({ ageBand: 'adult' }))).not.toHaveProperty('assumedAgeGroup');
  });
});

describe('withoutReview (saving)', () => {
  it('drops the flag and the assumed age group, keeping a kept earlier level', () => {
    const flagged = resolveAlertProfile({ identities: ['older'] }, NOW);
    expect(flagged.needsReview).toBe(true);
    const saved = withoutReview(flagged);
    expect(saved).not.toHaveProperty('needsReview');
    expect(saved).not.toHaveProperty('assumedAgeGroup');
    // Confirmed without an age range: still alerted as early as before.
    expect(alertLevelFor(saved, 'heat')).toBe('Extreme Caution');
    expect(resolveAlertProfile(saved, NOW)).not.toHaveProperty('needsReview');
  });

  it('drops a kept level that the new answers now give anyway', () => {
    const flagged = resolveAlertProfile({ identities: ['older'] }, NOW);
    const withYear = withPerson(flagged, aboutYouOlder);
    expect(withoutReview(withYear)).not.toHaveProperty('levelOverride');
  });
});

describe('withAlertLevel', () => {
  it('sets an override for a level other than the answers’ own', () => {
    const p = withAlertLevel(general, 'aqhi', 'High');
    expect(p.levelOverride).toEqual({ aqhi: 'High' });
    expect(alertLevelFor(p, 'aqhi')).toBe('High');
  });

  it('picking the answers’ own level clears the override instead of storing it', () => {
    const changed = withAlertLevel(general, 'aqhi', 'High');
    const back = withAlertLevel(changed, 'aqhi', 'Very High');
    expect(back).not.toHaveProperty('levelOverride');
    expect(hasLevelOverride(back, 'aqhi')).toBe(false);
  });

  it('resets one hazard without touching the other', () => {
    const both = withAlertLevel(withAlertLevel(general, 'aqhi', 'High'), 'heat', 'Extreme Danger');
    expect(withAlertLevel(both, 'aqhi', null).levelOverride).toEqual({ heat: 'Extreme Danger' });
  });

  it('a reset level follows a later answer change', () => {
    const p = withAlertLevel(withAlertLevel(general, 'aqhi', 'High'), 'aqhi', null);
    expect(alertLevelFor({ ...p, ageBand: 'older' }, 'aqhi')).toBe('High');
    expect(alertLevelFor({ ...p, ageBand: 'adult' }, 'aqhi')).toBe('Very High');
  });
});

describe('summaries', () => {
  it('lists the level in effect for each hazard, overrides included', () => {
    expect(summarizeAlertLevels(general)).toBe('Heat index Danger · Air quality Very High');
    expect(summarizeAlertLevels(withAlertLevel(general, 'aqhi', 'High'))).toBe(
      'Heat index Danger · Air quality High',
    );
  });

  it('marks a switched-off hazard, or all alerts off', () => {
    expect(summarizeAlertLevels({ ...general, hazards: { heat: false, aqhi: true } })).toBe(
      'Heat index off · Air quality Very High',
    );
    expect(summarizeAlertLevels({ ...general, hazards: { heat: false, aqhi: false } })).toBe(
      'Alerts off',
    );
  });

  it('names the age group the app worked out, asthma, and the age range it came from', () => {
    const mum: PlaceAlertProfile = { ...general, ageBand: 'older', hasAsthma: true, caringFor: 'family' };
    expect(summarizeAlertProfile(mum)).toBe('Older adult · Asthma · For family or others');
    expect(summarizePerson(general)).toBe('Adult');
    expect(summarizeAgeBand(mum)).toBe('Age 65 or over');
    expect(summarizeAgeBand(general)).toBe('Age not given');
    // A teenager is advised as an adult; the range shows why.
    const teen: PlaceAlertProfile = { ...general, ageBand: 'teen' };
    expect(summarizePerson(teen)).toBe('Adult');
    expect(summarizeAgeBand(teen)).toBe('Age 12–17');
  });
});
