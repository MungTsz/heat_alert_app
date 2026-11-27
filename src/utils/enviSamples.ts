// src/utils/enviSamples.ts
import { DEFAULT_ALERT_PERSON, DEFAULT_PLACE_ALERT_PROFILE } from '../config/alertConfig';
import { ENVI_ACTION_COPY, ENVI_COPY, ENVI_FOR_YOU_COPY } from '../config/alertCopy';
import { AlertPerson } from '../types/alerts';
import { LocationContext, LocationContextSource } from '../types/envi';
import { HazardReadings, getEnviLevel, getEnviLevelInfo } from './enviUtils';
import {
  EnviAdviceFor,
  GENERAL_ADVICE_FOR,
  adviceCaseOf,
  adviceLevelsFor,
  enviKeywordsFor,
} from './enviKeywords';
import { basedOnFor, forYouLineFor, needsAgeHint } from './enviForYou';
import { enviSummaryFor } from './enviSummary';
import { homeAdviceFor } from './homeAdvice';

// SAMPLE READINGS — for the development-only Environmental Index preview
// (App settings → "Preview Environmental Index") and the snapshot catalogue
// in __tests__/enviSamples.test.ts. Never used by Home or the alert engine:
// real screens only ever show API data, so nothing here can reach them.

export type EnviSample = {
  key: string;
  title: string;
  // What the situation shows off, for whoever is reviewing it.
  note: string;
  current: HazardReadings;
  // The dashed "Today's peak" arrow (todaysPeakLevel on Home).
  peakLevel: number | null;
  // Settles ties by season (AQHI December to May, heat June to November).
  nowMs: number;
  // A live alert's personalised advice, as homeAdviceFor gives it.
  liveAdvice: string | null;
  // Who the advice is for and where they are; the general advice unless set.
  advice: EnviAdviceFor;
  // Location tracking on? Off adds the sheet's one-line suggestion.
  trackingOn: boolean;
};

// Noon HKT mid-month, only so ties fall in the intended season.
const SUMMER = Date.UTC(2026, 7, 15, 4);
const WINTER = Date.UTC(2026, 0, 15, 4);

// Heat index (°C): 25 No Caution, 30 Caution, 35 Extreme Caution, 45 Danger,
// 55 Extreme Danger. AQHI: 2 Low, 5 Moderate, 7 High, 9 Very High, 11 Serious.
const sample = (
  key: string,
  title: string,
  note: string,
  current: HazardReadings,
  extra: Partial<Omit<EnviSample, 'key' | 'title' | 'note' | 'current'>> = {},
): EnviSample => ({
  key,
  title,
  note,
  current,
  peakLevel: extra.peakLevel ?? null,
  nowMs: extra.nowMs ?? SUMMER,
  liveAdvice: extra.liveAdvice ?? null,
  advice: extra.advice ?? GENERAL_ADVICE_FOR,
  trackingOn: extra.trackingOn ?? true,
});

// The phone's owner, as About you would answer, somewhere.
const forPerson = (
  person: Partial<AlertPerson>,
  context: LocationContext = 'unknown',
  source: LocationContextSource = context === 'unknown' ? 'none' : 'tracking',
): EnviAdviceFor => ({
  person: { ...DEFAULT_ALERT_PERSON, ...person },
  context,
  source,
});

const HEAT_DANGER = { heat: 45, aqhi: 2 };
// Heat index Extreme Caution (level 3) on a clean-air day.
const HOT = { heat: 35, aqhi: 2 };

// The six kinds of people (birth years for 2026, the samples' year), and an
// older adult converted from the earlier "Older adult (65+)" answer.
const ADULT: Partial<AlertPerson> = {};
const ADULT_ASTHMA: Partial<AlertPerson> = { hasAsthma: true };
const CHILD: Partial<AlertPerson> = { birthYear: 2018 };
const CHILD_ASTHMA: Partial<AlertPerson> = { birthYear: 2018, hasAsthma: true };
const OLDER: Partial<AlertPerson> = { birthYear: 1950 };
const OLDER_ASTHMA: Partial<AlertPerson> = { birthYear: 1950, hasAsthma: true };
const ASSUMED_OLDER: Partial<AlertPerson> = { assumedAgeGroup: 'older' };

