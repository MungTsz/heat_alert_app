import { ENVI_SAMPLES, describeEnviSample } from '../enviSamples';
import { getEnviLevel } from '../enviUtils';
import { adviceCaseOf, adviceLevelsFor, enviKeywordsFor } from '../enviKeywords';
import { ageGroupFor } from '../personGroup';
import { ENVI_CONFLICTS } from '../../config/enviKeywords';

describe('ENVI_SAMPLES', () => {
  it('covers every level, the missing-data states and the special cases', () => {
    const levels = new Set(ENVI_SAMPLES.map(s => getEnviLevel(s.current)));
    [1, 2, 3, 4, 5, null].forEach(level => expect(levels.has(level)).toBe(true));
    expect(ENVI_SAMPLES.some(s => s.liveAdvice !== null)).toBe(true);
    expect(ENVI_SAMPLES.some(s => s.peakLevel !== null)).toBe(true);
    expect(new Set(ENVI_SAMPLES.map(s => s.key)).size).toBe(ENVI_SAMPLES.length);
  });

  it('covers every place and where it came from', () => {
    (['indoors', 'outdoors', 'transit', 'unknown'] as const).forEach(context =>
      expect(ENVI_SAMPLES.some(s => s.advice.context === context)).toBe(true),
    );
    (['tracking', 'override', 'none'] as const).forEach(source =>
      expect(ENVI_SAMPLES.some(s => s.advice.source === source)).toBe(true),
    );
    expect(ENVI_SAMPLES.some(s => !s.trackingOn)).toBe(true);
  });

  it('covers all six kinds of people, and an age group assumed from an earlier answer', () => {
    const kinds = new Set(
      ENVI_SAMPLES.filter(s => !s.advice.person.assumedAgeGroup).map(
        s => `${ageGroupFor(s.advice.person, s.nowMs)}${s.advice.person.hasAsthma ? '+asthma' : ''}`,
      ),
    );
    ['adult', 'adult+asthma', 'child', 'child+asthma', 'older', 'older+asthma'].forEach(kind =>
      expect(kinds.has(kind)).toBe(true),
    );
    expect(ENVI_SAMPLES.some(s => s.advice.person.assumedAgeGroup !== undefined)).toBe(true);
  });

  it('covers every way the hazards combine, and every contradiction resolved', () => {
    const cases = new Set(
      ENVI_SAMPLES.map(s => adviceCaseOf(adviceLevelsFor(s.current, s.advice.person, s.nowMs))),
    );
    (['calm', 'single', 'both', 'dual'] as const).forEach(c => expect(cases.has(c)).toBe(true));
    // Each conflict rule shows in at least one sample: its resolving tile on
    // the card, or (when nothing takes its place) a "both" sample without it.
    const cards = ENVI_SAMPLES.map(s => enviKeywordsFor(s.current, s.nowMs, s.advice).sheetActions);
    ENVI_CONFLICTS.filter(c => c.resolve !== null && c.resolve !== 'keepAgainst').forEach(c =>
      expect(cards.some(sheet => sheet.includes(c.resolve as never))).toBe(true),
    );
  });

  it('covers the owner at Mum’s home (a saved place: indoors, advice still the owner’s)', () => {
    expect(ENVI_SAMPLES.some(s => s.key === 'at-mums-home' && s.advice.context === 'indoors')).toBe(true);
  });

  // The snapshot file next to this test is the readable catalogue of what
  // the Environmental Index card and its sheet say in each situation —
  // review wording changes there in the diff.
  it('matches the reviewed wording', () => {
    expect(`\n${ENVI_SAMPLES.map(describeEnviSample).join('\n\n')}\n`).toMatchSnapshot();
  });
});
