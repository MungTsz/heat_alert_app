import {
  EnviAdviceFor,
  GENERAL_ADVICE_FOR,
  adviceCaseOf,
  adviceLevelsFor,
  enviKeywordsFor,
} from '../enviKeywords';
import { HAZARD_LEVELS } from '../hazardLevels';
import { DEFAULT_ALERT_PERSON, HAZARD_KINDS } from '../../config/alertConfig';
import { ENVI_ACTION_COPY, ENVI_WARNING_COPY } from '../../config/alertCopy';
import { ENVI_CONFIG, ENVI_LEVELS } from '../../config/enviConfig';
import {
  ENVI_CALM_ACTIONS,
  ENVI_CONFLICTS,
  ENVI_DUAL_ACTIONS,
  ENVI_ESCALATION,
  ENVI_HAZARD_ACTIONS,
  ENVI_KEYWORD_LIMITS,
  ENVI_PERSON_TIPS,
} from '../../config/enviKeywords';
import { ENVI_ACTION_ICONS } from '../../config/enviKeywordIcons';
import { AlertPerson, HazardKind } from '../../types/alerts';
import { EnviActionId, LocationContext } from '../../types/envi';

// lucide-react-native ships ESM Jest can't parse. Each icon becomes its own
// name, which is all "every keyword has an icon" needs.
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }),
);

// Heat index (°C): 25 No Caution, 30 Caution, 35 Extreme Caution, 45 Danger,
// 55 Extreme Danger. AQHI: 2 Low, 5 Moderate, 7 High, 9 Very High, 11 Serious.
const SAMPLE_VALUE: Record<HazardKind, Record<string, number>> = {
  heat: { Caution: 30, 'Extreme Caution': 35, Danger: 45, 'Extreme Danger': 55 },
  aqhi: { Moderate: 5, High: 7, 'Very High': 9, Serious: 11 },
};
// The other hazard at its lowest level, so the one under test leads alone.
const LOW: Record<HazardKind, number> = { heat: 25, aqhi: 2 };

const CONTEXTS: readonly LocationContext[] = ['indoors', 'outdoors', 'transit', 'unknown'];

// Noon HKT on the given month's 15th (2026).
const hkNoon = (month: number) => Date.UTC(2026, month - 1, 15, 4);
const SUMMER = hkNoon(8);
const WINTER = hkNoon(1);

// The six kinds of people (birth years for 2026).
const PEOPLE: Record<string, Partial<AlertPerson>> = {
  adult: {},
  adultAsthma: { hasAsthma: true },
  child: { birthYear: 2018 },
  childAsthma: { birthYear: 2018, hasAsthma: true },
  older: { birthYear: 1950 },
  olderAsthma: { birthYear: 1950, hasAsthma: true },
};

const adviceFor = (
  person: Partial<AlertPerson> = {},
  context: LocationContext = 'unknown',
): EnviAdviceFor => ({
  person: { ...DEFAULT_ALERT_PERSON, ...person },
  context,
  source: context === 'unknown' ? 'none' : 'tracking',
});

const keywords = (
  heat: number | null,
  aqhi: number | null,
  nowMs: number,
  person: Partial<AlertPerson> = {},
  context: LocationContext = 'unknown',
) => enviKeywordsFor({ heat, aqhi }, nowMs, adviceFor(person, context));

