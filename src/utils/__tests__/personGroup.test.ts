import {
  AGE_GROUP_CONFIG,
  DEFAULT_ALERT_PERSON,
  HAZARD_KINDS,
  PERSON_ALERT_LEVELS,
  SENSITIVITY_LEVEL_OFFSET,
} from '../../config/alertConfig';
import { AlertPerson } from '../../types/alerts';
import { rankOfLevel } from '../hazardLevels';
import {
  adviceLevelOf,
  ageGroupFor,
  ageGroupOf,
  isMoreAtRisk,
  isValidBirthYear,
  sensitivityOf,
} from '../personGroup';

// Noon HKT, 25 Nov 2026.
const NOW = Date.UTC(2026, 10, 25, 4);
const YEAR = 2026;
const person = (over: Partial<AlertPerson>): AlertPerson => ({ ...DEFAULT_ALERT_PERSON, ...over });

describe('ageGroupOf', () => {
  const { childMaxAge, olderMinAge } = AGE_GROUP_CONFIG;

  it('is null without a birth year or with one that cannot be right', () => {
    expect(ageGroupOf(null, NOW)).toBeNull();
    expect(ageGroupOf(YEAR + 1, NOW)).toBeNull();
    expect(ageGroupOf(YEAR - AGE_GROUP_CONFIG.maxAgeYears - 1, NOW)).toBeNull();
    expect(ageGroupOf(1960.5, NOW)).toBeNull();
  });

  it('a child up to 11 — counting someone who may still be 11 this year', () => {
    expect(ageGroupOf(YEAR, NOW)).toBe('child');
    // Born 2014: 11 before their birthday this year, 12 after — a child.
    expect(ageGroupOf(YEAR - childMaxAge - 1, NOW)).toBe('child');
    // Born 2013: 12 or 13 — not a child.
    expect(ageGroupOf(YEAR - childMaxAge - 2, NOW)).toBe('adult');
  });

  it('an older adult from 65 — counting someone who turns 65 this year', () => {
    // Born 1961: 64 or 65 — older.
    expect(ageGroupOf(YEAR - olderMinAge, NOW)).toBe('older');
    // Born 1962: 63 or 64 — not yet.
    expect(ageGroupOf(YEAR - olderMinAge + 1, NOW)).toBe('adult');
    expect(ageGroupOf(YEAR - AGE_GROUP_CONFIG.maxAgeYears, NOW)).toBe('older');
  });

  it('uses the Hong Kong year, whatever the phone’s timezone', () => {
    // 31 Dec 2026, 20:00 UTC is already 1 Jan 2027 in Hong Kong.
    const hkNewYear = Date.UTC(2026, 11, 31, 20);
    expect(ageGroupOf(2027 - AGE_GROUP_CONFIG.olderMinAge, hkNewYear)).toBe('older');
    expect(isValidBirthYear(2027, hkNewYear)).toBe(true);
  });
});

describe('ageGroupFor', () => {
  it('no birth year: an adult, or the age group carried from an earlier answer', () => {
    expect(ageGroupFor(DEFAULT_ALERT_PERSON, NOW)).toBe('adult');
    expect(ageGroupFor(person({ assumedAgeGroup: 'older' }), NOW)).toBe('older');
  });

  it('a birth year wins over an assumed age group', () => {
    expect(ageGroupFor(person({ birthYear: 1990, assumedAgeGroup: 'older' }), NOW)).toBe('adult');
  });
});

describe('sensitivityOf', () => {
  it.each([
    ['an adult without asthma', person({ birthYear: 1990 }), 'general'],
    ['a child', person({ birthYear: 2018 }), 'sensitive'],
    ['an older adult', person({ birthYear: 1950 }), 'sensitive'],
    ['an adult with asthma', person({ birthYear: 1990, hasAsthma: true }), 'sensitive'],
    ['an older adult with asthma', person({ birthYear: 1950, hasAsthma: true }), 'sensitive'],
    ['nobody in particular', DEFAULT_ALERT_PERSON, 'general'],
  ] as const)('%s: %s for both hazards', (_name, p, expected) => {
    HAZARD_KINDS.forEach(hazard => expect(sensitivityOf(p, hazard, NOW)).toBe(expected));
    expect(isMoreAtRisk(p, NOW)).toBe(expected === 'sensitive');
  });
});

describe('adviceLevelOf', () => {
  const sensitive = person({ hasAsthma: true });

  it('moves a sensitive person’s level up by one, capped at 5', () => {
    expect(adviceLevelOf(3, sensitive, 'aqhi', NOW)).toBe(4);
    expect(adviceLevelOf(5, sensitive, 'aqhi', NOW)).toBe(5);
    expect(adviceLevelOf(3, DEFAULT_ALERT_PERSON, 'aqhi', NOW)).toBe(3);
  });

  it('leaves level 1 alone (calm air, no heat caution — cold days included) and no reading', () => {
    expect(adviceLevelOf(1, sensitive, 'heat', NOW)).toBe(1);
    expect(adviceLevelOf(null, sensitive, 'heat', NOW)).toBeNull();
  });
});

describe('the advice step and the alert levels follow one rule', () => {
  it.each(HAZARD_KINDS)('%s: sensitive people are alerted exactly the step earlier', hazard => {
    const step = SENSITIVITY_LEVEL_OFFSET.sensitive - SENSITIVITY_LEVEL_OFFSET.general;
    expect(
      rankOfLevel(hazard, PERSON_ALERT_LEVELS.general[hazard]) -
        rankOfLevel(hazard, PERSON_ALERT_LEVELS.sensitive[hazard]),
    ).toBe(step);
  });
});
