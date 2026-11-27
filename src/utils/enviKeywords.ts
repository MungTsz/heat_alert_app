// src/utils/enviKeywords.ts
import { DEFAULT_ALERT_PERSON, HAZARD_KINDS } from '../config/alertConfig';
import { ENVI_WARNING_COPY } from '../config/alertCopy';
import { ENVI_CONFIG } from '../config/enviConfig';
import {
  ENVI_CALM_ACTIONS,
  ENVI_CONFLICTS,
  ENVI_DUAL_ACTIONS,
  ENVI_ESCALATION,
  ENVI_HAZARD_ACTIONS,
  ENVI_KEYWORD_LIMITS,
  ENVI_PERSON_TIPS,
  EnviConflict,
  EnviPersonTip,
} from '../config/enviKeywords';
import { AlertPerson, HazardKind } from '../types/alerts';
import {
  EnviActionId,
  EnviAdviceCase,
  LocationContext,
  LocationContextSource,
} from '../types/envi';
import { HAZARD_LEVELS, levelOf } from './hazardLevels';
import { HazardReadings, getEnviLevel, hazardLevelOf, seasonalHazard } from './enviUtils';
import { adviceLevelOf, ageGroupFor, isMoreAtRisk } from './personGroup';

// The phone's owner — always: the card advises the person holding the
// phone, from their About you answers and where they are right now. A saved
// place only says where they are (at Mum's home = indoors); it never makes
// the card advise the people who live there. The index itself never
// depends on any of this — only the words around it do.
export type EnviAdviceFor = {
  person: AlertPerson;
  context: LocationContext;
  // Where the context came from — only changes how it is worded.
  source: LocationContextSource;
};

// Nobody in particular, nowhere in particular: the general advice.
export const GENERAL_ADVICE_FOR: EnviAdviceFor = {
  person: DEFAULT_ALERT_PERSON,
  context: 'unknown',
  source: 'none',
};

export type EnviKeywords = {
  // Warning chips, in order (one per hazard the advice is about).
  warnings: string[];
  // Action tiles, at most ENVI_KEYWORD_LIMITS.maxTiles.
  actions: EnviActionId[];
  // Every sentence of the recommendations sheet, in order: the card's tiles
  // (each said the person's way where one of their tips refines it), then
  // the other tiles that didn't fit, then the rest of their tips in
  // priority order. Never one thing twice, never two that contradict.
  sheetActions: EnviActionId[];
};

type Levels = Record<HazardKind, number | null>;

const NONE: EnviKeywords = { warnings: [], actions: [], sheetActions: [] };

const otherHazard = (hazard: HazardKind): HazardKind => (hazard === 'heat' ? 'aqhi' : 'heat');

const reaches = (level: number | null, min: number) => (level ?? 0) >= min;

// The two advice levels — each hazard's level moved up for this person.
export const adviceLevelsFor = (
  current: HazardReadings,
  person: AlertPerson,
  nowMs: number,
): Levels => ({
  heat: adviceLevelOf(hazardLevelOf('heat', current.heat), person, 'heat', nowMs),
  aqhi: adviceLevelOf(hazardLevelOf('aqhi', current.aqhi), person, 'aqhi', nowMs),
});

// Which of the four ways to combine the hazards (see EnviAdviceCase).
export const adviceCaseOf = (levels: Levels): EnviAdviceCase => {
  const concerns = HAZARD_KINDS.filter(hazard => reaches(levels[hazard], 2));
  if (concerns.length === 0) return 'calm';
  if (concerns.length === 1) return 'single';
  return HAZARD_KINDS.every(hazard => reaches(levels[hazard], ENVI_CONFIG.dualAdviceMinLevel))
    ? 'dual'
    : 'both';
};

// The hazard the advice leads with: the higher advice level, or on a tie
// the season's (the same tie-break as everywhere else).
const leadOf = (levels: Levels, nowMs: number): HazardKind => {
  const heat = levels.heat ?? 0;
  const aqhi = levels.aqhi ?? 0;
  if (heat === aqhi) return seasonalHazard(nowMs);
  return heat > aqhi ? 'heat' : 'aqhi';
};

// One hazard's tiles at an advice level, for where the owner is. Level 1
// has no tiles (the calm tile is for the index as a whole).
const tilesAt = (hazard: HazardKind, level: number | null, context: LocationContext) => {
  if (level === null || level < 2) return [];
  return [...(ENVI_HAZARD_ACTIONS[hazard][HAZARD_LEVELS[hazard][level - 1]]?.[context] ?? [])];
};

// The health-risk chip for a hazard's ACTUAL level: the risk is the
// environment's, the same for everyone; only the advice is the person's.
const warningOf = (hazard: HazardKind, value: number | null): string | null =>
  value === null ? null : ENVI_WARNING_COPY[hazard][levelOf(hazard, value)] ?? null;

