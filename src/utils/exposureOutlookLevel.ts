// src/utils/exposureOutlookLevel.ts
import { SENSITIVITY_LEVEL_OFFSET } from '../config/alertConfig';
import { EXPOSURE_OUTLOOK_CONFIG } from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import {
  EXPOSURE_OUTLOOK_RANKED_LEVELS,
  ExposureOutlookLevel,
} from '../types/exposureOutlook';
import { sensitivityOf } from './personGroup';

// The backend compares tomorrow with the person's OWN past days and gives
// a level for a general adult. The app then applies who the person is,
// with the same "one level earlier" rule as the advice and the alerts:
// someone more at risk with air quality (a child, an older adult, asthma —
// sensitivityOf) sees each level one step up, capped at the top. Pure.
// The About you answers stay on the phone; only this function reads them.

// How many steps this person's levels move up (0 for a general adult).
export const outlookShiftFor = (person: AlertPerson): number =>
  SENSITIVITY_LEVEL_OFFSET[sensitivityOf(person, EXPOSURE_OUTLOOK_CONFIG.sensitivityHazard)];

// The level this person sees. 'unavailable' never moves: there is no
// forecast behind it to warn about.
export const personalOutlookLevel = (
  level: ExposureOutlookLevel,
  person: AlertPerson,
): ExposureOutlookLevel => {
  if (level === 'unavailable') return level;
  const top = EXPOSURE_OUTLOOK_RANKED_LEVELS.length - 1;
  const rank = EXPOSURE_OUTLOOK_RANKED_LEVELS.indexOf(level);
  return EXPOSURE_OUTLOOK_RANKED_LEVELS[Math.min(top, rank + outlookShiftFor(person))];
};

// Rank for comparing levels; 'unavailable' is below every real level so it
// never decides the day's summary.
export const outlookLevelRank = (level: ExposureOutlookLevel): number =>
  level === 'unavailable' ? -1 : EXPOSURE_OUTLOOK_RANKED_LEVELS.indexOf(level);