describe('enviKeywordsFor — general advice', () => {
  it('shows nothing without readings', () => {
    expect(keywords(null, null, SUMMER)).toEqual({ warnings: [], actions: [], sheetActions: [] });
  });

  it('shows only the calm tile at level 1, whoever and wherever', () => {
    expect(keywords(25, 2, SUMMER)).toMatchObject({ warnings: [], actions: ['enjoyOutdoors'] });
    expect(keywords(null, 2, SUMMER).actions).toEqual(['enjoyOutdoors']);
    // Level 1 is not moved up for anyone: calm air, and heat's level 1
    // includes cold days.
    Object.values(PEOPLE).forEach(person =>
      CONTEXTS.forEach(context =>
        expect(keywords(25, 2, SUMMER, person, context)).toEqual({
          warnings: [],
          actions: ['enjoyOutdoors'],
          sheetActions: ['enjoyOutdoors'],
        }),
      ),
    );
  });

  it('only one hazard of concern: its chip and its tiles', () => {
    expect(keywords(45, 2, WINTER)).toMatchObject({
      warnings: ['Heat stroke possible'],
      actions: ['avoidMidday', 'stayCool', 'drinkWater'],
    });
    expect(keywords(25, 9, SUMMER)).toMatchObject({
      warnings: ['Risk for everyone'],
      actions: ['lessExertion', 'avoidBusyRoads', 'lessTimeOutside'],
    });
  });

  it('uses the one hazard there is when the other is missing', () => {
    expect(keywords(55, null, WINTER)).toMatchObject({
      warnings: ['Heat stroke likely'],
      actions: ['stayIndoors', 'stayCool', 'drinkWater'],
    });
  });

  it('both of concern: the higher leads, the other adds a tile, both chips', () => {
    expect(keywords(45, 5, SUMMER)).toMatchObject({
      warnings: ['Heat stroke possible', 'Mild risk'],
      // "Avoid midday" goes: rush hours are no safer on a poor-air day.
      actions: ['stayCool', 'watchSymptoms', 'drinkWater'],
    });
  });

  it('breaks a tie by season — heat June to November, AQHI December to May', () => {
    expect(keywords(30, 5, SUMMER)).toMatchObject({
      warnings: ['Tiredness possible', 'Mild risk'],
      actions: ['drinkWater', 'restInShade', 'watchSymptoms'],
    });
    expect(keywords(30, 5, WINTER)).toMatchObject({
      warnings: ['Mild risk', 'Tiredness possible'],
      actions: ['watchSymptoms', 'drinkWater', 'restInShade'],
    });
  });

  it('gives both chips and the fixed combined tiles when both reach the dual level', () => {
    const expected = {
      warnings: ['Heat exhaustion possible', 'Risk for sensitive groups'],
      actions: ['stayIndoors', 'airConOn', 'windowsClosed'],
    };
    expect(keywords(35, 7, SUMMER)).toMatchObject(expected);
    // The same whatever the season, and whichever hazard is higher.
    expect(keywords(35, 7, WINTER)).toMatchObject(expected);
    expect(keywords(55, 7, WINTER).actions).toEqual(ENVI_DUAL_ACTIONS.unknown);
  });
});

describe('adviceCaseOf', () => {
  it.each([
    [{ heat: 1, aqhi: 1 }, 'calm'],
    [{ heat: null, aqhi: 1 }, 'calm'],
    [{ heat: 2, aqhi: 1 }, 'single'],
    [{ heat: null, aqhi: 4 }, 'single'],
    [{ heat: 2, aqhi: 2 }, 'both'],
    [{ heat: 5, aqhi: 2 }, 'both'],
    [{ heat: ENVI_CONFIG.dualAdviceMinLevel, aqhi: ENVI_CONFIG.dualAdviceMinLevel }, 'dual'],
  ] as const)('%j → %s', (levels, expected) => {
    expect(adviceCaseOf(levels)).toBe(expected);
  });

  it('moves a sensitive person’s levels, never the index', () => {
    // Older adult, Caution heat and Moderate air: advice levels 3 and 3.
    expect(adviceLevelsFor({ heat: 30, aqhi: 5 }, { birthYear: 1950, hasAsthma: false }, SUMMER)).toEqual({
      heat: 3,
      aqhi: 3,
    });
    expect(adviceCaseOf(adviceLevelsFor({ heat: 30, aqhi: 5 }, DEFAULT_ALERT_PERSON, SUMMER))).toBe('both');
    expect(keywords(30, 5, SUMMER, PEOPLE.older, 'indoors').actions).toEqual([
      'airConOn',
      'windowsClosed',
      'drinkBeforeThirsty',
    ]);
  });
});

