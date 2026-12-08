// src/components/ExposureOutlookItemDetail.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EXPOSURE_OUTLOOK_COPY } from '../config/alertCopy';
import { EXPOSURE_OUTLOOK_LEVEL_COLORS, EXPOSURE_OUTLOOK_UI } from '../config/exposureOutlookConfig';
import { ExposureDayType } from '../types/exposureOutlook';
import { OutlookRowView, outlookItemDetailFor } from '../utils/exposureOutlookView';
import ExposureOutlookRangeBar from './ExposureOutlookRangeBar';

type Props = { row: OutlookRowView; dayType: ExposureDayType | null };

// One time of tomorrow at a glance: its level, the bar (usual band and
// tomorrow's dot), two tiles naming those numbers, the one action on a
// warning, and one small line of where the numbers come from. Pictures and
// numbers instead of paragraphs.
const ExposureOutlookItemDetail: React.FC<Props> = ({ row, dayType }) => {
  const detail = outlookItemDetailFor(row, dayType);
  const colors = EXPOSURE_OUTLOOK_LEVEL_COLORS[row.level];
  return (
    <View>
      <Text style={styles.title}>{detail.title}</Text>
      <Text style={[styles.levelPhrase, { color: colors.text }]}>{detail.levelPhrase}</Text>
      <View style={styles.bar}>
        <ExposureOutlookRangeBar
          bar={row.bar}
          level={row.level}
          height={EXPOSURE_OUTLOOK_UI.sheetBarHeight}
          markerSize={EXPOSURE_OUTLOOK_UI.sheetBarMarkerSize}
        />
      </View>
      {detail.usual && detail.expected && (
        <View style={styles.tiles}>
          <View style={styles.tile}>
            <View style={[styles.swatch, styles.usualSwatch]} />
            <Text style={styles.tileLabel}>{EXPOSURE_OUTLOOK_COPY.sheetUsual}</Text>
            <Text style={styles.tileValue}>{detail.usual}</Text>
          </View>
          <View style={styles.tile}>
            <View style={[styles.swatch, styles.dotSwatch, { backgroundColor: colors.marker }]} />
            <Text style={styles.tileLabel}>{EXPOSURE_OUTLOOK_COPY.sheetTomorrow}</Text>
            <Text style={[styles.tileValue, { color: colors.text }]}>{detail.expected}</Text>
          </View>
          <Text style={styles.unit}>{EXPOSURE_OUTLOOK_COPY.unit}</Text>
        </View>
      )}
      {detail.action && <Text style={styles.action}>{detail.action}</Text>}
      {detail.meta && <Text style={styles.meta}>{detail.meta}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '700', color: EXPOSURE_OUTLOOK_UI.textColor },
  levelPhrase: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  bar: { marginVertical: 14 },
  tiles: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  tile: {
    flex: 1,
    backgroundColor: EXPOSURE_OUTLOOK_UI.actionBackground,
    borderRadius: EXPOSURE_OUTLOOK_UI.actionRadius,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  swatch: { width: 14, height: 8, borderRadius: 4, marginBottom: 4 },
  usualSwatch: { backgroundColor: EXPOSURE_OUTLOOK_UI.barBandColor },
  dotSwatch: { width: 10, height: 10, borderRadius: 5 },
  tileLabel: { fontSize: 12, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
  tileValue: { fontSize: 20, fontWeight: '800', color: EXPOSURE_OUTLOOK_UI.textColor },
  unit: { fontSize: 12, color: EXPOSURE_OUTLOOK_UI.mutedTextColor, marginBottom: 8 },
  action: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: EXPOSURE_OUTLOOK_UI.textColor,
    backgroundColor: EXPOSURE_OUTLOOK_UI.actionBackground,
    borderRadius: EXPOSURE_OUTLOOK_UI.actionRadius,
    overflow: 'hidden',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  meta: { marginTop: 10, fontSize: 12, color: EXPOSURE_OUTLOOK_UI.mutedTextColor },
});

export default ExposureOutlookItemDetail;
