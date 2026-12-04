// src/components/ExposureOutlookItemSheet.tsx
import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EXPOSURE_OUTLOOK_COPY } from '../config/alertCopy';
import {
  EXPOSURE_OUTLOOK_LEVEL_COLORS,
  EXPOSURE_OUTLOOK_UI,
} from '../config/exposureOutlookConfig';
import { AlertPerson } from '../types/alerts';
import { ExposureDayType, OUTLOOK_SELF, OutlookWho } from '../types/exposureOutlook';
import { OutlookRowView, outlookItemDetailFor } from '../utils/exposureOutlookView';
import ExposureOutlookRangeBar from './ExposureOutlookRangeBar';

type Props = {
  // null = closed, so the sheet can never be open without a row.
  row: OutlookRowView | null;
  dayType: ExposureDayType | null;
  person: AlertPerson;
  who?: OutlookWho;
  onClose: () => void;
};

// One "Tomorrow" row explained: what the range means in plain words, the
// numbers, how many past days it rests on, how far ahead the forecast was
// made, its action, and from which level this person is warned. A
// Modal with onRequestClose, so Android's back closes it first.
const ExposureOutlookItemSheet: React.FC<Props> = ({ row, dayType, person, who = OUTLOOK_SELF, onClose }) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  if (!row) return null;
  const detail = outlookItemDetailFor(row, dayType, person, who);
  const colors = EXPOSURE_OUTLOOK_LEVEL_COLORS[row.level];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdropTapArea} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: EXPOSURE_OUTLOOK_UI.cardPadding + insets.bottom }]}>
          <Text style={styles.title}>{detail.title}</Text>
          <Text style={[styles.levelPhrase, { color: colors.text }]}>{detail.levelPhrase}</Text>
          <View style={styles.barRow}>
            <View style={styles.barFlex}>
              <ExposureOutlookRangeBar
                bar={row.bar}
                level={row.level}
                height={EXPOSURE_OUTLOOK_UI.sheetBarHeight}
                markerSize={EXPOSURE_OUTLOOK_UI.sheetBarMarkerSize}
              />
            </View>
            <Text style={[styles.levelLabel, { color: colors.text }]}>{row.levelLabel}</Text>
          </View>
          <ScrollView
            style={{ maxHeight: windowHeight * EXPOSURE_OUTLOOK_UI.sheetScrollMaxHeightRatio }}
          >
            {detail.lines.map(line => (
              <Text key={line} style={styles.line}>
                {line}
              </Text>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={styles.closeText}>{EXPOSURE_OUTLOOK_COPY.close}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  backdropTapArea: { flex: 1 },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: EXPOSURE_OUTLOOK_UI.cardRadius,
    borderTopRightRadius: EXPOSURE_OUTLOOK_UI.cardRadius,
    padding: EXPOSURE_OUTLOOK_UI.cardPadding,
  },
  title: { fontSize: 17, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor },
  levelPhrase: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 14 },
  barFlex: { flex: 1 },
  levelLabel: {
    minWidth: EXPOSURE_OUTLOOK_UI.levelLabelMinWidth,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
  line: { fontSize: 14, lineHeight: 20, color: EXPOSURE_OUTLOOK_UI.textColor, marginBottom: 10 },
  closeButton: {
    minHeight: EXPOSURE_OUTLOOK_UI.rowMinHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  closeText: { fontSize: 15, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.accentColor },
});

export default ExposureOutlookItemSheet;
