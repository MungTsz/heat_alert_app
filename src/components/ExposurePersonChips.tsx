// src/components/ExposurePersonChips.tsx
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { EXPOSURE_PERSON_CHIP_UI, EXPOSURE_SCREEN_COPY } from '../config/exposureScreenConfig';

export type ExposurePersonChip = {
  id: string;
  name: string;
  // How many times this person should watch tomorrow (0 = no badge).
  toWatch: number;
  // Whether tapping the chip again opens their details (family only — the
  // owner's details are About you, on the Alerts tab).
  editable: boolean;
};

type Props = {
  chips: ExposurePersonChip[];
  selectedId: string;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onAdd: () => void;
};

// One chip per person ("You" first, then family in the order added), each
// with tomorrow's count, so a warning for anyone shows without opening
// their page. A second tap on the selected family chip opens their details.
const ExposurePersonChips: React.FC<Props> = ({ chips, selectedId, onSelect, onEdit, onAdd }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
    {chips.map((chip, index) => {
      const selected = chip.id === selectedId;
      return (
        <TouchableOpacity
          key={chip.id}
          style={[styles.chip, selected && styles.chipSelected]}
          onPress={() => (selected && chip.editable ? onEdit(chip.id) : onSelect(chip.id))}
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          accessibilityLabel={EXPOSURE_SCREEN_COPY.personChipA11y(chip.name, chip.toWatch)}
          accessibilityHint={selected && chip.editable ? EXPOSURE_SCREEN_COPY.personChipHint : undefined}
        >
          <View
            style={[
              styles.avatar,
              {
                backgroundColor:
                  EXPOSURE_PERSON_CHIP_UI.avatarColors[index % EXPOSURE_PERSON_CHIP_UI.avatarColors.length],
              },
            ]}
          >
            <Text style={styles.avatarText}>{chip.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
            {chip.name}
          </Text>
          {chip.toWatch > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{chip.toWatch}</Text>
            </View>
          )}
        </TouchableOpacity>
      );
    })}
    <TouchableOpacity style={[styles.chip, styles.addChip]} onPress={onAdd} accessibilityRole="button">
      <Plus size={16} color={EXPOSURE_PERSON_CHIP_UI.mutedTextColor} />
      <Text style={styles.addText}>{EXPOSURE_SCREEN_COPY.addPerson}</Text>
    </TouchableOpacity>
  </ScrollView>
);

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 2, marginBottom: 16 },
  chip: {
    minHeight: EXPOSURE_PERSON_CHIP_UI.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: EXPOSURE_PERSON_CHIP_UI.minHeight / 2,
    borderWidth: 1,
    borderColor: EXPOSURE_PERSON_CHIP_UI.borderColor,
    backgroundColor: EXPOSURE_PERSON_CHIP_UI.background,
  },
  chipSelected: {
    backgroundColor: EXPOSURE_PERSON_CHIP_UI.selectedBackground,
    borderColor: EXPOSURE_PERSON_CHIP_UI.selectedBackground,
  },
  avatar: {
    width: EXPOSURE_PERSON_CHIP_UI.avatarSize,
    height: EXPOSURE_PERSON_CHIP_UI.avatarSize,
    borderRadius: EXPOSURE_PERSON_CHIP_UI.avatarSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  name: { maxWidth: 120, fontSize: 14, fontWeight: '600', color: EXPOSURE_PERSON_CHIP_UI.textColor },
  nameSelected: { color: EXPOSURE_PERSON_CHIP_UI.selectedText },
  badge: {
    minWidth: EXPOSURE_PERSON_CHIP_UI.badgeSize,
    height: EXPOSURE_PERSON_CHIP_UI.badgeSize,
    borderRadius: EXPOSURE_PERSON_CHIP_UI.badgeSize / 2,
    paddingHorizontal: 5,
    backgroundColor: EXPOSURE_PERSON_CHIP_UI.badgeColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  addChip: { paddingLeft: 12, gap: 4 },
  addText: { fontSize: 14, fontWeight: '600', color: EXPOSURE_PERSON_CHIP_UI.mutedTextColor },
});

export default ExposurePersonChips;
