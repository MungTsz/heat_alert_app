// src/components/ExposureOutlookItemSheet.tsx
import React, { useEffect, useState } from 'react';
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
import { ChevronLeft } from 'lucide-react-native';
import { EXPOSURE_OUTLOOK_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { ExposureDayType } from '../types/exposureOutlook';
import { OutlookRowView } from '../utils/exposureOutlookView';
import ExposureOutlookItemDetail from './ExposureOutlookItemDetail';
import ExposureOutlookRow from './ExposureOutlookRow';

// What the sheet opens on: one time's detail (a warning row on the card),
// or the list of every other time (the card's "Other times" button) — kept
// off the tab, so the page stays short and MY DAY isn't pushed down.
export type ExposureOutlookSheetContent =
  | { kind: 'row'; row: OutlookRowView }
  | { kind: 'list'; title: string; rows: OutlookRowView[] };

type Props = {
  // null = closed.
  content: ExposureOutlookSheetContent | null;
  dayType: ExposureDayType | null;
  onClose: () => void;
};

// A bottom sheet over the Exposure tab. In the list, a row opens its detail
// in place, with Back to the list. A Modal with onRequestClose, so
// Android's back closes it first (or goes back to the list).
const ExposureOutlookItemSheet: React.FC<Props> = ({ content, dayType, onClose }) => {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [detailRow, setDetailRow] = useState<OutlookRowView | null>(null);

  // Each opening starts on what it was opened for.
  useEffect(() => setDetailRow(null), [content]);

  if (!content) return null;
  const shownRow = content.kind === 'row' ? content.row : detailRow;
  const back = () => setDetailRow(null);

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={detailRow ? back : onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdropTapArea} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: EXPOSURE_OUTLOOK_UI.cardPadding + insets.bottom }]}>
          {content.kind === 'list' && detailRow && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={back}
              accessibilityRole="button"
              accessibilityLabel={EXPOSURE_OUTLOOK_COPY.back}
            >
              <ChevronLeft size={20} color={EXPOSURE_OUTLOOK_UI.accentColor} />
              <Text style={styles.backText}>{EXPOSURE_OUTLOOK_COPY.back}</Text>
            </TouchableOpacity>
          )}
          <ScrollView style={{ maxHeight: windowHeight * EXPOSURE_OUTLOOK_UI.sheetScrollMaxHeightRatio }}>
            {shownRow ? (
              <ExposureOutlookItemDetail row={shownRow} dayType={dayType} />
            ) : (
              content.kind === 'list' && (
                <>
                  <Text style={styles.title}>{content.title}</Text>
                  {content.rows.map(row => (
                    <ExposureOutlookRow key={row.key} row={row} onPress={() => setDetailRow(row)} />
                  ))}
                </>
              )
            )}
          </ScrollView>
          <TouchableOpacity style={styles.closeButton} onPress={onClose} accessibilityRole="button">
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
  title: { fontSize: 17, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor, marginBottom: 6 },
  backButton: {
    minHeight: EXPOSURE_OUTLOOK_UI.rowMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
    marginTop: -10,
  },
  backText: { fontSize: 15, fontWeight: '600', color: EXPOSURE_OUTLOOK_UI.accentColor },
  closeButton: {
    minHeight: EXPOSURE_OUTLOOK_UI.rowMinHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  closeText: { fontSize: 15, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.accentColor },
});

export default ExposureOutlookItemSheet;