describe('enviKeywordsFor — where you are', () => {
  // Every hazard × level × context, for an adult: exactly the table.
  HAZARD_KINDS.forEach(hazard => {
    HAZARD_LEVELS[hazard].slice(1).forEach(level => {
      it.each(CONTEXTS)(`${hazard} ${level}, %s: the table's tiles`, context => {
        const other: HazardKind = hazard === 'heat' ? 'aqhi' : 'heat';
        const current = { [hazard]: SAMPLE_VALUE[hazard][level], [other]: LOW[other] } as Record<
          HazardKind,
          number
        >;
        expect(enviKeywordsFor(current, SUMMER, adviceFor({}, context)).actions).toEqual(
          ENVI_HAZARD_ACTIONS[hazard][level][context],
        );
      });
    });
  });

  // A sensitive person gets the table's tiles one level up.
  HAZARD_KINDS.forEach(hazard => {
    HAZARD_LEVELS[hazard].slice(1, -1).forEach((level, i) => {
      it(`${hazard} ${level}, child indoors: the next level's tiles`, () => {
        const other: HazardKind = hazard === 'heat' ? 'aqhi' : 'heat';
        const current = { [hazard]: SAMPLE_VALUE[hazard][level], [other]: LOW[other] } as Record<
          HazardKind,
          number
        >;
        const next = HAZARD_LEVELS[hazard][i + 2];
        expect(enviKeywordsFor(current, SUMMER, adviceFor(PEOPLE.child, 'indoors')).actions).toEqual(
          ENVI_HAZARD_ACTIONS[hazard][next].indoors,
        );
      });
    });
  });

  it.each(CONTEXTS)('heat and poor air together, %s: the fixed combined set', context => {
    expect(keywords(45, 9, SUMMER, {}, context).actions).toEqual(ENVI_DUAL_ACTIONS[context]);
  });

  it('never tells someone outdoors or on the move to use air-con at home', () => {
    (['outdoors', 'transit'] as const).forEach(context => {
      HAZARD_KINDS.forEach(hazard =>
        Object.values(ENVI_HAZARD_ACTIONS[hazard]).forEach(byContext => {
          expect(byContext[context]).not.toContain('airConOn');
          expect(byContext[context]).not.toContain('keepRoomsCool');
        }),
      );
      expect(ENVI_DUAL_ACTIONS[context]).not.toContain('airConOn');
    });
  });

  it('advises the owner wherever they are — at Mum’s home it is the owner’s indoor advice', () => {
    // Visiting an older parent: indoors (a saved place), advice for the
    // owner's asthma, never the older adult's "Drink before thirsty".
    const atMums = keywords(45, 2, SUMMER, PEOPLE.adultAsthma, 'indoors');
    expect(atMums.actions).toEqual(['stayIndoors', 'airConOn', 'carryInhaler']);
    expect(atMums.sheetActions).not.toContain('drinkBeforeThirsty');
  });
});

describe('enviKeywordsFor — contradictions', () => {
  it('heat’s "Keep rooms cool" becomes "Air-con, windows closed" next to poor air', () => {
    const result = keywords(30, 9, WINTER, PEOPLE.adult, 'indoors');
    expect(result.actions).toEqual(['airConWindowsClosed', 'exerciseIndoors', 'drinkWater']);
    expect(result.sheetActions).not.toContain('keepRoomsCool');
    expect(result.sheetActions).not.toContain('windowsClosed');
  });

  it('no time-of-day advice when the air is a concern too', () => {
    expect(keywords(35, 2, SUMMER).actions).toContain('avoidMidday');
    const both = keywords(35, 5, SUMMER);
    expect(both.sheetActions).not.toContain('avoidMidday');
    expect(both.actions).toEqual(['drinkWater', 'restInShade', 'watchSymptoms']);
  });

  it('going indoors wins over resting in the shade, in the shade tile’s place', () => {
    const result = keywords(30, 9, WINTER, PEOPLE.adult, 'outdoors');
    expect(result.actions).toEqual(['lessExertion', 'avoidBusyRoads', 'drinkWater']);
    expect(result.sheetActions).toEqual([
      'lessExertion',
      'avoidBusyRoads',
      'drinkWater',
      'headIndoorsSooner',
    ]);
  });
});