const unique = (tiles: readonly EnviActionId[]): EnviActionId[] =>
  tiles.filter((id, i) => tiles.indexOf(id) === i);

// Applies one conflict rule (config/enviKeywords.ts → ENVI_CONFLICTS).
const applyConflict = (
  tiles: readonly EnviActionId[],
  conflict: EnviConflict,
  poorAir: boolean,
): EnviActionId[] => {
  const hits = tiles.filter(id => conflict.tiles.includes(id));
  if (hits.length === 0) return [...tiles];
  const against =
    conflict.against === 'poorAir'
      ? null
      : tiles.find(id => (conflict.against as readonly EnviActionId[]).includes(id)) ?? null;
  if (conflict.against === 'poorAir' ? !poorAir : against === null) return [...tiles];

  const replacement = conflict.resolve === 'keepAgainst' ? against : conflict.resolve;
  // Whatever takes their place goes in the first slot either of them held.
  const firstSlot = Math.min(...[...hits, ...(against ? [against] : [])].map(id => tiles.indexOf(id)));
  const removed = new Set<EnviActionId>(hits);
  if (replacement !== null && against !== null) removed.add(against);
  const out: EnviActionId[] = [];
  tiles.forEach((id, i) => {
    if (i === firstSlot && replacement !== null) out.push(replacement);
    if (!removed.has(id)) out.push(id);
  });
  return unique(out);
};

// A set with every contradiction taken out, as ENVI_CONFLICTS says.
// `poorAir`: is air quality part of the advice at all?
export const resolveConflicts = (
  tiles: readonly EnviActionId[],
  poorAir: boolean,
): EnviActionId[] =>
  ENVI_CONFLICTS.reduce<EnviActionId[]>(
    (set, conflict) => applyConflict(set, conflict, poorAir),
    unique(tiles),
  );

// Every tip for this person at these advice levels and this place, in
// priority order, each action once.
const personTipsFor = (
  person: AlertPerson,
  levels: Levels,
  context: LocationContext,
  nowMs: number,
): EnviPersonTip[] => {
  const ageGroup = ageGroupFor(person, nowMs);
  return ENVI_PERSON_TIPS.filter(tip => {
    const isFor = tip.audience === 'asthma' ? person.hasAsthma : tip.audience === ageGroup;
    const here = !tip.contexts || tip.contexts.includes(context);
    const reached = (Object.keys(tip.minLevel) as HazardKind[]).some(hazard =>
      reaches(levels[hazard], tip.minLevel[hazard] as number),
    );
    return isFor && here && reached;
  }).filter((tip, i, tips) => tips.findIndex(other => other.action === tip.action) === i);
};

// "Go indoors soon" as the first tile — unless the set already says it as
// strongly or more ("Go indoors now" is never softened), dropping a weaker
// way of saying the same thing. With today's SENSITIVITY_CONFIG every
// sensitive person's advice level is already 5 wherever the index is 4+,
// and those sets say "Go indoors now", so this only acts when a group is
// made sensitive to one hazard and not the other — kept as the guarantee
// that someone more at risk outdoors is always told to go in.
const escalate = (actions: EnviActionId[]): EnviActionId[] => {
  if (actions.some(id => ENVI_ESCALATION.alreadyCovered.includes(id))) return actions;
  const rest = actions
    .slice(1)
    .filter(id => id !== ENVI_ESCALATION.action && !ENVI_ESCALATION.supersedes.includes(id));
  return [ENVI_ESCALATION.action, ...rest];
};

// The first tile in `tiles` that `tip` says more precisely, if any.
const refinedBy = (tiles: readonly EnviActionId[], tip: EnviPersonTip): EnviActionId | undefined =>
  tiles.find(id => tip.refines?.includes(id));

// The person's top tip on the card: in place of the general tile it says
// more precisely ("Drink before thirsty" for "Drink water"), else in a free
// slot, else in place of the last tile.
const withTip = (actions: EnviActionId[], tip: EnviPersonTip): EnviActionId[] => {
  if (actions.includes(tip.action)) return actions;
  const refined = refinedBy(actions, tip);
  if (refined) return actions.map(id => (id === refined ? tip.action : id));
  if (actions.length < ENVI_KEYWORD_LIMITS.maxTiles) return [...actions, tip.action];
  return [...actions.slice(0, -1), tip.action];
};

// One more tip in the sheet, which has no tile limit: in place of the
// sentence it refines, else after the rest — so "Drink water" and "Drink
// before thirsty" are never both said.
const withSheetTip = (sentences: EnviActionId[], tip: EnviPersonTip): EnviActionId[] => {
  if (sentences.includes(tip.action)) return sentences;
  const refined = refinedBy(sentences, tip);
  if (refined) return sentences.map(id => (id === refined ? tip.action : id));
  return [...sentences, tip.action];
};

