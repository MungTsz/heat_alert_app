// src/config/exposureOutlookConfig.ts
import { HazardKind } from '../types/alerts';
import { ExposureOutlookLevel, ExposureOutlookRankedLevel } from '../types/exposureOutlook';
import { ALERT_UI } from './alertUiConfig';

// The Exposure tab's "Tomorrow" card (ExposureTomorrowCard): polling,
// level colours and sizes. Words are in alertCopy.ts
// (EXPOSURE_OUTLOOK_COPY); icons in exposureIoIconConfig.ts.

export const EXPOSURE_OUTLOOK_CONFIG = {
  // The card is about the next HK day.
  daysAhead: 1,
  // Exposure is the added health risk of the air breathed (%AR, from
  // PRAISE's AQHI pollutants), so a person's sensitivity to air quality
  // decides how much earlier they are warned — the same sensitivityOf /
  // SENSITIVITY_LEVEL_OFFSET the advice and alerts use.
  sensitivityHazard: 'aqhi' as HazardKind,
  // The backend level from which a time is a warning for a general adult.
  // More sensitive people are warned SENSITIVITY_LEVEL_OFFSET levels
  // earlier, but never from below minWarnLevel ("usual" is never a
  // warning). The level label itself is never moved: it always says how
  // tomorrow compares with the person's own usual.
  warnFromLevel: 'much_higher' as ExposureOutlookRankedLevel,
  minWarnLevel: 'higher' as ExposureOutlookRankedLevel,
  // While the backend answers "computing" the hook asks again every
  // pollIntervalMs, at most maxPollAttempts times in all (≈ 2 min), then
  // stops and says it is taking longer — pull to refresh starts it again.
  // Polling only runs while the Exposure tab is open (the hook's unmount
  // stops it).
  pollIntervalMs: 5000,
  maxPollAttempts: 24,
  // %AR·h values in the item sheet: the same 2 decimals as the tab's
  // "Today's exposure" total.
  valueDecimals: 2,
  // Room above the larger of the usual top and the expected value, so the
  // marker never sits on the bar's right edge.
  barHeadroom: 0.15,
};

// One colour per level. NOT the Environmental Index colours: those only
// ever mean the overall index level (CLAUDE.md). Usual is neutral grey — it
// is not a warning; higher is the app's amber (the heads-up badge); much
// higher the app's alert red. `marker` colours the expected-value dot,
// `text` the level label next to it — a darker shade where the marker
// colour is under 4.5:1 on white, so the small label stays readable.
// Every level always has its text label too (never colour alone — tested).
export const EXPOSURE_OUTLOOK_LEVEL_COLORS: Record<
  ExposureOutlookLevel,
  { marker: string; text: string }
> = {
  usual: { marker: '#8E8E93', text: '#636366' },
  higher: { marker: ALERT_UI.badgeHeadsUpColor, text: '#8A5200' },
  much_higher: { marker: ALERT_UI.badgeNowColor, text: '#B42318' },
  // Dashed grey outline and "--", no marker.
  unavailable: { marker: '#AEAEB2', text: '#6C6C70' },
};

export const EXPOSURE_OUTLOOK_UI = {
  cardRadius: 16,
  cardPadding: 20,
  // Each row is a button: at least 44 pt tall.
  rowMinHeight: 44,
  rowPaddingVertical: 10,
  // Fixed so the place names line up under each other.
  timeColumnWidth: 52,
  ioIconSize: 16,
  ioIconBadgeSize: 26,
  kindIconSize: 14,
  kindIconColor: '#8E8E93',
  chevronSize: 18,
  chevronColor: '#BBB',
  // The range bar: a light track, the usual p25-p75 band in neutral grey,
  // the expected value as a round marker in the level colour.
  barHeight: 8,
  barTrackColor: '#F2F2F7',
  barBandColor: '#C7C7CC',
  barMarkerSize: 14,
  barMarkerBorderColor: '#FFFFFF',
  barDashWidth: 1,
  // The item sheet draws the same bar taller.
  sheetBarHeight: 12,
  sheetBarMarkerSize: 20,
  levelLabelMinWidth: 84,
  dividerColor: '#E2E2E2',
  mutedTextColor: '#8E8E93',
  textColor: '#1C1C1E',
  // The Exposure tab's purple accent (its + button): spinner, Close.
  accentColor: '#8B5CF6',
  // The verdict box at the top of the card: a warning tint when any time
  // is to be watched, a calm one when none is, neutral without numbers.
  verdictBackground: { warn: '#FDECEA', calm: '#EEF6F1', none: '#F2F2F7' },
  verdictText: { warn: '#8F1D17', calm: '#1F5C3F', none: '#3A3A3C' },
  verdictRadius: 12,
  // A warning row's action line.
  actionBackground: '#F7F7FA',
  actionRadius: 10,
  // The item sheet's scroll area, as a share of the screen height (the
  // same cap as the alert detail sheet).
  sheetScrollMaxHeightRatio: ALERT_UI.detailScrollMaxHeightRatio,
};
