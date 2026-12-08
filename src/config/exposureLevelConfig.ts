// src/config/exposureLevelConfig.ts
import { AqhiLevel } from '../types/settings';

// How high a person's exposure is, on the same steps as Hong Kong's AQHI.
// Exposure is %AR·h (the added health risk of the air breathed, summed over
// time), so its average per hour is a %AR — the very quantity the AQHI
// bands are cut on. A day's average %AR per hour therefore reads as "like
// breathing AQHI N air all day".
//
// Upper %AR of AQHI 1 to 10 (each band's lower bound is exclusive: ">1.87 –
// 3.73" is AQHI 2); above the last is 10+. From EPD's AQHI FAQ 3 (the
// current table, cut-points from the WHO 2021 short-term air quality
// guidelines: 11.20 = the threshold for people sensitive to air pollution to
// take precautions, 12.81 = the threshold for the general public).
// https://www.aqhi.gov.hk/en/what-is-aqhi/faqs.html
export const AQHI_PERCENT_AR_UPPER: readonly number[] = [
  1.87, 3.73, 5.6, 7.46, 9.33, 11.2, 12.81, 14.94, 17.08, 19.21,
];

export const EXPOSURE_LEVEL_CONFIG = {
  // A day is judged only with at least this many scored hours (in Hong
  // Kong, with an exposure value): a morning or a half-tracked day says too
  // little about the day.
  minHoursPerDay: 12,
  // "Kept high these days": the risk builds with every further day, so the
  // second high day in a row is already a warning.
  persistentMinDays: 2,
  // How far back a streak is looked for (whole days before today).
  lookbackDays: 7,
  // The level from which a general adult is warned. Someone more at risk
  // (child, older adult, asthma) is warned SENSITIVITY_LEVEL_OFFSET levels
  // earlier, never below minWarnLevel — the same "one level earlier" rule as
  // the advice, the alerts and Tomorrow. Product decision (2026-12-08): one
  // level earlier than EPD's own precaution thresholds (sensitive High,
  // general Very High), because this is several whole days, not one hour.
  warnFromLevel: 'High' as AqhiLevel,
  minWarnLevel: 'Moderate' as AqhiLevel,
  // %AR per hour in words: "about 6.7 %AR an hour".
  decimals: 1,
};

// The opt-in push (exposureWarningService). Sent once an evening at the
// evening heads-up time (NotificationSettings.digests.evening.minute),
// whether or not that digest is on — the user turned these on separately.
export const EXPOSURE_WARNING_CONFIG = {
  // Tomorrow's lines listed before "+n more".
  maxTomorrowLines: 3,
  // The backend works an outlook out in the background (about a minute):
  // ask this long before the send time so it is ready by then.
  warmLeadMs: 60 * 60 * 1000,
  // If an outlook is still computing at the send time, wait for it at most
  // this long (later checks try again), then send what is ready.
  maxWaitForOutlookMs: 45 * 60 * 1000,
};
