import { outlookLevelRank, outlookShiftFor, personalOutlookLevel } from '../exposureOutlookLevel';
import { adviceLevelOf, isMoreAtRisk } from '../personGroup';
import { AlertPerson } from '../../types/alerts';
import { EXPOSURE_OUTLOOK_RANKED_LEVELS } from '../../types/exposureOutlook';

const person = (ageBand: AlertPerson['ageBand'], hasAsthma: boolean): AlertPerson => ({
  ageBand,
  hasAsthma,
});

// The six kinds of person the app knows (plus a teen, advised as an adult).
const GENERAL: AlertPerson[] = [person('adult', false), person('teen', false), person(null, false)];
const MORE_AT_RISK: AlertPerson[] = [
  person('child', false),
  person('older', false),
  person('adult', true),
  person('child', true),
  person('older', true),
];

describe('personalOutlookLevel', () => {
  it('leaves a general adult’s levels as the backend gave them', () => {
    GENERAL.forEach(p => {
      expect(outlookShiftFor(p)).toBe(0);
      EXPOSURE_OUTLOOK_RANKED_LEVELS.forEach(level =>
        expect(personalOutlookLevel(level, p)).toBe(level),
      );
    });
  });

  it('moves a child, an older adult or anyone with asthma one level earlier', () => {
    MORE_AT_RISK.forEach(p => {
      expect(outlookShiftFor(p)).toBe(1);
      expect(personalOutlookLevel('usual', p)).toBe('higher');
      expect(personalOutlookLevel('higher', p)).toBe('much_higher');
    });
  });

  it('caps at the top level', () => {
    MORE_AT_RISK.forEach(p => expect(personalOutlookLevel('much_higher', p)).toBe('much_higher'));
  });

  it('never shifts "unavailable"', () => {
    [...GENERAL, ...MORE_AT_RISK].forEach(p =>
      expect(personalOutlookLevel('unavailable', p)).toBe('unavailable'),
    );
  });

  it('follows the same "one level earlier" rule as the advice and alerts', () => {
    [...GENERAL, ...MORE_AT_RISK].forEach(p => {
      expect(outlookShiftFor(p) > 0).toBe(isMoreAtRisk(p));
      // AQHI level 3 → advice level 3 + the same shift.
      expect(adviceLevelOf(3, p, 'aqhi')).toBe(3 + outlookShiftFor(p));
    });
  });

  it('ranks unavailable below every real level', () => {
    EXPOSURE_OUTLOOK_RANKED_LEVELS.forEach(level =>
      expect(outlookLevelRank(level)).toBeGreaterThan(outlookLevelRank('unavailable')),
    );
  });
});
