// Renders the real card for every sample: each state renders its words,
// and no level colour ever appears without its text label.
jest.mock('lucide-react-native', () => {
  const { View } = require('react-native');
  return new Proxy({}, { get: () => View });
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import ExposureTomorrowCard from '../ExposureTomorrowCard';
import { EXPOSURE_OUTLOOK_SAMPLES } from '../../utils/exposureOutlookSamples';
import { outlookCardViewFor } from '../../utils/exposureOutlookView';
import { EXPOSURE_OUTLOOK_COPY } from '../../config/alertCopy';
import { ExposureOutlookLevel } from '../../types/exposureOutlook';

const render = (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(element);
  });
  return renderer;
};

const textsOf = (renderer: ReactTestRenderer.ReactTestRenderer): string[] =>
  renderer.root
    .findAllByType(Text)
    .map(t => [].concat(t.props.children).join(''));

const cardFor = (sample: (typeof EXPOSURE_OUTLOOK_SAMPLES)[number]) => (
  <ExposureTomorrowCard state={sample.state} person={sample.person} date={sample.date} who={sample.who} />
);

// Opens the "Other times" sheet when the card has one.
const openOthers = (renderer: ReactTestRenderer.ReactTestRenderer) => {
  const button = renderer.root.findAll(
    n => n.props.testID === 'outlook-other-times' && typeof n.props.onPress === 'function',
  )[0];
  if (button) ReactTestRenderer.act(() => button.props.onPress());
};

describe('ExposureTomorrowCard', () => {
  it.each(EXPOSURE_OUTLOOK_SAMPLES.map(s => [s.key, s] as const))('renders %s', (_key, sample) => {
    const renderer = render(cardFor(sample));
    const texts = textsOf(renderer);
    const view = outlookCardViewFor(sample.state, sample.person, sample.date, sample.who);
    expect(texts).toContain(view.header);
    if (view.kind === 'rows') {
      expect(texts).toContain(view.verdict.title);
      view.warnings.forEach(row => {
        expect(texts).toContain(row.place);
        expect(texts).toContain(row.action);
      });
      // The other times are never on the tab — one button opens them in a
      // sheet (a Modal Android's back can close).
      const { Modal } = require('react-native');
      expect(renderer.root.findAllByType(Modal)).toHaveLength(0);
      if (view.others.length > 0) {
        expect(texts).toContain(EXPOSURE_OUTLOOK_COPY.otherTimes(view.others.length));
        openOthers(renderer);
        const modal = renderer.root.findByType(Modal);
        expect(typeof modal.props.onRequestClose).toBe('function');
        const inSheet = textsOf(renderer);
        expect(inSheet).toContain(EXPOSURE_OUTLOOK_COPY.otherTimesTitle);
        view.others.forEach(row => expect(inSheet).toContain(row.place));
      }
    } else {
      expect(texts).toContain(view.message);
    }
    if (view.kind !== 'working') view.footer.forEach(line => expect(texts).toContain(line));
  });

  it('puts a text label beside every coloured marker and every dashed bar', () => {
    EXPOSURE_OUTLOOK_SAMPLES.forEach(sample => {
      const renderer = render(cardFor(sample));
      openOthers(renderer);
      const markers = renderer.root.findAll(
        n => typeof n.props.testID === 'string' && n.props.testID.startsWith('outlook-marker-') && typeof n.type === 'string',
      );
      const dashed = renderer.root.findAll(
        n => n.props.testID === 'outlook-bar-unavailable' && typeof n.type === 'string',
      );
      const labels = renderer.root.findAll(
        n => typeof n.props.testID === 'string' && n.props.testID.startsWith('outlook-level-label-') && n.type === Text,
      );
      expect(labels).toHaveLength(markers.length + dashed.length);

      const count = (level: ExposureOutlookLevel, nodes: ReactTestRenderer.ReactTestInstance[], prefix: string) =>
        nodes.filter(n => n.props.testID === `${prefix}${level}`).length;
      (['usual', 'higher', 'much_higher'] as ExposureOutlookLevel[]).forEach(level =>
        expect(count(level, labels, 'outlook-level-label-')).toBe(count(level, markers, 'outlook-marker-')),
      );
      expect(count('unavailable', labels, 'outlook-level-label-')).toBe(dashed.length);
      labels.forEach(label => {
        const level = label.props.testID.replace('outlook-level-label-', '') as ExposureOutlookLevel;
        expect(label.props.children).toBe(EXPOSURE_OUTLOOK_COPY.levelLabel[level]);
      });
    });
  });

  it('opens a row’s sheet as a Modal that Android back can close', () => {
    const sample = EXPOSURE_OUTLOOK_SAMPLES.find(s => s.key === 'mixed-older')!;
    const renderer = render(cardFor(sample));
    const rows = renderer.root.findAll(
      n => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && !!n.props.accessibilityLabel,
    );
    ReactTestRenderer.act(() => rows[0].props.onPress());
    const { Modal } = require('react-native');
    const modal = renderer.root.findByType(Modal);
    expect(typeof modal.props.onRequestClose).toBe('function');
    const view = outlookCardViewFor(sample.state, sample.person, sample.date);
    const opened = view.kind === 'rows' ? view.warnings[0] : null;
    // A short sheet: the title, the level, the two numbers and the action.
    expect(textsOf(renderer)).toEqual(
      expect.arrayContaining([
        EXPOSURE_OUTLOOK_COPY.sheetTitle(opened!.time, opened!.place),
        EXPOSURE_OUTLOOK_COPY.sheetUsual,
        EXPOSURE_OUTLOOK_COPY.sheetTomorrow,
        opened!.action,
      ]),
    );
    ReactTestRenderer.act(() => modal.props.onRequestClose());
    expect(renderer.root.findAllByType(Modal)).toHaveLength(0);
  });
});