export const ENVI_SAMPLES: EnviSample[] = [
  sample('calm', 'Calm day', 'Level 1: one calm tile, no "For you" line, no recommendations bar.', {
    heat: 25,
    aqhi: 2,
  }),
  sample('warm', 'Warm summer day', 'Heat is higher, so heat leads the line and tiles.', {
    heat: 30,
    aqhi: 2,
  }),
  sample(
    'tie-winter',
    'Level tie in winter',
    'Both at level 2: the season (AQHI December to May) decides who leads.',
    { heat: 30, aqhi: 5 },
    { nowMs: WINTER },
  ),
  sample('poor-air', 'Poor air, mild heat', 'AQHI Very High sets level 4.', { heat: 25, aqhi: 9 }),
  sample('heat-danger', 'Dangerous heat', 'Heat index Danger sets level 4.', {
    heat: 45,
    aqhi: 5,
  }),
  sample(
    'both-high',
    'Heat and poor air together',
    'Both at level 3 or above: both risks in the sheet, the fixed combined tiles.',
    { heat: 35, aqhi: 7 },
  ),
  sample('extreme-heat', 'Extreme heat', 'Level 5: black square with a thin outline.', {
    heat: 55,
    aqhi: 2,
  }),
  sample('serious-air', 'Serious air pollution', 'Level 5 from AQHI 10+.', {
    heat: 25,
    aqhi: 11,
  }),
  sample(
    'peak-next-door',
    "Today's peak, next level up",
    'Peak one level above now: the two labels push apart.',
    { heat: 30, aqhi: 2 },
    { peakLevel: 3 },
  ),
  sample(
    'peak-later',
    "Today's peak, later",
    'Peak two levels above now, later today.',
    { heat: 30, aqhi: 2 },
    { peakLevel: 4 },
  ),
  sample(
    'live-alert',
    'Live heat alert at your location',
    'Card unchanged; the alert’s own advice leads the recommendations sheet.',
    { heat: 45, aqhi: 2 },
    {
      liveAdvice: homeAdviceFor({
        liveAlerts: [{ hazard: 'heat', urgent: false }],
        aboutYou: DEFAULT_PLACE_ALERT_PROFILE,
      }),
    },
  ),
  sample(
    'heat-only',
    'Air quality unavailable',
    'No AQHI (e.g. PRAISE not set up): the index comes from heat alone.',
    { heat: 35, aqhi: null },
  ),
  sample('no-readings', 'Nothing available yet', 'Both missing: "--" square, faded band.', {
    heat: null,
    aqhi: null,
  }),

  // Where you are — the same dangerous heat, four places.
  sample(
    'where-indoors',
    'Dangerous heat, at a saved place',
    'Inside a saved place: things to do indoors, such as air-con.',
    HEAT_DANGER,
    { advice: forPerson(ADULT, 'indoors') },
  ),
  sample(
    'where-outdoors',
    'Dangerous heat, outdoors',
    'Walking outside saved places for 15 minutes: shade, water, slow down — never air-con.',
    HEAT_DANGER,
    { advice: forPerson(ADULT, 'outdoors') },
  ),
  sample(
    'where-transit',
    'Dangerous heat, on the move',
    'Vehicle speed: water for the trip, wait indoors.',
    HEAT_DANGER,
    { advice: forPerson(ADULT, 'transit') },
  ),
  sample(
    'where-unknown',
    'Dangerous heat, tracking off',
    'Tracking off: always "unknown" (never a guess from habits) — the general advice, and one quiet line at the bottom of the sheet.',
    HEAT_DANGER,
    { trackingOn: false },
  ),
  sample(
    'where-corrected',
    'Corrected to indoors',
    'The user tapped "Indoors" for this stay: the indoor advice until they leave or midnight.',
    HOT,
    { advice: forPerson(ADULT, 'indoors', 'override') },
  ),
  sample(
    'both-high-transit',
    'Heat and poor air, on the move',
    'The fixed combined set for a vehicle: air-con on, windows up.',
    { heat: 35, aqhi: 7 },
    { advice: forPerson(ADULT, 'transit') },
  ),

  // How heat and air combine (advice levels, after the person's shift).
  sample(
    'case-both',
    'Hot, and air a little worse',
    'Both at 2+: heat (level 3) leads, AQHI Moderate adds "Watch symptoms" — and heat’s "Avoid midday" goes: rush hours, when traffic pollution peaks, are no safer.',
    { heat: 35, aqhi: 5 },
  ),
  sample(
    'case-both-windows',
    'Poor air, warm, at home',
    'Air leads; heat’s "Keep rooms cool" (curtains, a fan) would let the air in, so it becomes "Air-con, windows closed".',
    { heat: 30, aqhi: 9 },
    { nowMs: WINTER, advice: forPerson(ADULT, 'indoors') },
  ),
  sample(
    'case-both-shade',
    'Poor air, warm, outdoors',
    'Heat’s "Rest in shade" keeps you outside; air’s "Head indoors sooner" answers both, so it takes the shade tile’s place.',
    { heat: 30, aqhi: 9 },
    { nowMs: WINTER, advice: forPerson(ADULT, 'outdoors') },
  ),
  sample(
    'case-shift-dual',
    'Older adult, warm and moderate air',
    'For an adult this day is the "both" case; one level up makes it the combined (dual) set for an older adult. The index stays 2 for everyone.',
    { heat: 30, aqhi: 5 },
    { advice: forPerson(OLDER, 'indoors') },
  ),

  // Who you are — the six kinds of people, on the same hot day.
  sample('who-adult', 'Adult, hot', 'No shift, no tip: the general set.', HOT, {
    advice: forPerson(ADULT),
  }),
  sample(
    'who-adult-asthma',
    'Adult with asthma, hot',
    'One level up (Danger’s set), and "Carry inhaler" from advice level 3.',
    HOT,
    { advice: forPerson(ADULT_ASTHMA) },
  ),
  sample(
    'who-child',
    'Child, hot, outdoors',
    'One level up; "Shade breaks often", a child’s tip for outdoors only.',
    HOT,
    { advice: forPerson(CHILD, 'outdoors') },
  ),
  sample(
    'who-child-asthma',
    'Child with asthma, hot, outdoors',
    'Asthma’s tip leads the card; the child’s goes to the sheet.',
    HOT,
    { advice: forPerson(CHILD_ASTHMA, 'outdoors') },
  ),
  sample(
    'who-older',
    'Older adult, hot, outdoors',
    'One level up; "Drink before thirsty" says "Drink water" more precisely, in its place.',
    HOT,
    { advice: forPerson(OLDER, 'outdoors') },
  ),
  sample(
    'who-older-asthma',
    'Older adult with asthma, hot, at home',
    'Asthma first on the card; "Drink before thirsty" in the sheet.',
    HOT,
    { advice: forPerson(OLDER_ASTHMA, 'indoors') },
  ),

  // Older adult with asthma, AQHI High and heat Caution, in each place.
  ...(['indoors', 'outdoors', 'transit', 'unknown'] as const).map(context =>
    sample(
      `older-asthma-${context}`,
      `Older adult with asthma, high AQHI, warm (${context})`,
      'AQHI High (3) and heat Caution (2) become advice levels 4 and 3: the combined set for this place, then "Carry inhaler".',
      { heat: 30, aqhi: 7 },
      { nowMs: WINTER, advice: forPerson(OLDER_ASTHMA, context) },
    ),
  ),

  // Going indoors sooner.
  sample(
    'go-indoors-heat',
    'Child, outdoors, dangerous heat',
    'More at risk, outdoors, level 4+: "Go indoors soon" comes first, and no shade tip (it would keep them outside).',
    HEAT_DANGER,
    { advice: forPerson(CHILD, 'outdoors') },
  ),
  sample(
    'go-indoors-air',
    'Asthma, outdoors, very poor air',
    '"Go indoors soon" replaces the weaker "Head indoors sooner".',
    { heat: 25, aqhi: 9 },
    { nowMs: WINTER, advice: forPerson(ADULT_ASTHMA, 'outdoors') },
  ),

  // Converted from an earlier answer: "Older adult (65+)", no birth year.
  sample(
    'assumed-older',
    'Earlier answer "Older adult", no birth year yet',
    'Treated as an older adult until they add a birth year or confirm; the sheet asks for their age.',
    HOT,
    { advice: forPerson(ASSUMED_OLDER, 'indoors') },
  ),

  // Visiting a saved place someone else lives at: it only says where you
  // are. The advice is still yours — your answers, never theirs.
  sample(
    'at-mums-home',
    "You (asthma) at Mum's home",
    "Mum's home is a saved place, so you are indoors; the advice is for you and your asthma, not for Mum.",
    { heat: 35, aqhi: 7 },
    { advice: forPerson(ADULT_ASTHMA, 'indoors') },
  ),
];

