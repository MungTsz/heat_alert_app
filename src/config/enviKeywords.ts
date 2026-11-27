// src/config/enviKeywords.ts
import { AgeGroup, HazardKind } from '../types/alerts';
import { EnviActionId, LocationContext } from '../types/envi';

// The Environmental Index card's keywords: which action tiles go with each
// hazard level, where the owner is, and who they are. The words are in
// alertCopy.ts (ENVI_ACTION_COPY, ENVI_WARNING_COPY) with the rest of the UI
// copy, and the icons in enviKeywordIcons.ts. How the tables combine is in
// utils/enviKeywords.ts. Health advice: every entry needs a public-health
// review before release (asthma ideally by someone who knows respiratory
// disease).

type ContextActions = Record<LocationContext, readonly EnviActionId[]>;

// One set for every context, where the advice doesn't depend on it.
const everywhere = (actions: readonly EnviActionId[]): ContextActions => ({
  indoors: actions,
  outdoors: actions,
  transit: actions,
  unknown: actions,
});

// Action tiles per hazard, keyed by each hazard's own level name (the names
// in heatIndexUtils.ts / aqhiUtils.ts), then by where the owner is. The
// lowest level has no entry: at Environmental Index 1 the card shows
// ENVI_CALM_ACTIONS instead. Advice fits the place — never "use air-con" to
// someone in the street — and 'unknown' holds the general advice, right
// wherever the person turns out to be. Heat from Danger up says air-con, not
// a fan: in extreme heat a fan alone may not cool a body down.
export const ENVI_HAZARD_ACTIONS: Record<HazardKind, Record<string, ContextActions>> = {
  heat: {
    Caution: {
      indoors: ['drinkWater', 'keepRoomsCool'],
      outdoors: ['drinkWater', 'restInShade'],
      transit: ['carryWater', 'waitInShade'],
      unknown: ['drinkWater', 'restInShade'],
    },
    'Extreme Caution': {
      indoors: ['keepRoomsCool', 'drinkWater', 'avoidMiddayOutings'],
      outdoors: ['restInShade', 'drinkWater', 'slowDown'],
      transit: ['carryWater', 'waitIndoors', 'restIfUnwell'],
      unknown: ['drinkWater', 'restInShade', 'avoidMidday'],
    },
    Danger: {
      indoors: ['airConOn', 'drinkWater', 'avoidMiddayOutings'],
      outdoors: ['moveToShade', 'drinkWater', 'slowDown'],
      transit: ['carryWater', 'waitIndoors', 'restIfUnwell'],
      unknown: ['avoidMidday', 'stayCool', 'drinkWater'],
    },
    'Extreme Danger': {
      indoors: ['stayIndoors', 'airConOn', 'drinkWater'],
      outdoors: ['goIndoorsNow', 'drinkWater', 'stopActivity'],
      transit: ['headIndoors', 'carryWater', 'restIfUnwell'],
      unknown: ['stayIndoors', 'stayCool', 'drinkWater'],
    },
  },
  aqhi: {
    Moderate: everywhere(['watchSymptoms']),
    High: {
      indoors: ['fewerOutings', 'exerciseIndoors'],
      outdoors: ['lessExertion', 'avoidBusyRoads'],
      transit: ['windowsUp', 'avoidRoadsideWaits'],
      unknown: ['lessExertion', 'avoidBusyRoads'],
    },
    'Very High': {
      indoors: ['windowsClosed', 'exerciseIndoors', 'fewerOutings'],
      outdoors: ['lessExertion', 'avoidBusyRoads', 'headIndoorsSooner'],
      transit: ['windowsUp', 'avoidRoadsideWaits'],
      unknown: ['lessExertion', 'avoidBusyRoads', 'lessTimeOutside'],
    },
    Serious: {
      indoors: ['stayIndoors', 'windowsClosed', 'avoidExertion'],
      outdoors: ['goIndoorsNow', 'avoidExertion'],
      transit: ['windowsUp', 'headIndoors'],
      unknown: ['stayIndoors', 'avoidExertion'],
    },
  },
};

// Heat and poor air together (both advice levels at
// ENVI_CONFIG.dualAdviceMinLevel or above). A fixed set per context rather than the two lists merged: heat
// advice says find shade and air, air advice says shut the air out, and
// merging them would show both. Same reasoning as DUAL_ADVICE in
// alertCopy.ts.
export const ENVI_DUAL_ACTIONS: ContextActions = {
  indoors: ['airConOn', 'windowsClosed', 'drinkWater'],
  outdoors: ['goIndoors', 'drinkWater', 'avoidBusyRoads'],
  transit: ['airConWindowsUp', 'carryWater', 'headIndoors'],
  unknown: ['stayIndoors', 'airConOn', 'windowsClosed'],
};

