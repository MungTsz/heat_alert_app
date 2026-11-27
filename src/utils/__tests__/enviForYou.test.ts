import { basedOnFor, forYouLineFor, needsAgeHint } from '../enviForYou';
import { EnviAdviceFor } from '../enviKeywords';
import { DEFAULT_ALERT_PERSON } from '../../config/alertConfig';
import { AlertPerson } from '../../types/alerts';
import { LocationContext, LocationContextSource } from '../../types/envi';

// Noon HKT, 25 Nov 2026.
const NOW = Date.UTC(2026, 10, 25, 4);

const advice = (
  person: Partial<AlertPerson>,
  context: LocationContext,
  source: LocationContextSource = context === 'unknown' ? 'none' : 'tracking',
): EnviAdviceFor => ({ person: { ...DEFAULT_ALERT_PERSON, ...person }, context, source });

describe('forYouLineFor', () => {
  it('names the age group, asthma and where', () => {
    expect(forYouLineFor(advice({ birthYear: 1950, hasAsthma: true }, 'outdoors'), NOW)).toBe(
      'For you: Older adult · Asthma · Outdoors now',
    );
    expect(forYouLineFor(advice({ birthYear: 2018 }, 'transit'), NOW)).toBe('For you: Child · On the move');
  });

  it('an adult’s age group changes nothing, so only the rest is named', () => {
    expect(forYouLineFor(advice({ birthYear: 1990 }, 'indoors'), NOW)).toBe('For you: Indoors now');
    expect(forYouLineFor(advice({ hasAsthma: true }, 'unknown'), NOW)).toBe('For you: Asthma');
    // Nothing else to say: the age group after all.
    expect(forYouLineFor(advice({}, 'unknown'), NOW)).toBe('For you: Adult');
  });

  it('an age group assumed from an earlier answer counts until confirmed', () => {
    expect(forYouLineFor(advice({ assumedAgeGroup: 'older' }, 'unknown'), NOW)).toBe(
      'For you: Older adult',
    );
  });
});

describe('basedOnFor', () => {
  it('lists every answer the advice used, the age group always included', () => {
    expect(basedOnFor(advice({ birthYear: 1950 }, 'outdoors'), NOW)).toBe(
      'Based on: Older adult · Outdoors now',
    );
    expect(basedOnFor(advice({ hasAsthma: true }, 'indoors', 'override'), NOW)).toBe(
      'Based on: Adult · Asthma · Indoors now',
    );
    expect(basedOnFor(advice({}, 'unknown'), NOW)).toBe('Based on: Adult');
  });
});

describe('needsAgeHint', () => {
  it('asks for an age only when no birth year was given', () => {
    expect(needsAgeHint(advice({}, 'unknown'))).toBe(true);
    expect(needsAgeHint(advice({ assumedAgeGroup: 'older' }, 'unknown'))).toBe(true);
    expect(needsAgeHint(advice({ birthYear: 1990 }, 'unknown'))).toBe(false);
  });
});