describe('enviKeywordsFor — who you are', () => {
  it('asthma: "Carry inhaler" from advice level 3, in a free slot', () => {
    // AQHI Moderate (2) is advice level 3 with asthma.
    expect(keywords(25, 5, WINTER, PEOPLE.adultAsthma).actions).toEqual([
      'lessExertion',
      'avoidBusyRoads',
      'carryInhaler',
    ]);
    expect(keywords(25, 5, WINTER, PEOPLE.adult).actions).not.toContain('carryInhaler');
  });

  it('puts a tip that says a general tile more precisely in that tile’s place', () => {
    expect(keywords(35, 2, SUMMER, PEOPLE.older, 'indoors').actions).toEqual([
      'airConOn',
      'drinkBeforeThirsty',
      'avoidMiddayOutings',
    ]);
  });

  it('a child outdoors: one shade tile, said the child’s way', () => {
    const result = keywords(35, 2, SUMMER, PEOPLE.child, 'outdoors');
    expect(result.actions).toEqual(['shadeBreaksOften', 'drinkWater', 'slowDown']);
    expect(result.sheetActions).not.toContain('moveToShade');
    // Indoors the shade tip doesn't apply.
    expect(keywords(35, 2, SUMMER, PEOPLE.child, 'indoors').actions).not.toContain('shadeBreaksOften');
  });

  it('puts the highest-priority tip on the card, the rest and any pushed-off tile in the sheet', () => {
    const result = keywords(35, 2, SUMMER, PEOPLE.olderAsthma, 'outdoors');
    expect(result.actions).toEqual(['moveToShade', 'drinkWater', 'carryInhaler']);
    // In the sheet the older adult's "Drink before thirsty" takes the place
    // of "Drink water" rather than saying it twice.
    expect(result.sheetActions).toEqual(['moveToShade', 'drinkBeforeThirsty', 'carryInhaler', 'slowDown']);
  });

  it('shows each tip only from its own level and place', () => {
    // Older adult: heat only.
    expect(keywords(25, 9, WINTER, PEOPLE.older).sheetActions).not.toContain('drinkBeforeThirsty');
    expect(keywords(30, 2, SUMMER, PEOPLE.older).sheetActions).toContain('drinkBeforeThirsty');
    // Child: heat, outdoors only.
    expect(keywords(30, 2, SUMMER, PEOPLE.child, 'outdoors').actions).toContain('shadeBreaksOften');
    expect(keywords(30, 2, SUMMER, PEOPLE.child, 'transit').sheetActions).not.toContain('shadeBreaksOften');
  });

  it('a sensitive person outdoors from index 4 is always told to go indoors first', () => {
    const goIn: readonly EnviActionId[] = [...ENVI_ESCALATION.alreadyCovered, ENVI_ESCALATION.action];
    (['adultAsthma', 'child', 'older', 'olderAsthma'] as const).forEach(who =>
      [
        [45, 2],
        [55, 2],
        [25, 9],
        [25, 11],
        [45, 7],
      ].forEach(([heat, aqhi]) =>
        expect(goIn).toContain(keywords(heat, aqhi, SUMMER, PEOPLE[who], 'outdoors').actions[0]),
      ),
    );
  });
});

describe('enviKeywordsFor — every situation', () => {
  const HEAT = [null, 25, 30, 35, 45, 55];
  const AQHI = [null, 2, 5, 7, 9, 11];

  const sweep = (
    check: (result: ReturnType<typeof enviKeywordsFor>, poorAir: boolean, context: LocationContext) => void,
  ) =>
    Object.values(PEOPLE).forEach(person =>
      CONTEXTS.forEach(context =>
        [SUMMER, WINTER].forEach(nowMs =>
          HEAT.forEach(heat =>
            AQHI.forEach(aqhi => {
              const advice = adviceFor(person, context);
              const levels = adviceLevelsFor({ heat, aqhi }, advice.person, nowMs);
              check(enviKeywordsFor({ heat, aqhi }, nowMs, advice), (levels.aqhi ?? 0) >= 2, context);
            }),
          ),
        ),
      ),
    );

  it('never shows two tiles that contradict each other', () => {
    sweep(({ actions, sheetActions }, poorAir) =>
      [actions, sheetActions].forEach(set =>
        ENVI_CONFLICTS.forEach(conflict => {
          const hit = set.some(id => conflict.tiles.includes(id));
          const against =
            conflict.against === 'poorAir'
              ? poorAir
              : set.some(id => (conflict.against as readonly EnviActionId[]).includes(id));
          expect(hit && against).toBe(false);
        }),
      ),
    );
  });

  it('never says one thing twice, or one thing two ways', () => {
    sweep(({ actions, sheetActions }) => {
      expect(actions.length).toBeLessThanOrEqual(ENVI_KEYWORD_LIMITS.maxTiles);
      expect(new Set(sheetActions).size).toBe(sheetActions.length);
      // Tiles sharing an icon ask the same thing — never two on the card.
      const icons = actions.map(id => ENVI_ACTION_ICONS[id]);
      expect(new Set(icons).size).toBe(icons.length);
      ENVI_PERSON_TIPS.forEach(tip =>
        expect(sheetActions.includes(tip.action) && sheetActions.some(id => tip.refines?.includes(id))).toBe(
          false,
        ),
      );
    });
  });

  it('never tells someone outdoors or on the move to use air-con at home', () => {
    sweep(({ actions, sheetActions }, _poorAir, context) => {
      if (context !== 'outdoors' && context !== 'transit') return;
      [...actions, ...sheetActions].forEach(id =>
        expect(['airConOn', 'keepRoomsCool', 'airConWindowsClosed']).not.toContain(id),
      );
    });
  });

  it('puts every card tile in the sheet too', () => {
    sweep(({ actions, sheetActions }) =>
      actions.forEach(id => {
        const sayItBetter = ENVI_PERSON_TIPS.find(tip => tip.refines?.includes(id))?.action;
        expect(sheetActions.includes(id) || (sayItBetter && sheetActions.includes(sayItBetter))).toBe(true);
      }),
    );
  });
});

