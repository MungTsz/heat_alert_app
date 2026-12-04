jest.mock('lucide-react-native', () => {
  const { View } = require('react-native');
  return new Proxy({}, { get: () => View });
});

import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import ExposurePersonChips, { ExposurePersonChip } from '../ExposurePersonChips';
import { EXPOSURE_SCREEN_COPY } from '../../config/exposureScreenConfig';

const CHIPS: ExposurePersonChip[] = [
  { id: 'local-device', name: 'You', toWatch: 0, editable: false },
  { id: 'person-1', name: 'Mum', toWatch: 2, editable: true },
];

const render = (selectedId: string) => {
  const handlers = { onSelect: jest.fn(), onEdit: jest.fn(), onAdd: jest.fn() };
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(
      <ExposurePersonChips chips={CHIPS} selectedId={selectedId} {...handlers} />,
    );
  });
  const chip = (name: string) =>
    renderer.root.find(n => n.props.accessibilityRole === 'tab' && n.props.accessibilityLabel?.startsWith(name));
  return { renderer, handlers, chip };
};

describe('ExposurePersonChips', () => {
  it('shows tomorrow’s count on a chip, in words for a screen reader too', () => {
    const { renderer, chip } = render('local-device');
    const texts = renderer.root.findAllByType(Text).map(t => t.props.children);
    expect(texts).toContain(2);
    expect(chip('Mum').props.accessibilityLabel).toBe(EXPOSURE_SCREEN_COPY.personChipA11y('Mum', 2));
    expect(chip('You').props.accessibilityLabel).toBe('You');
  });

  it('selects a person, and opens a family member’s details on a second tap', () => {
    const first = render('local-device');
    ReactTestRenderer.act(() => first.chip('Mum').props.onPress());
    expect(first.handlers.onSelect).toHaveBeenCalledWith('person-1');
    expect(first.handlers.onEdit).not.toHaveBeenCalled();

    const second = render('person-1');
    ReactTestRenderer.act(() => second.chip('Mum').props.onPress());
    expect(second.handlers.onEdit).toHaveBeenCalledWith('person-1');
  });

  it('never opens details for "You" (About you lives on the Alerts tab)', () => {
    const { chip, handlers } = render('local-device');
    ReactTestRenderer.act(() => chip('You').props.onPress());
    expect(handlers.onEdit).not.toHaveBeenCalled();
    expect(handlers.onSelect).toHaveBeenCalledWith('local-device');
  });
});
