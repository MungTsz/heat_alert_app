// src/components/alerts/KeptLevelsNote.tsx
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PlaceAlertProfile } from '../../types/alerts';
import { HAZARD_KINDS } from '../../config/alertConfig';
import { HAZARD_COPY, KEPT_LEVELS_COPY } from '../../config/alertCopy';
import { ALERT_UI } from '../../config/alertUiConfig';
import { personAlertLevelFor } from '../../utils/alertProfile';
import SegmentedControl from '../SegmentedControl';

type Props = {
  profile: PlaceAlertProfile;
  onChange: (profile: PlaceAlertProfile) => void;
};

type Choice = 'keep' | 'reset';
const OPTIONS: { value: Choice; label: string }[] = [
  { value: 'keep', label: KEPT_LEVELS_COPY.keep },
  { value: 'reset', label: KEPT_LEVELS_COPY.reset },
];

// While converted answers are being checked (needsReview): says which
// earlier, more careful alert levels were kept under Advanced, and lets the
// person keep them or go back to the levels their new answers suggest —
// never a silent change either way. The levels as they were when the sheet
// opened are remembered, so "Keep" can bring them back after "Use
// suggested". Nothing shows once the answers themselves give those levels
// (a birth year can make them the suggested ones).
const KeptLevelsNote = ({ profile, onChange }: Props) => {
  const [kept] = useState(() => (profile.needsReview ? profile.levelOverride ?? {} : {}));
  const nowMs = Date.now();
  const differing = HAZARD_KINDS.filter(
    hazard => kept[hazard] !== undefined && kept[hazard] !== personAlertLevelFor(profile, hazard, nowMs),
  );
  if (differing.length === 0) return null;

  const keeping = differing.every(hazard => profile.levelOverride?.[hazard] === kept[hazard]);
  const levels = differing
    .map(hazard => KEPT_LEVELS_COPY.level(HAZARD_COPY[hazard].name, kept[hazard] as string))
    .join(KEPT_LEVELS_COPY.levelsSeparator);

  const choose = (choice: Choice) => {
    const levelOverride: Record<string, string> = { ...profile.levelOverride };
    differing.forEach(hazard => {
      if (choice === 'keep') levelOverride[hazard] = kept[hazard] as string;
      else delete levelOverride[hazard];
    });
    const next: PlaceAlertProfile = { ...profile };
    if (Object.keys(levelOverride).length > 0) {
      next.levelOverride = levelOverride as PlaceAlertProfile['levelOverride'];
    } else {
      delete next.levelOverride;
    }
    onChange(next);
  };

  return (
    <View style={styles.box}>
      <Text style={styles.note}>{KEPT_LEVELS_COPY.note(levels)}</Text>
      <View style={styles.segment}>
        <SegmentedControl options={OPTIONS} value={keeping ? 'keep' : 'reset'} onChange={choose} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    marginTop: 18,
    borderWidth: 1,
    borderColor: ALERT_UI.optionBorderColor,
    borderRadius: ALERT_UI.optionRadius,
    padding: 14,
  },
  note: { fontSize: 13, lineHeight: 19, color: '#444' },
  segment: { marginTop: 12 },
});

export default KeptLevelsNote;