// The tiles before anything personal: by case, the full ordered list (the
// card takes the first ENVI_KEYWORD_LIMITS.maxTiles, the sheet the rest)
// and the hazards the health-risk chips are about.
const baseAdvice = (
  adviceCase: Exclude<EnviAdviceCase, 'calm'>,
  levels: Levels,
  context: LocationContext,
  nowMs: number,
): { tiles: EnviActionId[]; hazards: HazardKind[] } => {
  if (adviceCase === 'dual') {
    return { tiles: [...ENVI_DUAL_ACTIONS[context]], hazards: [...HAZARD_KINDS] };
  }
  if (adviceCase === 'single') {
    const lead = HAZARD_KINDS.find(hazard => reaches(levels[hazard], 2)) as HazardKind;
    return { tiles: tilesAt(lead, levels[lead], context), hazards: [lead] };
  }
  // Both: the higher one leads with all but the last tile slot; the other
  // hazard's tiles follow, so its first one that doesn't contradict the
  // lead's takes the last slot on the card; the lead's own last tile goes
  // to the sheet.
  const lead = leadOf(levels, nowMs);
  const other = otherHazard(lead);
  const primary = tilesAt(lead, levels[lead], context);
  const keep = ENVI_KEYWORD_LIMITS.maxTiles - 1;
  return {
    tiles: [...primary.slice(0, keep), ...tilesAt(other, levels[other], context), ...primary.slice(keep)],
    hazards: [lead, other],
  };
};

// The keywords on the Environmental Index card (and, as full sentences, in
// its recommendations sheet). Like the level itself, they never say which
// hazard set the level — chips name a risk, tiles an action.
// Each hazard's level is first moved up for the person (advice level: one
// higher for a child, an older adult or anyone with asthma), then:
// - No readings: nothing. Both at 1: one calm tile, the same for everyone.
// - Only one at 2+: its chip and its tiles for where the owner is.
// - Both at 2+: the higher one's tiles, plus the other's first tile that
//   doesn't contradict them (on a tie, the season's leads; `nowMs` only
//   settles that and the age from a birth year).
// - Both at the dual level: both chips and the fixed combined tiles.
// Then, for the owner: someone more at risk who is outdoors from
// ENVI_ESCALATION.minLevel gets "Go indoors soon" first; their most
// important tip takes one tile; the rest of their tips go to the sheet.
// Nothing that contradicts another tile is ever shown (ENVI_CONFLICTS).
export const enviKeywordsFor = (
  current: HazardReadings,
  nowMs: number = Date.now(),
  advice: EnviAdviceFor = GENERAL_ADVICE_FOR,
): EnviKeywords => {
  const { person, context } = advice;
  const envi = getEnviLevel(current);
  if (envi === null) return NONE;

  const levels = adviceLevelsFor(current, person, nowMs);
  const adviceCase = adviceCaseOf(levels);
  if (adviceCase === 'calm') {
    return { ...NONE, actions: [...ENVI_CALM_ACTIONS], sheetActions: [...ENVI_CALM_ACTIONS] };
  }

  const poorAir = reaches(levels.aqhi, 2);
  const base = baseAdvice(adviceCase, levels, context, nowMs);
  const warnings = base.hazards
    .map(hazard => warningOf(hazard, current[hazard]))
    .filter((warning): warning is string => warning !== null);
  const all = resolveConflicts(base.tiles, poorAir);
  let actions = all.slice(0, ENVI_KEYWORD_LIMITS.maxTiles);
  let rest = all.slice(ENVI_KEYWORD_LIMITS.maxTiles);

  if (context === 'outdoors' && envi >= ENVI_ESCALATION.minLevel && isMoreAtRisk(person, nowMs)) {
    actions = escalate(actions);
    if (actions.includes(ENVI_ESCALATION.action)) {
      rest = rest.filter(id => !ENVI_ESCALATION.supersedes.includes(id));
    }
  }
  const tips = personTipsFor(person, levels, context, nowMs);
  if (tips.length > 0) {
    const before = actions;
    actions = withTip(actions, tips[0]);
    // A tile the tip pushed off the card is still good advice: the sheet
    // keeps it, right after the card's tiles.
    const bumped = before.filter(id => !actions.includes(id) && !tips[0].refines?.includes(id));
    rest = [...bumped, ...rest];
  }
  // A tip or "Go indoors soon" can clash with a tile ("Shade breaks often"
  // next to "Head indoors sooner"), so the card is checked once more —
  // together with the tiles left for the sheet, so the two never disagree.
  // Whatever wins keeps the first slot, so the card's order holds.
  const checked = resolveConflicts([...actions, ...rest], poorAir);
  actions = checked.slice(0, ENVI_KEYWORD_LIMITS.maxTiles);

  const sheet = tips.slice(1).reduce(withSheetTip, checked);
  return { warnings, actions, sheetActions: resolveConflicts(sheet, poorAir) };
};
