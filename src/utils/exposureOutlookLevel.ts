// src/utils/exposureOutlookLevel.ts
import { SENSITIVITY_LEVEL_OFFSET } from '../config/alertConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import {
  EXPOSURE_OUTLOOK_RANKED_LEVELS,
  ExposureOutlookLevel,
  ExposureOutlookRankedLevel,
} from '../types/exposureOutlook';
import { sensitivityOf } from './personGroup';

// The backend compares tomorrow with the person's OWN past days, so its
// level ("Higher than usual") is a fact about their day and is always shown
// as it is. Who the person is only decides from which level a time is a
// WARNING — the same "one level earlier" rule as the advice and the alerts:
// someone more at risk with air quality (a child, an older adult, asthma —
// sensitivityOf) is warned from one level lower. Shifting the label instead
// would say "Higher than usual" about a day that is as usual. Pure. The
// About you answers stay on the phone; only this file reads them here.

// Rank for comparing levels; 'unavailable' is below every real level so it
// never decides anything.
export const outlookLevelRank = (level: ExposureOutlookLevel): number =>
  level === 'unavailable' ? -1 : EXPOSURE_OUTLOOK_RANKED_LEVELS.indexOf(level);

// How many levels earlier this person is warned (0 for a general adult).
export const outlookShiftFor = (person: AlertPerson): number =>
  SENSITIVITY_LEVEL_OFFSET[sensitivityOf(person, EXPOSURE_OUTLOOK_CONFIG.sensitivityHazard)];

// The lowest backend level that is a warning for this person.
export const outlookWarnLevelFor = (person: AlertPerson): ExposureOutlookRankedLevel => {
  const rank = Math.max(
    outlookLevelRank(EXPOSURE_OUTLOOK_CONFIG.minWarnLevel),
    outlookLevelRank(EXPOSURE_OUTLOOK_CONFIG.warnFromLevel) - outlookShiftFor(person),
  );
  return EXPOSURE_OUTLOOK_RANKED_LEVELS[rank];
};

// Whether a time at this level is one this person should watch.
// 'unavailable' never is: there is no forecast behind it.
export const isOutlookWarning = (level: ExposureOutlookLevel, person: AlertPerson): boolean =>
  level !== 'unavailable' && outlookLevelRank(level) >= outlookLevelRank(outlookWarnLevelFor(person));
