import {
  AGE_BAND_CONFIG,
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
  ageBandLabel,
  ageBandOfAge,
  ageGroupFor,
  ageGroupOf,
  ageGroupOfAge,
  isAgeBand,
  isMoreAtRisk,
  sensitivityOf,
} from '../personGroup';

const person = (over: Partial<AlertPerson>): AlertPerson => ({ ...DEFAULT_ALERT_PERSON, ...over });

describe('the age ranges', () => {
  it('cover every age from 0, in order, with no gap or overlap, open at the top', () => {
    expect(AGE_BAND_CONFIG[0].minAge).toBe(0);
    AGE_BAND_CONFIG.slice(1).forEach((range, i) => {
      expect(range.minAge).toBe((AGE_BAND_CONFIG[i].maxAge as number) + 1);
    });
    expect(AGE_BAND_CONFIG[AGE_BAND_CONFIG.length - 1].maxAge).toBeNull();
  });

  it('never straddle a group boundary — every age in a range is in one age group', () => {
    AGE_BAND_CONFIG.forEach(({ band, minAge, maxAge }) => {
      const last = maxAge ?? minAge;
      for (let age = minAge; age <= last; age++) {
        expect(ageGroupOfAge(age)).toBe(ageGroupOf(band));
      }
    });
  });

  it('each age group can be picked', () => {
    const groups = new Set(AGE_BAND_CONFIG.map(({ band }) => ageGroupOf(band)));
    expect(groups).toEqual(new Set(['child', 'adult', 'older']));
  });

  it('are labelled from their own ages', () => {
    expect(AGE_BAND_CONFIG.map(({ band }) => ageBandLabel(band))).toEqual([
      'Under 12',
      '12–17',
      '18–64',
      '65 or over',
    ]);
  });

  it('every age falls in its range', () => {
    expect(ageBandOfAge(0)).toBe('child');
    expect(ageBandOfAge(AGE_GROUP_CONFIG.childMaxAge)).toBe('child');
    expect(ageBandOfAge(AGE_GROUP_CONFIG.childMaxAge + 1)).toBe('teen');
    expect(ageBandOfAge(AGE_GROUP_CONFIG.olderMinAge - 1)).toBe('adult');
    expect(ageBandOfAge(AGE_GROUP_CONFIG.olderMinAge)).toBe('older');
    expect(ageBandOfAge(110)).toBe('older');
  });

  it('only today’s range ids are accepted from storage', () => {
    expect(isAgeBand('older')).toBe(true);
    expect(isAgeBand('senior')).toBe(false);
    expect(isAgeBand(1950)).toBe(false);
    expect(isAgeBand(undefined)).toBe(false);
  });
});

describe('ageGroupOf', () => {
  it('a child under 12, adults from 12 (teenagers too), older adults from 65', () => {
    expect(ageGroupOf(null)).toBeNull();
    expect(ageGroupOf('child')).toBe('child');
    expect(ageGroupOf('teen')).toBe('adult');
    expect(ageGroupOf('adult')).toBe('adult');
    expect(ageGroupOf('older')).toBe('older');
  });
});

describe('ageGroupFor', () => {
  it('no age range: an adult, or the age group carried from an earlier answer', () => {
    expect(ageGroupFor(DEFAULT_ALERT_PERSON)).toBe('adult');
    expect(ageGroupFor(person({ assumedAgeGroup: 'older' }))).toBe('older');
  });

  it('a picked range wins over an assumed age group', () => {
    expect(ageGroupFor(person({ ageBand: 'adult', assumedAgeGroup: 'older' }))).toBe('adult');
  });
});

describe('sensitivityOf', () => {
  it.each([
    ['an adult without asthma', person({ ageBand: 'adult' }), 'general'],
    ['a teenager', person({ ageBand: 'teen' }), 'general'],
    ['a child', person({ ageBand: 'child' }), 'sensitive'],
    ['an older adult', person({ ageBand: 'older' }), 'sensitive'],
    ['an adult with asthma', person({ ageBand: 'adult', hasAsthma: true }), 'sensitive'],
    ['an older adult with asthma', person({ ageBand: 'older', hasAsthma: true }), 'sensitive'],
    ['nobody in particular', DEFAULT_ALERT_PERSON, 'general'],
  ] as const)('%s: %s for both hazards', (_name, p, expected) => {
    HAZARD_KINDS.forEach(hazard => expect(sensitivityOf(p, hazard)).toBe(expected));
    expect(isMoreAtRisk(p)).toBe(expected === 'sensitive');
  });
});

describe('adviceLevelOf', () => {
  const sensitive = person({ hasAsthma: true });

  it('moves a sensitive person’s level up by one, capped at 5', () => {
    expect(adviceLevelOf(3, sensitive, 'aqhi')).toBe(4);
    expect(adviceLevelOf(5, sensitive, 'aqhi')).toBe(5);
    expect(adviceLevelOf(3, DEFAULT_ALERT_PERSON, 'aqhi')).toBe(3);
  });

  it('leaves level 1 alone (calm air, no heat caution — cold days included) and no reading', () => {
    expect(adviceLevelOf(1, sensitive, 'heat')).toBe(1);
    expect(adviceLevelOf(null, sensitive, 'heat')).toBeNull();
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