describe('keyword tables', () => {
  it('cover every level above the lowest, and only those, in every context', () => {
    HAZARD_KINDS.forEach(hazard => {
      const levels = HAZARD_LEVELS[hazard].slice(1);
      expect(Object.keys(ENVI_WARNING_COPY[hazard])).toEqual(levels);
      expect(Object.keys(ENVI_HAZARD_ACTIONS[hazard])).toEqual(levels);
      levels.forEach(level =>
        expect(Object.keys(ENVI_HAZARD_ACTIONS[hazard][level]).sort()).toEqual([...CONTEXTS].sort()),
      );
    });
    expect(Object.keys(ENVI_DUAL_ACTIONS).sort()).toEqual([...CONTEXTS].sort());
  });

  it('never put more tiles in a set than fit on the card, or one tile twice', () => {
    const sets = [
      ...HAZARD_KINDS.flatMap(hazard =>
        Object.values(ENVI_HAZARD_ACTIONS[hazard]).flatMap(byContext => Object.values(byContext)),
      ),
      ...Object.values(ENVI_DUAL_ACTIONS),
      ENVI_CALM_ACTIONS,
    ];
    sets.forEach(set => {
      expect(set.length).toBeGreaterThan(0);
      expect(set.length).toBeLessThanOrEqual(ENVI_KEYWORD_LIMITS.maxTiles);
      expect(new Set(set).size).toBe(set.length);
    });
  });

  it('use every keyword somewhere, so no copy goes stale', () => {
    const used = new Set<EnviActionId>([
      ...HAZARD_KINDS.flatMap(hazard =>
        Object.values(ENVI_HAZARD_ACTIONS[hazard]).flatMap(byContext =>
          Object.values(byContext).flat(),
        ),
      ),
      ...Object.values(ENVI_DUAL_ACTIONS).flat(),
      ...ENVI_CALM_ACTIONS,
      ...ENVI_PERSON_TIPS.map(tip => tip.action),
      ENVI_ESCALATION.action,
      // A tile that takes the place of two that contradict each other.
      ...ENVI_CONFLICTS.flatMap(conflict =>
        conflict.resolve === null || conflict.resolve === 'keepAgainst' ? [] : [conflict.resolve],
      ),
    ]);
    expect([...used].sort()).toEqual(Object.keys(ENVI_ACTION_COPY).sort());
  });

  const actionIds = Object.keys(ENVI_ACTION_COPY) as EnviActionId[];

  it.each(actionIds)('"%s" has an icon, a short label and a sentence', id => {
    expect(ENVI_ACTION_ICONS[id]).toBeDefined();
    const { label, sentence } = ENVI_ACTION_COPY[id];
    expect(label.split(' ').length).toBeLessThanOrEqual(ENVI_KEYWORD_LIMITS.maxTileWords);
    expect(sentence.length).toBeGreaterThan(label.length);
  });

  it('use the general advice when nothing is known', () => {
    expect(GENERAL_ADVICE_FOR).toMatchObject({ context: 'unknown', source: 'none' });
    expect(GENERAL_ADVICE_FOR.person).toEqual(DEFAULT_ALERT_PERSON);
  });
});

// WCAG relative luminance and contrast ratio of two #RRGGBB colours.
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('level square contrast', () => {
  it.each(ENVI_LEVELS.map(l => [l.level, l.color, l.textColor] as const))(
    'level %i: number readable on its colour',
    (_level, color, textColor) => {
      expect(contrast(color, textColor)).toBeGreaterThanOrEqual(ENVI_CONFIG.minNumberContrast);
    },
  );
});