// One sample as plain text — what the card and the recommendations sheet
// would say. The snapshot of these is the readable catalogue to review
// wording changes in.
export const describeEnviSample = (s: EnviSample): string => {
  const level = getEnviLevel(s.current);
  const personal = level !== null && level > 1;
  const { warnings, actions, sheetActions } = enviKeywordsFor(s.current, s.nowMs, s.advice);
  const lines = [
    `## ${s.title} (heat ${s.current.heat ?? '--'}, AQHI ${s.current.aqhi ?? '--'})`,
    `Index: ${level === null ? ENVI_COPY.unavailable : `${level} ${getEnviLevelInfo(level).name}`}${
      s.peakLevel !== null ? ` · today's peak ${s.peakLevel}` : ''
    }`,
    `Line: ${enviSummaryFor(s.current, s.nowMs) ?? '(none)'}`,
  ];
  if (personal) {
    const levels = adviceLevelsFor(s.current, s.advice.person, s.nowMs);
    lines.push(
      forYouLineFor(s.advice, s.nowMs),
      `Advice levels: heat ${levels.heat ?? '--'}, AQHI ${levels.aqhi ?? '--'} (${adviceCaseOf(levels)})`,
    );
  }
  lines.push(
    `Tiles: ${actions.map(id => ENVI_ACTION_COPY[id].label).join(' · ') || '(none)'}`,
    `${ENVI_COPY.moreLink}: ${personal ? 'shown' : 'hidden'}`,
  );
  if (warnings.length > 0) lines.push(`Health risk: ${warnings.join(' / ')}`);
  if (personal) lines.push(basedOnFor(s.advice, s.nowMs));
  if (s.liveAdvice) lines.push(`Alert advice: ${s.liveAdvice}`);
  sheetActions.forEach(id => lines.push(`- ${ENVI_ACTION_COPY[id].sentence}`));
  if (!s.trackingOn) lines.push(`Bottom: ${ENVI_FOR_YOU_COPY.trackingHint}`);
  if (needsAgeHint(s.advice)) lines.push(`Bottom: ${ENVI_FOR_YOU_COPY.ageHint}`);
  return lines.join('\n');
};
