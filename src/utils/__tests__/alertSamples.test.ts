import {
  ADVICE_GROUP_PRECEDENCE,
  ALERT_MESSAGE_CONFIG,
  DEFAULT_PLACE_ALERT_PROFILE,
  HAZARD_KINDS,
} from '../../config/alertConfig';
import { AlertPlace, adviceFor } from '../alertMessages';
import { buildSampleGallery } from '../alertSamples';

// Wed 4 Nov 2026, 3 pm HKT — fixed so the snapshot never drifts.
const NOW = Date.UTC(2026, 10, 4, 7);

const mum: AlertPlace = {
  id: 'mum',
  label: "Mum's home",
  profile: { ...DEFAULT_PLACE_ALERT_PROFILE, ageBand: 'older', caringFor: 'family' },
};
const you: AlertPlace = { id: 'current', label: 'Your location', profile: DEFAULT_PLACE_ALERT_PROFILE };

const gallery = buildSampleGallery(mum, you, NOW);

describe('buildSampleGallery', () => {
  it('covers every message the engine can send, each marked as a sample', () => {
    expect(gallery).toHaveLength(9);
    gallery.forEach(({ message }) => expect(message.title.startsWith('Sample · ')).toBe(true));
    expect(new Set(gallery.map(g => g.message.id)).size).toBe(gallery.length);
  });

  it('keeps single messages within the push budget', () => {
    gallery
      .filter(({ message }) => message.group !== 'digest')
      .forEach(({ message }) =>
        expect(message.body.length).toBeLessThanOrEqual(ALERT_MESSAGE_CONFIG.pushBodyMaxChars),
      );
  });

  // The snapshot file next to this test is the readable catalogue of every
  // message's wording — review copy changes there in the diff.
  it('matches the reviewed wording', () => {
    expect(gallery.map(({ message }) => `${message.title}\n${message.body}`)).toMatchSnapshot();
  });
});

// Every advice sentence a push can end with: each hazard × kind of person
// (general, child, older adult, asthma) × voice (yourself / a carer). The
// snapshot is the catalogue to review them in.
describe('push advice', () => {
  const lines = HAZARD_KINDS.flatMap(hazard =>
    ADVICE_GROUP_PRECEDENCE.flatMap(group =>
      (['self', 'family'] as const).map(
        caringFor =>
          `${hazard} · ${group} · ${caringFor}: ${adviceFor(
            [hazard],
            { groups: { heat: group, aqhi: group }, caringFor },
            false,
          )}`,
      ),
    ),
  );

  it('has a sentence for every hazard, kind of person and voice', () => {
    expect(lines).toHaveLength(HAZARD_KINDS.length * ADVICE_GROUP_PRECEDENCE.length * 2);
    lines.forEach(line => expect(line.split(': ')[1].length).toBeGreaterThan(0));
  });

  it('matches the reviewed wording', () => {
    expect(lines).toMatchSnapshot();
  });
});
