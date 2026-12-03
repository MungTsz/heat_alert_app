import { EXPOSURE_OUTLOOK_SAMPLES, describeOutlookSample } from '../exposureOutlookSamples';
import { outlookCardViewFor } from '../exposureOutlookView';
import { ageGroupFor } from '../personGroup';
import { EXPOSURE_OUTLOOK_COPY } from '../../config/alertCopy';
import { EXPOSURE_OUTLOOK_LEVEL_COLORS } from '../../config/exposureOutlookConfig';
import {
  EXPOSURE_OUTLOOK_LEVELS,
  EXPOSURE_OUTLOOK_STATUSES,
} from '../../types/exposureOutlook';

const views = EXPOSURE_OUTLOOK_SAMPLES.map(s => outlookCardViewFor(s.state, s.person, s.date));

describe('EXPOSURE_OUTLOOK_SAMPLES', () => {
  it('has unique keys', () => {
    expect(new Set(EXPOSURE_OUTLOOK_SAMPLES.map(s => s.key)).size).toBe(EXPOSURE_OUTLOOK_SAMPLES.length);
  });

  it('covers every backend status, loading, not available and giving up', () => {
    const statuses = new Set(
      EXPOSURE_OUTLOOK_SAMPLES.flatMap(s => (s.state.phase === 'loaded' ? [s.state.outlook.status] : [])),
    );
    EXPOSURE_OUTLOOK_STATUSES.forEach(status => expect(statuses.has(status)).toBe(true));
    expect(EXPOSURE_OUTLOOK_SAMPLES.some(s => s.state.phase === 'loading')).toBe(true);
    expect(EXPOSURE_OUTLOOK_SAMPLES.some(s => s.state.phase === 'unavailable')).toBe(true);
    expect(EXPOSURE_OUTLOOK_SAMPLES.some(s => s.state.phase === 'loaded' && s.state.gaveUp)).toBe(true);
  });

  it('covers every card state', () => {
    const kinds = new Set(views.map(v => (v.kind === 'message' ? `message:${v.reason}` : v.kind)));
    ['working', 'rows', 'message:learning', 'message:stale', 'message:unavailable', 'message:empty', 'message:slow'].forEach(
      kind => expect(kinds.has(kind)).toBe(true),
    );
  });

  it('shows every level on screen, and a shift for each kind of more-at-risk person', () => {
    const shown = new Set(views.flatMap(v => (v.kind === 'rows' ? v.rows.map(r => r.level) : [])));
    EXPOSURE_OUTLOOK_LEVELS.forEach(level => expect(shown.has(level)).toBe(true));
    const kinds = new Set(
      EXPOSURE_OUTLOOK_SAMPLES.map(s => `${ageGroupFor(s.person)}${s.person.hasAsthma ? '+asthma' : ''}`),
    );
    ['adult', 'adult+asthma', 'child', 'older'].forEach(kind => expect(kinds.has(kind)).toBe(true));
  });

  // No colour without a text label: every level has its own words, and
  // every row on every sample carries its level's label.
  it('gives every level a colour and a text label', () => {
    EXPOSURE_OUTLOOK_LEVELS.forEach(level => {
      expect(EXPOSURE_OUTLOOK_LEVEL_COLORS[level]).toBeDefined();
      expect(EXPOSURE_OUTLOOK_COPY.levelLabel[level].length).toBeGreaterThan(0);
      expect(EXPOSURE_OUTLOOK_COPY.levelPhrase[level].length).toBeGreaterThan(0);
    });
    views.forEach(v => {
      if (v.kind !== 'rows') return;
      v.rows.forEach(r => {
        expect(r.levelLabel).toBe(EXPOSURE_OUTLOOK_COPY.levelLabel[r.level]);
        expect(r.a11yLabel).toContain(EXPOSURE_OUTLOOK_COPY.levelPhrase[r.level]);
      });
    });
  });

  it('never draws a marker for an unavailable row', () => {
    views.forEach(v => {
      if (v.kind !== 'rows') return;
      v.rows.forEach(r => expect(r.bar === null).toBe(r.level === 'unavailable'));
    });
  });

  // The snapshot file next to this test is the readable catalogue of what
  // the "Tomorrow" card and its row sheets say in each situation — review
  // wording changes there in the diff.
  it('matches the reviewed wording', () => {
    expect(`\n${EXPOSURE_OUTLOOK_SAMPLES.map(describeOutlookSample).join('\n\n')}\n`).toMatchSnapshot();
  });
});
