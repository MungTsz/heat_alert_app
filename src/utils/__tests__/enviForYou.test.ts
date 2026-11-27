import { basedOnFor, forYouLineFor, needsAgeHint } from '../enviForYou';
import { EnviAdviceFor } from '../enviKeywords';
import { DEFAULT_ALERT_PERSON } from '../../config/alertConfig';
import { AlertPerson } from '../../types/alerts';
import { LocationContext, LocationContextSource } from '../../types/envi';

const advice = (
  person: Partial<AlertPerson>,
  context: LocationContext,
  source: LocationContextSource = context === 'unknown' ? 'none' : 'tracking',
): EnviAdviceFor => ({ person: { ...DEFAULT_ALERT_PERSON, ...person }, context, source });

describe('forYouLineFor', () => {
  it('names the age group, asthma and where', () => {
    expect(forYouLineFor(advice({ ageBand: 'older', hasAsthma: true }, 'outdoors'))).toBe(
      'For you: Older adult · Asthma · Outdoors now',
    );
    expect(forYouLineFor(advice({ ageBand: 'child' }, 'transit'))).toBe('For you: Child · On the move');
  });

  it('an adult’s age group changes nothing, so only the rest is named', () => {
    expect(forYouLineFor(advice({ ageBand: 'adult' }, 'indoors'))).toBe('For you: Indoors now');
    expect(forYouLineFor(advice({ hasAsthma: true }, 'unknown'))).toBe('For you: Asthma');
    // Nothing else to say: the age group after all.
    expect(forYouLineFor(advice({}, 'unknown'))).toBe('For you: Adult');
  });

  it('an age group assumed from an earlier answer counts until confirmed', () => {
    expect(forYouLineFor(advice({ assumedAgeGroup: 'older' }, 'unknown'))).toBe(
      'For you: Older adult',
    );
  });
});

describe('basedOnFor', () => {
  it('lists every answer the advice used, the age group always included', () => {
    expect(basedOnFor(advice({ ageBand: 'older' }, 'outdoors'))).toBe(
      'Based on: Older adult · Outdoors now',
    );
    expect(basedOnFor(advice({ hasAsthma: true }, 'indoors', 'override'))).toBe(
      'Based on: Adult · Asthma · Indoors now',
    );
    expect(basedOnFor(advice({}, 'unknown'))).toBe('Based on: Adult');
  });
});

describe('needsAgeHint', () => {
  it('asks for an age only when no age range was picked', () => {
    expect(needsAgeHint(advice({}, 'unknown'))).toBe(true);
    expect(needsAgeHint(advice({ assumedAgeGroup: 'older' }, 'unknown'))).toBe(true);
    expect(needsAgeHint(advice({ ageBand: 'adult' }, 'unknown'))).toBe(false);
  });
});
