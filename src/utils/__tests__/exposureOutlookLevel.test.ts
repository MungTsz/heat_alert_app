import {
  isOutlookWarning,
  outlookLevelRank,
  outlookShiftFor,
  outlookWarnLevelFor,
} from '../exposureOutlookLevel';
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
const EVERYONE = [...GENERAL, ...MORE_AT_RISK];

describe('outlook warning level', () => {
  it('warns a general adult only from “Much higher”', () => {
    GENERAL.forEach(p => {
      expect(outlookShiftFor(p)).toBe(0);
      expect(outlookWarnLevelFor(p)).toBe('much_higher');
      expect(isOutlookWarning('higher', p)).toBe(false);
      expect(isOutlookWarning('much_higher', p)).toBe(true);
    });
  });

  it('warns a child, an older adult or anyone with asthma one level earlier, from “Higher”', () => {
    MORE_AT_RISK.forEach(p => {
      expect(outlookShiftFor(p)).toBe(1);
      expect(outlookWarnLevelFor(p)).toBe('higher');
      expect(isOutlookWarning('higher', p)).toBe(true);
      expect(isOutlookWarning('much_higher', p)).toBe(true);
    });
  });

  it('never warns about a usual or unavailable time', () => {
    EVERYONE.forEach(p => {
      expect(isOutlookWarning('usual', p)).toBe(false);
      expect(isOutlookWarning('unavailable', p)).toBe(false);
    });
  });

  it('follows the same "one level earlier" rule as the advice and alerts', () => {
    EVERYONE.forEach(p => {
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