// Environmental Index 1: one tile, nothing to warn about, for everyone.
export const ENVI_CALM_ACTIONS: readonly EnviActionId[] = ['enjoyOutdoors'];

// Who a person tip is for: the owner's asthma, or the age group worked out
// from their birth year (an adult without asthma gets no tip). The card
// always advises the phone's owner, so a child tip speaks to a child who
// owns the phone.
export type EnviTipAudience = 'asthma' | Exclude<AgeGroup, 'adult'>;

export type EnviPersonTip = {
  audience: EnviTipAudience;
  action: EnviActionId;
  // Shown once ANY listed hazard's advice level (the person's level, not the
  // environment's — utils/personGroup.adviceLevelOf) is at this level (1-5)
  // or above.
  minLevel: Partial<Record<HazardKind, number>>;
  // Only where the owner is one of these; absent = wherever they are.
  contexts?: readonly LocationContext[];
  // General tiles this one says more precisely for these people — it takes
  // the first such tile's place instead of the last one.
  refines?: readonly EnviActionId[];
};

// Tips for particular people, in priority order: the card shows only the
// first that applies, the recommendations sheet lists them all. Asthma
// leads: an attack is the most immediate danger and the inhaler the most
// specific advice.
export const ENVI_PERSON_TIPS: readonly EnviPersonTip[] = [
  { audience: 'asthma', action: 'carryInhaler', minLevel: { heat: 3, aqhi: 3 } },
  { audience: 'older', action: 'drinkBeforeThirsty', minLevel: { heat: 2 }, refines: ['drinkWater'] },
  {
    audience: 'child',
    action: 'shadeBreaksOften',
    minLevel: { heat: 2 },
    contexts: ['outdoors'],
    // Any shade tile: one shade tile on the card, said the child's way.
    refines: ['restInShade', 'moveToShade', 'waitInShade'],
  },
];

// Two tiles that must never stand together when heat and poor air are
// both a concern (the 'both' case, and anything a tip or "Go indoors soon"
// adds). `tiles` clash with `against` — those tiles, or 'poorAir', any
// air-quality advice at all. What the set says instead (`resolve`):
// - a tile: one that does both safely takes the first of their slots;
// - 'keepAgainst': the `against` tile takes the first slot, as it answers
//   both hazards at once;
// - null: `tiles` are dropped and nothing takes their place.
// Health advice: needs a public-health review like every table here.
export type EnviConflict = {
  tiles: readonly EnviActionId[];
  against: readonly EnviActionId[] | 'poorAir';
  resolve: EnviActionId | 'keepAgainst' | null;
};

export const ENVI_CONFLICTS: readonly EnviConflict[] = [
  // Cooling a room with curtains and a fan lets outdoor air in; with poor
  // air the windows stay shut, so air-con does the cooling.
  { tiles: ['keepRoomsCool'], against: ['windowsClosed'], resolve: 'airConWindowsClosed' },
  // Heat advice moves outings to early morning or evening — but traffic
  // pollution peaks in the rush hours, so on a poor-air day no time of day
  // is advised at all.
  { tiles: ['avoidMidday', 'avoidMiddayOutings'], against: 'poorAir', resolve: null },
  // Resting in the shade keeps someone outside; going indoors answers the
  // heat and the air at once.
  {
    tiles: ['restInShade', 'waitInShade', 'moveToShade', 'shadeBreaksOften'],
    against: [
      'goIndoors',
      'goIndoorsNow',
      'goIndoorsSoon',
      'headIndoors',
      'headIndoorsSooner',
      'stayIndoors',
      'waitIndoors',
      'lessTimeOutside',
    ],
    resolve: 'keepAgainst',
  },
];

// Someone more at risk (a child, an older adult, anyone with asthma —
// utils/personGroup.isMoreAtRisk) who is outdoors once the index reaches
// minLevel: the first tile becomes "Go indoors soon".
export const ENVI_ESCALATION = {
  minLevel: 4,
  action: 'goIndoorsSoon' as EnviActionId,
  // Sets that already say it as strongly or more are left alone ("now"
  // must never be softened to "soon").
  alreadyCovered: ['goIndoors', 'goIndoorsNow'] as readonly EnviActionId[],
  // Weaker wording of the same thing, dropped so it isn't said twice.
  supersedes: ['headIndoorsSooner'] as readonly EnviActionId[],
};

export const ENVI_KEYWORD_LIMITS = {
  // Tiles in one row on the card.
  maxTiles: 3,
  // Words under a tile icon — tests hold every label to this. 3, not 2:
  // "Rest in shade", "Avoid busy roads" and "Less time outside" need it,
  // and the tile wraps to a second line.
  maxTileWords: 3,
};
